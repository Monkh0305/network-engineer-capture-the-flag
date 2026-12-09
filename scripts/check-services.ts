import 'dotenv/config';
import pg from 'pg';
import { createClient } from '@supabase/supabase-js';

const results: Array<{ service: string; status: string; detail: string }> = [];
const databaseUrl = process.env.DATABASE_URL || process.env.SUPABASE_DATABASE_URL;

if (databaseUrl) {
  const client = new pg.Client({
    connectionString: databaseUrl,
    ssl: databaseUrl.includes('localhost') ? undefined : { rejectUnauthorized: false },
  });
  try {
    await client.connect();
    await client.query('SELECT 1');
    results.push({ service: 'PostgreSQL', status: 'ready', detail: 'Connection succeeded' });
  } catch (error) {
    results.push({ service: 'PostgreSQL', status: 'error', detail: error instanceof Error ? error.message : String(error) });
  } finally {
    await client.end().catch(() => undefined);
  }
} else {
  results.push({ service: 'PostgreSQL', status: 'local', detail: 'DATABASE_URL is empty; the app will use SQLite' });
}

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (supabaseUrl && supabaseKey) {
  try {
    const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } });
    const { error } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1 });
    if (error) throw error;
    results.push({ service: 'Supabase Auth', status: 'ready', detail: 'Admin API succeeded' });
  } catch (error) {
    results.push({ service: 'Supabase Auth', status: 'error', detail: error instanceof Error ? error.message : String(error) });
  }
} else {
  results.push({ service: 'Supabase Auth', status: 'disabled', detail: 'Supabase URL/service role key not configured' });
}

results.push({
  service: 'Gemini AI',
  status: process.env.GEMINI_API_KEY ? 'configured' : 'disabled',
  detail: process.env.GEMINI_API_KEY ? `Model: ${process.env.GEMINI_MODEL || 'gemini-2.5-flash'}` : 'GEMINI_API_KEY not configured',
});

console.table(results);
if (results.some((result) => result.status === 'error')) process.exitCode = 1;
