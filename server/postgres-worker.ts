import { parentPort, workerData } from 'node:worker_threads';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const { Client, types } = pg;
types.setTypeParser(20, Number);
types.setTypeParser(1700, Number);
// Keep PostgreSQL DATE values as YYYY-MM-DD strings. The dashboard chart
// appends a local time to these values; pg's default parser returns Date objects.
types.setTypeParser(1082, (value: string) => value);

const serialTables = new Set([
  'users', 'missions', 'mission_tasks', 'questions', 'hints', 'user_progress',
  'user_answers', 'user_hints', 'learning_module_progress', 'achievements', 'user_achievements',
  'assessment_questions', 'assessment_results', 'user_learning_sessions',
  'activity_logs', 'password_reset_tokens', 'auth_sessions', 'learning_paths',
  'learning_path_stages', 'packet_tracer_labs', 'assessments',
  'competition_rooms', 'competition_bots', 'variants', 'flags', 'variant_assignments', 'competition_disqualifications',
]);

// Import only reusable course content from the local SQLite seed database.
// Never copy local accounts, sessions, activity, or learner progress to cloud.
const seedImportOrder = [
  'learning_paths', 'learning_path_stages', 'missions', 'mission_tasks',
  'questions', 'hints', 'achievements', 'assessment_questions',
  'assessments', 'assessment_question_assignments',
];

const client = new Client({
  connectionString: workerData.connectionString,
  ssl: workerData.connectionString.includes('localhost') ? undefined : { rejectUnauthorized: false },
  connectionTimeoutMillis: 8_000,
});

// Netlify Functions have a short cold-start window. Their Supabase schema is
// provisioned before deployment, so do not replay schema migrations here.
const isNetlifyFunction = Boolean(process.env.LAMBDA_TASK_ROOT);

function quoteIdentifier(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

function translateSql(source: string): { sql: string; ignoredInsert: boolean } {
  let sql = source.trim();
  const ignoredInsert = /INSERT\s+OR\s+IGNORE\s+INTO/i.test(sql);
  sql = sql.replace(/INSERT\s+OR\s+IGNORE\s+INTO/gi, 'INSERT INTO');
  sql = sql.replace(/json_extract\(([^,]+),\s*'\$\.correct'\)/gi, "(($1)::jsonb ->> 'correct')::integer");
  sql = sql.replace(/datetime\('now',\s*'-([0-9]+)\s+(seconds?|minutes?|days?)'\)/gi, "(NOW() - INTERVAL '$1 $2')");
  sql = sql.replace(/datetime\(([^)]+)\)/gi, '(($1)::timestamptz)');
  sql = sql.replace(/date\('now',\s*'localtime',\s*'-([0-9]+)\s+days?'\)/gi, "(CURRENT_DATE - INTERVAL '$1 days')::date");
  sql = sql.replace(/date\('now',\s*'localtime'\)/gi, 'CURRENT_DATE');
  sql = sql.replace(/date\((\w+),\s*'\+1 day'\)/gi, '(($1)::date + 1)');
  sql = sql.replace(/date\(([^,()]+),\s*'localtime'\)/gi, "((($1)::timestamptz AT TIME ZONE 'Asia/Bangkok')::date)");
  sql = sql.replace(/date\(\?\)/gi, 'CAST(? AS date)');
  sql = sql.replace(/\busers\s+user\b/gi, 'users app_user');
  sql = sql.replace(/\buser\./gi, 'app_user.');
  sql = sql.replace(/\bAS\s+([a-z][A-Za-z0-9]*[A-Z][A-Za-z0-9]*)\b/g, 'AS "$1"');
  let index = 0;
  sql = sql.replace(/\?/g, () => `$${++index}`);
  return { sql, ignoredInsert };
}

function withConflictAndReturning(source: string, ignoredInsert: boolean): string {
  let sql = source.replace(/;\s*$/, '');
  if (ignoredInsert && !/\bON\s+CONFLICT\b/i.test(sql)) sql += ' ON CONFLICT DO NOTHING';
  const table = /^INSERT\s+INTO\s+([A-Za-z_][A-Za-z0-9_]*)/i.exec(sql)?.[1]?.toLowerCase();
  if (table && serialTables.has(table) && !/\bRETURNING\b/i.test(sql)) sql += ' RETURNING id';
  return sql;
}

async function initialize(): Promise<void> {
  await client.connect();
  // Netlify's function must never run schema changes or bulk data imports in
  // its 30-second startup window. Provision schema and seed content separately.
  if (isNetlifyFunction) return;

  const schemaPath = path.join(workerData.projectRoot, 'supabase', 'schema.sql');
  await client.query(readFileSync(schemaPath, 'utf8'));

  const sqlitePath = path.join(workerData.projectRoot, 'network_ctf.db');
  const missionCount = Number((await client.query('SELECT COUNT(*) AS count FROM missions')).rows[0]?.count || 0);
  if (!missionCount && existsSync(sqlitePath)) await importSqliteDatabase(sqlitePath);
}

async function importSqliteDatabase(sqlitePath: string): Promise<void> {
  // Load SQLite only on local development. Netlify Functions connect directly
  // to the already-provisioned Supabase schema and do not need this builtin.
  const { DatabaseSync } = await import('node:sqlite');
  const sqlite = new DatabaseSync(sqlitePath, { readOnly: true });
  await client.query('BEGIN');
  try {
    for (const table of seedImportOrder) {
      const exists = sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table);
      if (!exists) continue;
      const pgColumns = new Set((await client.query(
        'SELECT column_name FROM information_schema.columns WHERE table_schema=$1 AND table_name=$2',
        ['public', table],
      )).rows.map((row) => row.column_name as string));
      const sqliteColumns = (sqlite.prepare(`PRAGMA table_info(${quoteIdentifier(table)})`).all() as Array<{ name: string }>).map((column) => column.name);
      const columns = sqliteColumns.filter((column) => pgColumns.has(column));
      if (!columns.length) continue;
      // Module pre/post-test banks (module_id set) come only from the private
      // importer (scripts/import-assessment-bank.mjs), never from the repo seed.
      const hasModuleId = (name: string) => (sqlite.prepare(`PRAGMA table_info(${quoteIdentifier(name)})`).all() as Array<{ name: string }>).some((column) => column.name === 'module_id');
      let where = '';
      if ((table === 'assessments' || table === 'assessment_questions') && hasModuleId(table)) where = ' WHERE module_id IS NULL';
      if (table === 'assessment_question_assignments') {
        const excluded = ['assessments', 'assessment_questions']
          .filter((name) => sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(name) && hasModuleId(name))
          .map((name) => `${name === 'assessments' ? 'assessment_id' : 'question_id'} NOT IN (SELECT id FROM ${name} WHERE module_id IS NOT NULL)`);
        if (excluded.length) where = ` WHERE ${excluded.join(' AND ')}`;
      }
      const rows = sqlite.prepare(`SELECT * FROM ${quoteIdentifier(table)}${where}`).all() as Array<Record<string, unknown>>;
      const names = columns.map(quoteIdentifier).join(',');
      const batchSize = 200;
      for (let offset = 0; offset < rows.length; offset += batchSize) {
        const batch = rows.slice(offset, offset + batchSize);
        const values: string[] = [];
        const parameters: unknown[] = [];
        for (let rowIndex = 0; rowIndex < batch.length; rowIndex += 1) {
          const rowPlaceholders = columns.map((_, columnIndex) => `$${rowIndex * columns.length + columnIndex + 1}`);
          values.push(`(${rowPlaceholders.join(',')})`);
          parameters.push(...columns.map((column) => batch[rowIndex][column]));
        }
        await client.query(
          `INSERT INTO ${quoteIdentifier(table)} (${names}) VALUES ${values.join(',')} ON CONFLICT DO NOTHING`,
          parameters,
        );
      }
      if (serialTables.has(table)) {
        await client.query(
          `SELECT setval(pg_get_serial_sequence($1, 'id'), COALESCE((SELECT MAX(id) FROM ${quoteIdentifier(table)}), 1), (SELECT COUNT(*) > 0 FROM ${quoteIdentifier(table)}))`,
          [table],
        );
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    sqlite.close();
  }
}

const ready = initialize();

parentPort?.on('message', async (message) => {
  const control = new Int32Array(message.controlBuffer as SharedArrayBuffer);
  const response = new Uint8Array(message.responseBuffer as SharedArrayBuffer);
  try {
    await ready;
    const translated = translateSql(String(message.sql));
    const sql = message.mode === 'run'
      ? withConflictAndReturning(translated.sql, translated.ignoredInsert)
      : translated.sql;
    const result = await client.query(sql, message.params || []);
    let value: unknown;
    if (message.mode === 'get') value = result.rows[0];
    else if (message.mode === 'all') value = result.rows;
    else if (message.mode === 'run') value = {
      changes: result.rowCount || 0,
      lastInsertRowid: Number(result.rows[0]?.id || 0),
    };
    else value = null;
    writeReply(control, response, { ok: true, value });
  } catch (error) {
    writeReply(control, response, { ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

function writeReply(control: Int32Array, target: Uint8Array, reply: unknown): void {
  let encoded = new TextEncoder().encode(JSON.stringify(reply));
  if (encoded.length > target.length) {
    encoded = new TextEncoder().encode(JSON.stringify({ ok: false, error: 'PostgreSQL response exceeded the 32 MB bridge limit' }));
  }
  target.set(encoded);
  Atomics.store(control, 1, encoded.length);
  Atomics.store(control, 0, 1);
  Atomics.notify(control, 0);
}
