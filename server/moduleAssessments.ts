import { Router } from 'express';
import { db } from './db.ts';
import { getAuthenticatedUser } from './auth.ts';
import { logActivity } from './activity.ts';
import { allowRateLimited } from './rate-limit.ts';

// Per-module pre/post-tests (migration 011). Module assessments are rows in
// `assessments` with module_id '01'..'17' and assessment_type module_pretest /
// module_posttest; their questions come from scripts/import-assessment-bank.mjs.
// Migration 013: Thai text stays in question/option_a..d/explanation, English in the
// *_en columns; external_id is the bank question id. The bank version is kept in the
// assessment description as "bank v<N>" (no column on assessments) and copied to
// assessment_results.bank_version. correct_answer never leaves the server.

export const moduleAssessmentsRouter = Router();

export type ModulePhase = 'pretest' | 'posttest';
export const modulePhaseType: Record<ModulePhase, string> = { pretest: 'module_pretest', posttest: 'module_posttest' };
export const MODULE_ID_PATTERN = /^(0[1-9]|1[0-7])$/;
const answerOptions = new Set(['A', 'B', 'C', 'D']);

export interface LocalizedText { th: string; en: string }

export function localizedPair(th: unknown, en: unknown): LocalizedText {
  const thai = String(th ?? '');
  const english = en === null || en === undefined || en === '' ? thai : String(en);
  return { th: thai || english, en: english };
}

export function bankVersionFromDescription(description: unknown): number | null {
  const match = /bank v(\d+)/i.exec(String(description ?? ''));
  return match ? Number(match[1]) : null;
}

function parsePhase(value: unknown): ModulePhase | null {
  return value === 'pretest' || value === 'posttest' ? value : null;
}

function getModuleAssessment(moduleId: string, phase: ModulePhase) {
  return db.prepare(`SELECT id,title,description FROM assessments WHERE module_id=? AND assessment_type=? AND is_active=1
    ORDER BY id DESC LIMIT 1`).get(moduleId, modulePhaseType[phase]) as { id: number; title: string; description: string } | undefined;
}

export function normalizedGain(pre: number | null, post: number | null): number | null {
  if (pre === null || post === null || pre >= 100) return null;
  return Math.round(((post - pre) / (100 - pre)) * 1000) / 1000;
}

function resultSummary(row: any) {
  return row ? { score: Number(row.score), correctCount: row.correctCount === null ? null : Number(row.correctCount), totalQuestions: Number(row.totalQuestions), completedAt: row.completedAt } : null;
}

const ALL_MODULE_IDS = Array.from({ length: 17 }, (_, index) => String(index + 1).padStart(2, '0'));
const SUBMISSIONS_PER_MINUTE = 10;

function hasResult(userId: number, moduleId: string, phase: ModulePhase): boolean {
  return Boolean(db.prepare('SELECT id FROM assessment_results WHERE user_id=? AND module_id=? AND assessment_type=? LIMIT 1').get(userId, moduleId, modulePhaseType[phase]));
}

function lessonCompleted(userId: number, moduleId: string): boolean {
  const row = db.prepare('SELECT status FROM learning_module_progress WHERE user_id=? AND module_id=?').get(userId, moduleId) as { status: string } | undefined;
  return row?.status === 'completed';
}

// Order enforced on the server: pre-test (once) -> finish the lesson -> post-test.
function prerequisiteError(userId: number, moduleId: string, phase: ModulePhase, submitting: boolean): { error: string; code: string } | null {
  if (phase === 'pretest') {
    return submitting && hasResult(userId, moduleId, 'pretest')
      ? { error: 'Pre-test for this module has already been submitted', code: 'PRETEST_ALREADY_SUBMITTED' } : null;
  }
  if (!hasResult(userId, moduleId, 'pretest')) return { error: 'Complete the pre-test for this module before the post-test', code: 'PRETEST_REQUIRED' };
  if (!lessonCompleted(userId, moduleId)) return { error: 'Finish this lesson before taking the post-test', code: 'LESSON_NOT_COMPLETED' };
  return null;
}

// One request for all 17 modules (no questions or answers).
moduleAssessmentsRouter.get('/status', (req, res) => {
  try {
    const userId = getAuthenticatedUser(req).id;
    const available = new Set((db.prepare(`SELECT a.module_id AS moduleId,a.assessment_type AS assessmentType FROM assessments a
      WHERE a.module_id IS NOT NULL AND a.is_active=1 AND EXISTS (SELECT 1 FROM assessment_question_assignments map WHERE map.assessment_id=a.id)`)
      .all() as Array<{ moduleId: string; assessmentType: string }>).map((row) => `${row.moduleId}:${row.assessmentType}`));
    const results = db.prepare(`SELECT module_id AS moduleId,assessment_type AS assessmentType,score FROM assessment_results
      WHERE user_id=? AND module_id IS NOT NULL ORDER BY completed_at ASC,id ASC`).all(userId) as Array<{ moduleId: string; assessmentType: string; score: number }>;
    const modules = ALL_MODULE_IDS.map((moduleId) => {
      const pre = results.filter((row) => row.moduleId === moduleId && row.assessmentType === modulePhaseType.pretest);
      const post = results.filter((row) => row.moduleId === moduleId && row.assessmentType === modulePhaseType.posttest);
      const hasPretest = available.has(`${moduleId}:${modulePhaseType.pretest}`);
      const hasPosttest = available.has(`${moduleId}:${modulePhaseType.posttest}`);
      return {
        moduleId,
        hasPretest,
        hasPosttest,
        pretest: hasPretest || pre.length ? { done: pre.length > 0, score: pre.length ? Number(pre[0].score) : null } : null,
        posttest: hasPosttest || post.length ? { done: post.length > 0, firstScore: post.length ? Number(post[0].score) : null, attempts: post.length } : null,
      };
    });
    res.json({ modules });
  } catch (err: any) {
    console.error('Module assessment status failed', err);
    res.status(500).json({ error: 'Unable to load module assessment status' });
  }
});

// The FIRST post-test is the research score; later attempts are review only.
moduleAssessmentsRouter.get('/:moduleId/results', (req, res) => {
  try {
    const moduleId = String(req.params.moduleId);
    if (!MODULE_ID_PATTERN.test(moduleId)) return res.status(400).json({ error: 'Invalid module id' });
    const userId = getAuthenticatedUser(req).id;
    const select = `SELECT score,correct_answers AS correctCount,total_questions AS totalQuestions,completed_at AS completedAt
      FROM assessment_results WHERE user_id=? AND module_id=? AND assessment_type=? ORDER BY completed_at ASC,id ASC LIMIT 1`;
    const pretest = db.prepare(select).get(userId, moduleId, modulePhaseType.pretest) as any;
    const posttest = db.prepare(select).get(userId, moduleId, modulePhaseType.posttest) as any;
    const attempts = Number((db.prepare('SELECT COUNT(*) AS count FROM assessment_results WHERE user_id=? AND module_id=? AND assessment_type=?')
      .get(userId, moduleId, modulePhaseType.posttest) as { count: number }).count);
    const pre = pretest ? Number(pretest.score) : null;
    const post = posttest ? Number(posttest.score) : null;
    res.json({
      moduleId,
      pretest: resultSummary(pretest),
      posttest: resultSummary(posttest),
      posttestAttempts: attempts,
      improvement: pre !== null && post !== null ? post - pre : null,
      normalizedGain: normalizedGain(pre, post),
    });
  } catch (err: any) {
    console.error('Module assessment results failed', err);
    res.status(500).json({ error: 'Unable to load module assessment results' });
  }
});

moduleAssessmentsRouter.get('/:moduleId/:phase', (req, res) => {
  try {
    const moduleId = String(req.params.moduleId);
    const phase = parsePhase(req.params.phase);
    if (!MODULE_ID_PATTERN.test(moduleId) || !phase) return res.status(400).json({ error: 'Invalid module id or phase' });
    const userId = getAuthenticatedUser(req).id;
    const assessment = getModuleAssessment(moduleId, phase);
    if (!assessment) return res.json({ assessment: null, questions: [], submitted: null });
    // No preview of post-test questions before the prerequisites are met.
    const blocked = prerequisiteError(userId, moduleId, phase, false);
    if (blocked) return res.status(409).json(blocked);
    const rows = db.prepare(`SELECT question.id,question.question,question.question_en,question.option_a,question.option_b,question.option_c,question.option_d,
      question.option_a_en,question.option_b_en,question.option_c_en,question.option_d_en,question.objective,question.difficulty
      FROM assessment_question_assignments map JOIN assessment_questions question ON question.id=map.question_id
      WHERE map.assessment_id=? ORDER BY map.order_index,question.id`).all(assessment.id) as any[];
    const questions = rows.map((row) => ({
      id: Number(row.id),
      objective: row.objective ?? null,
      difficulty: row.difficulty ?? null,
      question: localizedPair(row.question, row.question_en),
      options: {
        A: localizedPair(row.option_a, row.option_a_en), B: localizedPair(row.option_b, row.option_b_en),
        C: localizedPair(row.option_c, row.option_c_en), D: localizedPair(row.option_d, row.option_d_en),
      },
    }));
    const submitted = db.prepare(`SELECT score,completed_at AS completedAt FROM assessment_results
      WHERE user_id=? AND module_id=? AND assessment_type=? ORDER BY completed_at ASC,id ASC LIMIT 1`).get(userId, moduleId, modulePhaseType[phase]) as any;
    res.json({
      assessment: { id: Number(assessment.id), title: assessment.title, moduleId, phase, description: assessment.description },
      questions,
      submitted: submitted ? { score: Number(submitted.score), completedAt: submitted.completedAt } : null,
    });
  } catch (err: any) {
    console.error('Module assessment load failed', err);
    res.status(500).json({ error: 'Unable to load module assessment' });
  }
});

moduleAssessmentsRouter.post('/:moduleId/:phase', (req, res) => {
  try {
    const moduleId = String(req.params.moduleId);
    const phase = parsePhase(req.params.phase);
    if (!MODULE_ID_PATTERN.test(moduleId) || !phase) return res.status(400).json({ error: 'Invalid module id or phase' });
    const userId = getAuthenticatedUser(req).id;
    if (!allowRateLimited(`module-assessment:${moduleId}:${userId}`, SUBMISSIONS_PER_MINUTE, 60 * 1000)) {
      return res.status(429).json({ error: 'Too many submissions. Please wait a minute and try again.' });
    }
    const assessment = getModuleAssessment(moduleId, phase);
    if (!assessment) return res.status(404).json({ error: 'No assessment for this module' });
    const questions = db.prepare(`SELECT question.id,question.correct_answer,question.explanation,question.explanation_en FROM assessment_question_assignments map
      JOIN assessment_questions question ON question.id=map.question_id WHERE map.assessment_id=? ORDER BY map.order_index`).all(assessment.id) as any[];
    if (questions.length === 0) return res.status(404).json({ error: 'This module assessment has no questions' });
    // Prerequisites before answer validation.
    const blocked = prerequisiteError(userId, moduleId, phase, true);
    if (blocked) return res.status(409).json(blocked);
    const answers = req.body?.answers as Record<string, unknown> | undefined;
    if (!answers || typeof answers !== 'object' || questions.some((question) => !answerOptions.has(String(answers[question.id] ?? '').toUpperCase()))) {
      return res.status(400).json({ error: 'Answer every question with A, B, C, or D' });
    }
    const correctCount = questions.filter((question) => String(answers[question.id]).toUpperCase() === String(question.correct_answer).toUpperCase()).length;
    const score = Math.round((correctCount / questions.length) * 100);
    const isScoring = phase === 'pretest' || !hasResult(userId, moduleId, 'posttest');
    // Pre-test: INSERT OR IGNORE + the partial unique index from migration 014
    // (uq_assessment_results_module_pretest) keeps exactly one pre-test per user/module
    // even under concurrent submits; before 014 the pre-check above applies.
    const inserted = db.prepare(`INSERT${phase === 'pretest' ? ' OR IGNORE' : ''} INTO assessment_results(user_id,assessment_id,assessment_type,module_id,score,total_questions,correct_answers,completed_at,bank_version)
      VALUES(?,?,?,?,?,?,?,?,?)`).run(userId, assessment.id, modulePhaseType[phase], moduleId, score, questions.length, correctCount, new Date().toISOString(), bankVersionFromDescription(assessment.description));
    if (!inserted.changes) return res.status(409).json({ error: 'Pre-test for this module has already been submitted', code: 'PRETEST_ALREADY_SUBMITTED' });
    logActivity(userId, phase === 'pretest' ? 'MODULE_PRETEST_COMPLETED' : 'MODULE_POSTTEST_COMPLETED', 'assessment', Number(assessment.id), { moduleId, score, isScoring });
    // Pre-test and post-test retakes: score only. First post-test: per-question
    // correctness + explanation (the correct letter is never sent).
    const feedback = phase === 'posttest' && isScoring
      ? questions.map((question) => {
        const explanation = localizedPair(question.explanation, question.explanation_en);
        return {
          questionId: Number(question.id),
          selectedAnswer: String(answers[question.id]).toUpperCase(),
          isCorrect: String(answers[question.id]).toUpperCase() === String(question.correct_answer).toUpperCase(),
          explanation: { th: explanation.th, en: explanation.en },
        };
      })
      : undefined;
    res.json({ moduleId, phase, assessmentId: Number(assessment.id), score, correctCount, totalQuestions: questions.length, isScoring, ...(feedback ? { results: feedback } : {}) });
  } catch (err: any) {
    console.error('Module assessment submit failed', err);
    res.status(500).json({ error: 'Unable to submit module assessment' });
  }
});
