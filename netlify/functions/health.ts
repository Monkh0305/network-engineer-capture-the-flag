import pg from 'pg';

const { Client } = pg;

export const handler = async () => {
  const connectionString = process.env.DATABASE_URL || process.env.SUPABASE_DATABASE_URL;
  if (!connectionString) {
    return response(503, { status: 'degraded', database: 'DATABASE_URL is not configured for Functions' });
  }

  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 7_000,
    statement_timeout: 7_000,
  });

  try {
    await client.connect();
    await client.query('SELECT 1');
    return response(200, { status: 'ok', database: 'up', provider: 'postgresql' });
  } catch (error) {
    const message = error instanceof Error ? error.message.replace(connectionString, '[redacted]') : 'Unknown database error';
    console.error('Database health check failed:', message);
    return response(503, { status: 'degraded', database: 'down', error: message });
  } finally {
    await client.end().catch(() => undefined);
  }
};

function response(statusCode: number, payload: Record<string, string>) {
  return {
    statusCode,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    body: JSON.stringify(payload),
  };
}
