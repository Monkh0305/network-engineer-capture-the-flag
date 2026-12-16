import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';

// Fresh SQLite DB in a temporary directory; never touches network_ctf.db.
const originalDirectory = process.cwd();
const directory = mkdtempSync(path.join(tmpdir(), 'network-ctf-streak-'));
process.env.DATABASE_URL = '';
process.env.SUPABASE_DATABASE_URL = '';
process.env.AUTH_PROVIDER = '';
process.chdir(directory);
const { db, initDatabase } = await import('../server/db.ts');
initDatabase();
const { apiRouter, apiErrorHandler } = await import('../server/api.ts');
const { createSession } = await import('../server/auth.ts');
const { activityDate, nextStreak, recordDailyActivity } = await import('../server/streak.ts');

const app = express();
app.use(express.json(), apiRouter);
app.use(apiErrorHandler);
const server = app.listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const readUser = id => db.prepare('SELECT id, streak, last_active_date, last_activity FROM users WHERE id = ?').get(id);
const createUser = (name, streak = 0) => Number(db.prepare('INSERT INTO users(username,email,password_hash,streak,created_at) VALUES(?,?,?,?,?)')
  .run(name, `${name}@example.test`, 'unused', streak, new Date().toISOString()).lastInsertRowid);

test('migration 017 adds users.last_active_date and is recorded', () => {
  assert.ok(db.prepare('PRAGMA table_info(users)').all().some(column => column.name === 'last_active_date'));
  assert.ok(db.prepare("SELECT id FROM schema_migrations WHERE id='017_user_activity_streak'").get());
});

test('activityDate uses the Asia/Bangkok (UTC+7) calendar day', () => {
  assert.equal(activityDate('2026-12-16T16:59:59.000Z'), '2026-12-16');
  assert.equal(activityDate('2026-12-16T17:00:00.000Z'), '2026-12-17');
  assert.equal(activityDate('not a date'), null);
});

test('nextStreak rules', () => {
  assert.equal(nextStreak(0, null, '2026-12-16'), 1);
  assert.equal(nextStreak(4, '2026-12-16', '2026-12-16'), 4);
  assert.equal(nextStreak(4, '2026-12-15', '2026-12-16'), 5);
  assert.equal(nextStreak(4, '2026-12-14', '2026-12-16'), 1);
  assert.equal(nextStreak(0, '2026-12-16', '2026-12-16'), 1);
  assert.equal(nextStreak(9, '2026-12-31', '2027-01-01'), 10);
});

test('a new user registered through the API starts at 0', async () => {
  const response = await fetch(`${base}/api/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'streak-new', email: 'streak-new@example.test', password: 'password123' }),
  });
  assert.equal(response.status, 200);
  const { user } = await response.json();
  assert.equal(user.streak, 0);
  assert.equal(readUser(user.id).streak, 0);
  assert.equal(readUser(user.id).last_active_date, null);
});

test('first activity sets 1, same day unchanged, next day +1, gap resets to 1', () => {
  const id = createUser('streak-days');
  const at = iso => recordDailyActivity(readUser(id), new Date(iso));
  assert.equal(at('2026-12-10T02:00:00.000Z'), 1);
  assert.equal(readUser(id).last_active_date, '2026-12-10');
  assert.equal(at('2026-12-10T16:30:00.000Z'), 1); // 23:30 Bangkok, same day
  assert.equal(at('2026-12-10T17:30:00.000Z'), 2); // 00:30 Bangkok next day
  assert.equal(at('2026-12-12T03:00:00.000Z'), 3);
  assert.equal(at('2026-12-14T03:00:00.000Z'), 1); // skipped 13th
  assert.equal(readUser(id).streak, 1);
});

test('legacy users keep their streak using last_activity until the first counted day', () => {
  const id = createUser('streak-legacy', 7);
  db.prepare('UPDATE users SET last_activity = ? WHERE id = ?').run('2026-12-09T05:00:00.000Z', id);
  assert.equal(recordDailyActivity(readUser(id), new Date('2026-12-10T05:00:00.000Z')), 8);
  const stale = createUser('streak-stale', 7);
  db.prepare('UPDATE users SET last_activity = ? WHERE id = ?').run('2026-12-01T05:00:00.000Z', stale);
  assert.equal(recordDailyActivity(readUser(stale), new Date('2026-12-10T05:00:00.000Z')), 1);
});

test('authenticated requests record the day at most once and /api/progress reports it', async () => {
  const id = createUser('streak-http');
  const cookie = `network_ctf_session=${createSession(id)}`;
  const me = await (await fetch(`${base}/api/auth/me`, { headers: { Cookie: cookie } })).json();
  assert.equal(me.user.streak, 1);
  assert.equal(me.user.last_active_date, undefined);
  const progress = await (await fetch(`${base}/api/progress`, { headers: { Cookie: cookie } })).json();
  assert.equal(progress.stats.currentStreak, 1);
  assert.equal(readUser(id).last_active_date, activityDate(new Date()));
});

test('admin progress reset sets the streak to 0', async () => {
  const learner = createUser('streak-reset', 5);
  db.prepare('UPDATE users SET last_active_date = ? WHERE id = ?').run(activityDate(new Date()), learner);
  const admin = createUser('streak-admin');
  db.prepare("UPDATE users SET role='admin' WHERE id=?").run(admin);
  const response = await fetch(`${base}/api/admin/users/${learner}/progress/reset`, { method: 'POST', headers: { Cookie: `network_ctf_session=${createSession(admin)}` } });
  assert.equal(response.status, 200);
  assert.equal(readUser(learner).streak, 0);
  assert.equal(readUser(learner).last_active_date, null);
  // the next activity, even later the same day, starts a new streak at 1
  assert.equal(recordDailyActivity(readUser(learner)), 1);
});

after(async () => {
  await new Promise(resolve => server.close(resolve));
  db.close();
  process.chdir(originalDirectory);
  rmSync(directory, { recursive: true, force: true });
});
