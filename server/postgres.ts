import { Worker } from 'node:worker_threads';
import { existsSync } from 'node:fs';
import path from 'node:path';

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
const queryTimeoutMs = process.env.LAMBDA_TASK_ROOT ? 18_000 : 60_000;

class PostgresSyncDatabase implements DatabaseLike {
  private readonly worker: Worker;
  private closed = false;
  // Allocated once and reused: Atomics.wait blocks this thread, so only one query is in flight.
  // Replaced only after a timeout, so a late reply from the abandoned query cannot land in the next one's buffer.
  private controlBuffer = new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT * 3);
  private responseBuffer = new SharedArrayBuffer(responseBytes);

  constructor(connectionString: string) {
    const functionRoot = process.env.LAMBDA_TASK_ROOT || process.cwd();
    const workerPath = path.join(functionRoot, 'server', 'postgres-worker.ts');
    if (!existsSync(workerPath)) throw new Error(`PostgreSQL worker file not found: ${workerPath}`);

    this.worker = new Worker(workerPath, {
      workerData: { connectionString, projectRoot: path.resolve(path.dirname(workerPath), '..') },
      execArgv: ['--experimental-strip-types'],
    });
    this.execute('exec', 'SELECT 1', []);
  }

  private execute(mode: QueryMode, sql: string, params: unknown[]): any {
    if (this.closed) throw new Error('PostgreSQL connection is closed');
    const { controlBuffer, responseBuffer } = this;
    const control = new Int32Array(controlBuffer);
    Atomics.store(control, 0, 0);
    Atomics.store(control, 1, 0);
    this.worker.postMessage({ mode, sql, params, controlBuffer, responseBuffer });

    const waitResult = Atomics.wait(control, 0, 0, queryTimeoutMs);
    if (waitResult === 'timed-out') {
      this.controlBuffer = new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT * 3);
      this.responseBuffer = new SharedArrayBuffer(responseBytes);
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
    this.closed = true;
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
