// Import the private per-module question bank into assessment_questions.
//
//   node --experimental-strip-types scripts/import-assessment-bank.mjs [path/to/assessment-bank.json] [--dry-run]
//
// Bank path: CLI argument, else env ASSESSMENT_BANK_PATH, else private/assessment-bank.json
// (gitignored; contains answer keys).
// Target DB: the app's db layer from the current working directory: PostgreSQL when
// DATABASE_URL / SUPABASE_DATABASE_URL is set, otherwise ./network_ctf.db (SQLite).
// Run it from the project root. Idempotent: questions are matched by
// (module_id, external_id) and updated in place; rows from the earlier JSON-format
// import (bank id in `category`, external_id NULL) are found and converted.
// Each module/phase becomes one `assessments` row (module_id + module_pretest|module_posttest);
// its description carries "bank v<version>", copied to assessment_results.bank_version.
// Thai text -> question/option_a..d/explanation, English -> *_en columns (migration 013).
// Output shows counts only, never answers.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const MODULE_ID = /^(0[1-9]|1[0-7])$/;
const PHASES = ['pretest', 'posttest'];
const LETTERS = ['a', 'b', 'c', 'd'];

function localized(value, where) {
  if (!value || typeof value !== 'object' || typeof value.th !== 'string' || typeof value.en !== 'string' || !value.th.trim() || !value.en.trim()) {
    throw new Error(`${where} must be { th, en } with non-empty strings`);
  }
  return { th: value.th.trim(), en: value.en.trim() };
}

// Validates the whole bank before touching the DB. Errors name the question id only.
export function validateBank(bank) {
  if (!bank || typeof bank !== 'object' || !Array.isArray(bank.modules)) throw new Error('Bank must be { version, modules: [...] }');
  if (!Number.isInteger(Number(bank.version)) || Number(bank.version) < 1) throw new Error('Bank version must be a positive integer');
  const seenModules = new Set();
  const prepared = [];
  for (const module of bank.modules) {
    const moduleId = String(module?.moduleId ?? '');
    if (!MODULE_ID.test(moduleId)) throw new Error(`Invalid moduleId "${moduleId}" (expected 01-17)`);
    if (seenModules.has(moduleId)) throw new Error(`Duplicate moduleId ${moduleId}`);
    seenModules.add(moduleId);
    const seenIds = new Set();
    for (const phase of PHASES) {
      const questions = module[phase] ?? [];
      if (!Array.isArray(questions)) throw new Error(`Module ${moduleId} ${phase} must be an array`);
      const rows = questions.map((question, index) => {
        const id = String(question?.id ?? '').trim();
        const where = `Module ${moduleId} ${phase} #${index + 1}${id ? ` (${id})` : ''}`;
        if (!id || id.length > 80) throw new Error(`${where}: id is required (max 80 characters)`);
        if (seenIds.has(id)) throw new Error(`${where}: duplicate question id`);
        seenIds.add(id);
        const answer = String(question.correctAnswer ?? '').toLowerCase();
        if (!LETTERS.includes(answer)) throw new Error(`${where}: correctAnswer must be a-d`);
        if (!question.options || typeof question.options !== 'object') throw new Error(`${where}: options are required`);
        const explanation = question.explanation && typeof question.explanation === 'object' ? question.explanation : {};
        return {
          bankId: id,
          question: localized(question.question, `${where}: question`),
          options: LETTERS.map((letter) => localized(question.options[letter], `${where}: option ${letter}`)),
          correctAnswer: answer.toUpperCase(),
          explanation: { th: String(explanation.th ?? '').trim(), en: String(explanation.en ?? '').trim() },
          objective: question.objective == null ? null : String(question.objective),
          difficulty: question.difficulty == null ? null : String(question.difficulty),
        };
      });
      if (rows.length) prepared.push({ moduleId, phase, rows });
    }
  }
  return prepared;
}

function ensureAssessment(db, moduleId, phase, version, now) {
  const type = `module_${phase}`;
  const description = `${phase === 'pretest' ? 'Pre-test' : 'Post-test'} · Module ${moduleId} · bank v${version}`;
  const existing = db.prepare('SELECT id FROM assessments WHERE module_id=? AND assessment_type=? ORDER BY id LIMIT 1').get(moduleId, type);
  if (existing) {
    db.prepare('UPDATE assessments SET description=?,updated_at=? WHERE id=?').run(description, now, existing.id);
    return { id: Number(existing.id), created: false };
  }
  const title = phase === 'pretest' ? `แบบทดสอบก่อนเรียน บทที่ ${moduleId}` : `แบบทดสอบหลังเรียน บทที่ ${moduleId}`;
  const result = db.prepare(`INSERT INTO assessments(title,slug,assessment_type,description,is_active,module_id,created_at,updated_at)
    VALUES(?,?,?,?,1,?,?,?)`).run(title, `module-${moduleId}-${phase}`, type, description, moduleId, now, now);
  return { id: Number(result.lastInsertRowid), created: true };
}

export function importAssessmentBank(db, bank, { dryRun = false } = {}) {
  const prepared = validateBank(bank);
  const summary = { assessmentsCreated: 0, questionsInserted: 0, questionsUpdated: 0, questionsRemoved: 0, sets: prepared.length };
  if (dryRun) {
    summary.questionsInserted = prepared.reduce((sum, set) => sum + set.rows.length, 0);
    return summary;
  }
  const now = new Date().toISOString();
  for (const set of prepared) {
    db.exec('BEGIN');
    try {
      const assessment = ensureAssessment(db, set.moduleId, set.phase, Number(bank.version), now);
      if (assessment.created) summary.assessmentsCreated += 1;
      const keepIds = new Set();
      set.rows.forEach((row, index) => {
        // Match by external_id, or a row from the earlier JSON-format import (bank id in category).
        const existing = db.prepare(`SELECT id FROM assessment_questions WHERE module_id=?
          AND (external_id=? OR (external_id IS NULL AND category=?)) ORDER BY id LIMIT 1`).get(set.moduleId, row.bankId, row.bankId);
        const values = [
          `Module ${set.moduleId}`, row.question.th, row.question.en,
          ...row.options.map((option) => option.th), ...row.options.map((option) => option.en),
          row.correctAnswer, row.explanation.th, row.explanation.en, row.objective, row.difficulty,
        ];
        let questionId;
        if (existing) {
          questionId = Number(existing.id);
          db.prepare(`UPDATE assessment_questions SET category=?,question=?,question_en=?,option_a=?,option_b=?,option_c=?,option_d=?,
            option_a_en=?,option_b_en=?,option_c_en=?,option_d_en=?,correct_answer=?,explanation=?,explanation_en=?,objective=?,difficulty=?,external_id=?
            WHERE id=?`).run(...values, row.bankId, questionId);
          summary.questionsUpdated += 1;
        } else {
          questionId = Number(db.prepare(`INSERT INTO assessment_questions(category,question,question_en,option_a,option_b,option_c,option_d,
            option_a_en,option_b_en,option_c_en,option_d_en,correct_answer,explanation,explanation_en,objective,difficulty,external_id,module_id)
            VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(...values, row.bankId, set.moduleId).lastInsertRowid);
          summary.questionsInserted += 1;
        }
        keepIds.add(questionId);
        db.prepare('INSERT OR IGNORE INTO assessment_question_assignments(assessment_id,question_id,order_index) VALUES(?,?,?)').run(assessment.id, questionId, index + 1);
        db.prepare('UPDATE assessment_question_assignments SET order_index=? WHERE assessment_id=? AND question_id=?').run(index + 1, assessment.id, questionId);
      });
      // Questions removed from the bank leave this set (results keep their scores).
      const assigned = db.prepare('SELECT question_id FROM assessment_question_assignments WHERE assessment_id=?').all(assessment.id);
      for (const { question_id: questionId } of assigned) {
        if (keepIds.has(Number(questionId))) continue;
        db.prepare('DELETE FROM assessment_question_assignments WHERE assessment_id=? AND question_id=?').run(assessment.id, questionId);
        const remaining = Number(db.prepare('SELECT COUNT(*) AS count FROM assessment_question_assignments WHERE question_id=?').get(questionId).count);
        if (remaining === 0) db.prepare('DELETE FROM assessment_questions WHERE id=? AND module_id IS NOT NULL').run(questionId);
        summary.questionsRemoved += 1;
      }
      db.prepare('UPDATE assessments SET updated_at=? WHERE id=?').run(now, assessment.id);
      db.exec('COMMIT');
    } catch (error) {
      try { db.exec('ROLLBACK'); } catch { /* already closed */ }
      throw error;
    }
  }
  return summary;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const file = path.resolve(args.find((arg) => !arg.startsWith('--')) || process.env.ASSESSMENT_BANK_PATH || 'private/assessment-bank.json');
  const bank = JSON.parse(readFileSync(file, 'utf8'));
  const { db, initDatabase } = await import('../server/db.ts');
  try {
    initDatabase();
    const summary = importAssessmentBank(db, bank, { dryRun });
    console.log(`${dryRun ? '[dry-run] ' : ''}Imported ${summary.sets} module test set(s): ${summary.questionsInserted} inserted, ${summary.questionsUpdated} updated, ${summary.questionsRemoved} removed, ${summary.assessmentsCreated} assessment(s) created.`);
  } finally {
    db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(`Import failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
