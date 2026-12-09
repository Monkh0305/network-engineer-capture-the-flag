import { postgresConnectionString } from './postgres.ts';
import { db } from './db.ts';

export const databaseProvider = postgresConnectionString() ? 'postgresql' : 'sqlite';

export async function checkDatabaseHealth(): Promise<{ status: 'up' | 'down'; error?: string }> {
  try {
    db.prepare('SELECT 1 AS healthy').get();
    return { status: 'up' };
  } catch (error) {
    return { status: 'down', error: error instanceof Error ? error.message : String(error) };
  }
}
