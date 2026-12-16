import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';

// Fresh SQLite DB in a temporary directory; never touches network_ctf.db.
const originalDirectory = process.cwd();
const directory = mkdtempSync(path.join(tmpdir(), 'network-ctf-hardening-'));
process.env.DATABASE_URL = '';
process.env.SUPABASE_DATABASE_URL = '';
process.chdir(directory);
const { db, initDatabase } = await import('../server/db.ts');
initDatabase();
const { apiRouter, apiErrorHandler } = await import('../server/api.ts');
const { createSession } = await import('../server/auth.ts');
const { allowRateLimited, resetRateLimits } = await import('../server/rate-limit.ts');
const cookies = ['hardening-learner', 'hardening-admin'].map((name, index) => {
  const id = Number(db.prepare('INSERT INTO users(username,email,password_hash,created_at) VALUES(?,?,?,?)')
    .run(name, `${name}@example.test`, 'unused', new Date().toISOString()).lastInsertRowid);
  if (index === 1) db.prepare("UPDATE users SET role='admin' WHERE id=?").run(id);
  return `network_ctf_session=${createSession(id)}`;
});
const app = express();
app.use(express.json(), apiRouter);
app.use(apiErrorHandler); // same app-level order as server.ts / netlify / vite
const server = app.listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const putProfile = body => fetch(`${base}/api/competitions/profile`, { method: 'PUT', headers: { Cookie: cookies[0], 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('rate-limit sweep keeps buckets that are still inside their own window', () => {
  resetRateLimits();
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    for (let index = 0; index <= 10000; index += 1) allowRateLimited(`reset:${index}`, 1, 15 * 60 * 1000);
    now += 2 * 60 * 1000;
    allowRateLimited('flag:sweep:1', 10, 60 * 1000); // triggers the sweep with a 60 s window
    assert.equal(allowRateLimited('reset:5', 1, 15 * 60 * 1000), false);
  } finally {
    Date.now = realNow;
    resetRateLimits();
  }
});

test('rate-limit namespaces are isolated: flooding reset keys never evicts other buckets', () => {
  resetRateLimits();
  try {
    for (const key of ['flag:room:1:7', 'module-assessment:01:7', 'profile:7']) assert.equal(allowRateLimited(key, 1, 60 * 1000), true);
    for (let index = 0; index <= 50000; index += 1) allowRateLimited(`reset:flood-${index}`, 5, 15 * 60 * 1000);
    for (const key of ['flag:room:1:7', 'module-assessment:01:7', 'profile:7']) assert.equal(allowRateLimited(key, 1, 60 * 1000), false, key);
  } finally {
    resetRateLimits();
  }
});

test('profile update strips control/bidi characters and is rate limited', async () => {
  resetRateLimits();
  const saved = await putProfile({ displayName: 'Safe\u202EName\u0007\u200B', bio: 'x\u2066y\u0000\r\nline\n\n\n\nend\u200B', avatar: null });
  assert.equal(saved.status, 200);
  const body = await saved.json();
  assert.equal(body.profile.displayName, 'SafeName');
  // Bio keeps (normalized, capped) newlines but drops other control/format characters.
  assert.equal(body.profile.bio, 'xy\nline\n\nend');
  const statuses = [];
  for (let index = 0; index < 10; index += 1) statuses.push((await putProfile({ displayName: 'Player', bio: '', avatar: null })).status);
  assert.deepEqual(statuses.filter(status => status === 429).length, 1);
  assert.equal(statuses.at(-1), 429);
  resetRateLimits();
});

test('lesson upload returns safe validation messages only', async () => {
  const form = new FormData();
  form.append('file', new Blob([Buffer.from([0, 1, 2])], { type: 'application/octet-stream' }), 'lab.txt');
  const response = await fetch(`${base}/api/learning/labs/01/file`, { method: 'PUT', headers: { Cookie: cookies[1] }, body: form });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'Only safe .pkt or .pka filenames are allowed' });
});

test('malformed JSON bodies get a generic 400 without a stack trace', async () => {
  const response = await fetch(`${base}/api/competitions/profile`, { method: 'PUT', headers: { Cookie: cookies[0], 'Content-Type': 'application/json' }, body: '{"displayName":' });
  assert.equal(response.status, 400);
  const text = await response.text();
  assert.deepEqual(JSON.parse(text), { error: 'Invalid request' });
  assert.doesNotMatch(text, /SyntaxError|at .*\(|node_modules/);
});

after(async () => {
  await new Promise(resolve => server.close(resolve));
  db.close();
  process.chdir(originalDirectory);
  rmSync(directory, { recursive: true, force: true });
});
