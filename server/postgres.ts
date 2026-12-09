import { Worker } from 'node:worker_threads';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface DatabaseRunResult {
  changes: number;
  lastInsertRowid: number | bigint;
}

export interface PreparedStatementLike {
  get(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
  run(...params: unknown[]): DatabaseRunResult;
}

export interface DatabaseLike {
  prepare(sql: string): PreparedStatementLike;
  exec(sql: string): void;
  close(): void;
}

type QueryMode = 'get' | 'all' | 'run' | 'exec';
type WorkerReply = { ok: true; value: unknown } | { ok: false; error: string };

const responseBytes = 32 * 1024 * 1024;
const queryTimeoutMs = 60_000;

class PostgresSyncDatabase implements DatabaseLike {
  private readonly worker: Worker;

  constructor(connectionString: string) {
    const moduleWorkerPath = fileURLToPath(new URL('./postgres-worker.ts', import.meta.url));
    const functionRoot = process.env.LAMBDA_TASK_ROOT || process.cwd();
    const workerPath = existsSync(moduleWorkerPath)
      ? moduleWorkerPath
      : path.join(functionRoot, 'server', 'postgres-worker.ts');
    if (!existsSync(workerPath)) throw new Error(`PostgreSQL worker file not found: ${workerPath}`);

    this.worker = new Worker(workerPath, {
      workerData: { connectionString, projectRoot: path.resolve(path.dirname(workerPath), '..') },
      execArgv: ['--experimental-strip-types'],
    });
    this.execute('exec', 'SELECT 1', []);
  }

  private execute(mode: QueryMode, sql: string, params: unknown[]): any {
    const controlBuffer = new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT * 3);
    const responseBuffer = new SharedArrayBuffer(responseBytes);
    const control = new Int32Array(controlBuffer);
    this.worker.postMessage({ mode, sql, params, controlBuffer, responseBuffer });

    const waitResult = Atomics.wait(control, 0, 0, queryTimeoutMs);
    if (waitResult === 'timed-out') {
      throw new Error(`PostgreSQL query timed out after ${queryTimeoutMs}ms`);
    }

    const length = Atomics.load(control, 1);
    const payload = new TextDecoder().decode(new Uint8Array(responseBuffer, 0, length));
    const reply = JSON.parse(payload) as WorkerReply;
    if ('error' in reply) throw new Error(reply.error);
    return reply.value;
  }

  prepare(sql: string): PreparedStatementLike {
    return {
      get: (...params) => this.execute('get', sql, params),
      all: (...params) => this.execute('all', sql, params),
      run: (...params) => this.execute('run', sql, params),
    };
  }

  exec(sql: string): void {
    this.execute('exec', sql, []);
  }

  close(): void {
    void this.worker.terminate();
  }
}

export function postgresConnectionString(): string | undefined {
  return process.env.DATABASE_URL || process.env.SUPABASE_DATABASE_URL || undefined;
}

export function createPostgresDatabase(): DatabaseLike {
  const connectionString = postgresConnectionString();
  if (!connectionString) throw new Error('DATABASE_URL or SUPABASE_DATABASE_URL is required');
  return new PostgresSyncDatabase(connectionString);
}
