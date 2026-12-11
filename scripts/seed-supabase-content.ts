import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const connectionString = process.env.NETWORKCTF_SUPABASE_DATABASE_URL;
if (!connectionString) throw new Error('NETWORKCTF_SUPABASE_DATABASE_URL is required. Run scripts/seed-supabase-content.ps1.');

const target = new URL(connectionString);
if (!['postgres:', 'postgresql:'].includes(target.protocol) || !target.hostname.includes('ap-southeast-1')) {
  throw new Error('This script only accepts the Singapore Supabase database URI (ap-southeast-1).');
}

const sqlitePath = path.resolve('network_ctf.db');
if (!existsSync(sqlitePath)) throw new Error(`Local seed database not found: ${sqlitePath}`);

const seedTables = [
  'learning_paths', 'learning_path_stages', 'missions', 'mission_tasks',
  'questions', 'hints', 'achievements', 'assessment_questions',
  'assessments', 'assessment_question_assignments',
];
const serialTables = new Set([
  'learning_paths', 'learning_path_stages', 'missions', 'mission_tasks',
  'questions', 'hints', 'achievements', 'assessment_questions', 'assessments',
]);
const quote = (identifier: string) => `"${identifier.replaceAll('"', '""')}"`;
const { Client } = pg;
const client = new Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 10_000,
});
const sqlite = new DatabaseSync(sqlitePath, { readOnly: true });

try {
  await client.connect();
  await client.query('BEGIN');
  for (const table of seedTables) {
    const localTable = sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table);
    if (!localTable) continue;

    const columns = (await client.query(
      'SELECT column_name FROM information_schema.columns WHERE table_schema=$1 AND table_name=$2 ORDER BY ordinal_position',
      ['public', table],
    )).rows.map((row) => String(row.column_name));
    if (!columns.length) continue;

    const rows = sqlite.prepare(`SELECT * FROM ${quote(table)}`).all() as Array<Record<string, unknown>>;
    const names = columns.map(quote).join(',');
    for (let offset = 0; offset < rows.length; offset += 200) {
      const batch = rows.slice(offset, offset + 200);
      const values: string[] = [];
      const parameters: unknown[] = [];
      for (let rowIndex = 0; rowIndex < batch.length; rowIndex += 1) {
        const placeholders = columns.map((_, colIndex) => `$${rowIndex * columns.length + colIndex + 1}`);
        values.push(`(${placeholders.join(',')})`);
        parameters.push(...columns.map((column) => batch[rowIndex][column]));
      }
      if (batch.length) {
        await client.query(
          `INSERT INTO public.${quote(table)} (${names}) VALUES ${values.join(',')} ON CONFLICT DO NOTHING`,
          parameters,
        );
      }
    }

    if (serialTables.has(table)) {
      await client.query(
        `SELECT setval(pg_get_serial_sequence($1, 'id'), COALESCE((SELECT MAX(id) FROM public.${quote(table)}), 1), EXISTS (SELECT 1 FROM public.${quote(table)}))`,
        [`public.${table}`],
      );
    }
    console.log(`${table}: imported ${rows.length} local course rows`);
  }
  await client.query('COMMIT');
  console.log('Course content import completed. Local users and learner activity were not imported.');
} catch (error) {
  await client.query('ROLLBACK').catch(() => undefined);
  throw error;
} finally {
  sqlite.close();
  await client.end().catch(() => undefined);
}
