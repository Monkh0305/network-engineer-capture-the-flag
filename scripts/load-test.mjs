// Load test for proposal 2.3.6.6 ("support up to 40 concurrent users").
// Plain Node (>= 22, built-in fetch), no dependencies.
//
// RUN ONLY AGAINST A THROWAWAY SERVER. The script registers test users, creates competition
// variants (random throwaway flags) and a competition room in whatever database the server uses.
//
// 1) Build and start a throwaway server on a spare port, with a scratch database:
//      npm run build
//      SQLite : cd <empty scratch dir> && PORT=3999 DATABASE_URL= SUPABASE_DATABASE_URL= \
//                 node --experimental-strip-types <repo>/server.ts
//               (server/db.ts creates network_ctf.db in the current working directory)
//      PostgreSQL: the worker resolves server/postgres-worker.ts and supabase/schema.sql from the cwd and,
//               when `missions` is empty, imports seed content from <cwd>/network_ctf.db. So do NOT start it
//               from the repo root (that reads the real network_ctf.db). Use a scratch root instead:
//                 a) create a fresh seeded SQLite file in it: cd <scratch> && DATABASE_URL= node \
//                    --experimental-strip-types --input-type=module -e "(await import('file:///<repo>/server/db.ts')).initDatabase()"
//                 b) cmd /c mklink /J server <repo>\server  and  cmd /c mklink /J supabase <repo>\supabase
//                    (remove later with `cmd /c rmdir server`, never rm -rf)
//                 c) cd <scratch> && PORT=3999 DATABASE_URL=postgres://user:pw@localhost:5432/<throwaway_db> \
//                    node --experimental-strip-types <repo>/server.ts
// 2) Create an admin test account: register it through the app, then promote it in the scratch DB
//      UPDATE users SET role='admin' WHERE email='lt-admin@example.test';
// 3) Run:
//      BASE_URL=http://localhost:3999 ADMIN_EMAIL=lt-admin@example.test ADMIN_PASSWORD=... \
//        node scripts/load-test.mjs
//
// Environment (all optional except where noted):
//   BASE_URL            default http://localhost:3000
//   USERS               concurrent virtual users, default 40
//   DURATION_SEC        steady-state duration, default 60
//   THINK_MIN_MS/THINK_MAX_MS  think time between a user's requests, default 500/2000
//                       (set both to 0 for a stress test instead of a realistic user mix)
//   USER_PREFIX         test username prefix, default "lt" (users lt01..ltNN, emails lt01@example.test)
//   USER_PASSWORD       password for the test users, default "LoadTest-Passw0rd"
//   ADMIN_EMAIL/ADMIN_PASSWORD  admin test account (needed for the competition part; skipped otherwise)
//   SETUP_VARIANTS      "0" to never create variants; default creates 2 throwaway variants
//                       (random FLAG{...}) when the room mission has fewer than 2 active ones
//   FLAG_INTERVAL_MS    per-user wrong-flag interval, default 10000 (limit is 10/min per user per room)
//   ROOM_START_AFTER_SEC  host starts the room this many seconds into the run, default 15
//   JSON_OUT            write the raw summary as JSON to this path
//
// Rate limits: login/register have no per-IP limiter, so 40 users from one IP is fine. Flag submissions
// are limited to 10/min per user per room/mission (server/rate-limit.ts); the script paces below that and
// reports any 429 in its own column. Nothing in production code is changed or bypassed.
//
// Pass criteria: error rate < 1% (5xx, network errors, unexpected statuses; expected 4xx excluded)
// and p95 < 1000 ms over the steady-state phase. Exit code 0 = pass, 1 = fail, 2 = setup failure.

import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const BASE_URL = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const USERS = Number(process.env.USERS || 40);
const DURATION_SEC = Number(process.env.DURATION_SEC || 60);
const THINK_MIN_MS = Number(process.env.THINK_MIN_MS ?? 500);
const THINK_MAX_MS = Number(process.env.THINK_MAX_MS ?? 2000);
const USER_PREFIX = process.env.USER_PREFIX || 'lt';
const USER_PASSWORD = process.env.USER_PASSWORD || 'LoadTest-Passw0rd';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || '';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SETUP_VARIANTS = process.env.SETUP_VARIANTS !== '0';
const FLAG_INTERVAL_MS = Number(process.env.FLAG_INTERVAL_MS || 10000);
const ROOM_START_AFTER_SEC = Number(process.env.ROOM_START_AFTER_SEC || 15);
const P95_LIMIT_MS = 1000;
const ERROR_RATE_LIMIT = 0.01;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const think = () => sleep(THINK_MIN_MS + Math.random() * Math.max(0, THINK_MAX_MS - THINK_MIN_MS));
const randomFlag = () => `FLAG{loadtest_${randomBytes(8).toString('hex')}}`;

// ---------------- metrics ----------------
function createRecorder() {
  const endpoints = new Map();
  return {
    endpoints,
    record(label, ms, outcome, status) {
      let entry = endpoints.get(label);
      if (!entry) {
        entry = { latencies: [], ok: 0, expected4xx: 0, rateLimited: 0, errors: 0, unreachable: 0, statuses: {} };
        endpoints.set(label, entry);
      }
      // Transport failures (server down) are errors but fail fast, so they are kept out of the
      // latency arrays; otherwise a crashed server would show a misleadingly low p95.
      if (status === 'network') entry.unreachable += 1;
      else entry.latencies.push(ms);
      entry[outcome] += 1;
      entry.statuses[status] = (entry.statuses[status] || 0) + 1;
    },
  };
}

const setupStats = createRecorder();
const steadyStats = createRecorder();
let recorder = setupStats;
const errorSamples = [];

// expected: statuses (besides 2xx) that are a normal answer for this call, e.g. 403 before questions are done.
async function call(session, method, path, label, { body, expected = [] } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (session?.cookie) headers.Cookie = session.cookie;
  const started = performance.now();
  let status = 0;
  let data = null;
  let response = null;
  try {
    response = await fetch(`${BASE_URL}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    status = response.status;
    const text = await response.text();
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  } catch (error) {
    data = { error: error instanceof Error ? error.message : String(error) };
  }
  const ms = performance.now() - started;
  let outcome;
  if (status >= 200 && status < 300) outcome = 'ok';
  else if (status === 429) outcome = 'rateLimited';
  else if (expected.includes(status)) outcome = 'expected4xx';
  else outcome = 'errors';
  recorder.record(label, ms, outcome, status || 'network');
  if (outcome === 'errors' && errorSamples.length < 15) errorSamples.push({ label, status: status || 'network', error: data?.error ?? data });
  return { status, data, response };
}

function sessionCookie(response) {
  const cookies = response?.headers.getSetCookie?.() || [];
  const match = cookies.map((value) => value.split(';')[0]).find((value) => value.startsWith('network_ctf_session='));
  return match || null;
}

async function registerOrLogin(username, email, password) {
  const session = { username, email, cookie: null, user: null };
  let result = await call(session, 'POST', '/api/auth/register', 'POST /api/auth/register', { body: { username, email, password }, expected: [409] });
  if (result.status === 409) result = await call(session, 'POST', '/api/auth/login', 'POST /api/auth/login', { body: { email, password } });
  session.cookie = sessionCookie(result.response);
  session.user = result.data?.user || null;
  if (!session.cookie) throw new Error(`Could not sign in ${email}: ${result.status} ${JSON.stringify(result.data)}`);
  return session;
}

async function login(email, password) {
  const session = { email, cookie: null, user: null };
  const result = await call(session, 'POST', '/api/auth/login', 'POST /api/auth/login', { body: { email, password } });
  session.cookie = sessionCookie(result.response);
  session.user = result.data?.user || null;
  if (!session.cookie) throw new Error(`Admin login failed: ${result.status} ${JSON.stringify(result.data)}`);
  return session;
}

// ---------------- setup ----------------
async function setupCompetition(admin) {
  const me = await call(admin, 'GET', '/api/auth/me', 'GET /api/auth/me');
  const role = me.data?.user?.role ?? me.data?.role;
  if (role !== 'admin') throw new Error(`ADMIN_EMAIL is not an admin (role=${role})`);
  const missions = (await call(admin, 'GET', '/api/competitions/missions', 'GET /api/competitions/missions')).data?.missions || [];
  if (!missions.length) throw new Error('No published missions');
  let mission = missions.find((item) => Number(item.activeVariantCount) >= 2) || missions[0];
  const missing = 2 - Number(mission.activeVariantCount || 0);
  if (missing > 0) {
    if (!SETUP_VARIANTS) throw new Error(`Mission ${mission.id} has < 2 active variants and SETUP_VARIANTS=0`);
    for (let index = 0; index < missing; index += 1) {
      const created = await call(admin, 'POST', '/api/admin/variants', 'POST /api/admin/variants', {
        body: { missionId: mission.id, name: `loadtest-${randomBytes(4).toString('hex')}`, flag: randomFlag(), isActive: true },
      });
      if (created.status !== 201) throw new Error(`Variant creation failed: ${created.status} ${JSON.stringify(created.data)}`);
    }
  }
  const room = await call(admin, 'POST', '/api/competitions/rooms', 'POST /api/competitions/rooms', {
    body: { missionIds: [mission.id], durationMinutes: 10, roomName: 'Load test room', maxParticipants: null },
  });
  if (room.status !== 201) throw new Error(`Room creation failed: ${room.status} ${JSON.stringify(room.data)}`);
  return { code: room.data.room.code, missionId: mission.id };
}

// ---------------- workload ----------------
const shared = { roomStatus: 'lobby', stopAt: 0 };

function pickWeighted(actions) {
  const total = actions.reduce((sum, action) => sum + action.weight, 0);
  let roll = Math.random() * total;
  for (const action of actions) {
    roll -= action.weight;
    if (roll <= 0) return action;
  }
  return actions[actions.length - 1];
}

async function playerLoop(session, competition, index) {
  const state = { missionIds: [], joined: false, nextFlagAt: 0 };
  // Stagger arrival over the first ~5 s like real users opening the app.
  await sleep(Math.random() * 5000);
  const list = await call(session, 'GET', '/api/missions', 'GET /api/missions');
  state.missionIds = (list.data?.missions || []).filter((m) => m.status !== 'locked').map((m) => m.id);
  if (competition) {
    const joined = await call(session, 'POST', `/api/competitions/rooms/${competition.code}/join`, 'POST /api/competitions/rooms/:code/join', { expected: [409] });
    state.joined = joined.status === 200;
  }
  state.nextFlagAt = Date.now() + (index % 10) * (FLAG_INTERVAL_MS / 10);

  const actions = [
    { weight: 15, run: () => call(session, 'GET', '/api/auth/me', 'GET /api/auth/me') },
    { weight: 12, run: () => call(session, 'GET', '/api/progress', 'GET /api/progress') },
    { weight: 10, run: () => call(session, 'GET', '/api/missions', 'GET /api/missions') },
    { weight: 12, run: () => {
      const id = state.missionIds[Math.floor(Math.random() * state.missionIds.length)] || 1;
      return call(session, 'GET', `/api/missions/${id}`, 'GET /api/missions/:id', { expected: [403, 404] });
    } },
    { weight: 6, run: () => {
      const id = state.missionIds[0] || 1;
      return call(session, 'GET', `/api/missions/${id}/questions`, 'GET /api/missions/:id/questions', { expected: [403, 404] });
    } },
    { weight: 8, run: () => call(session, 'GET', '/api/leaderboard', 'GET /api/leaderboard') },
    // Practice flag: the server answers 403 until every mission question is answered correctly,
    // which a load-test user cannot do without the answer key. Counted as expected 4xx.
    { weight: 2, run: () => {
      const id = state.missionIds[0] || 1;
      return call(session, 'POST', `/api/missions/${id}/complete`, 'POST /api/missions/:id/complete (wrong flag)', { body: { submittedFlag: randomFlag() }, expected: [403] });
    } },
  ];
  if (competition && state.joined) {
    // The room page polls its state; weight it as the heaviest action.
    actions.push({ weight: 25, run: async () => {
      const result = await call(session, 'GET', `/api/competitions/rooms/${competition.code}`, 'GET /api/competitions/rooms/:code');
      if (result.data?.room?.status) shared.roomStatus = result.data.room.status;
      return result;
    } });
  }

  while (Date.now() < shared.stopAt) {
    if (competition && state.joined && shared.roomStatus === 'running' && Date.now() >= state.nextFlagAt) {
      state.nextFlagAt = Date.now() + FLAG_INTERVAL_MS;
      // Random wrong flag: never another variant's flag, so no disqualification.
      await call(session, 'POST', `/api/competitions/rooms/${competition.code}/flag`, 'POST /api/competitions/rooms/:code/flag (wrong)', {
        body: { missionId: competition.missionId, flag: randomFlag() }, expected: [409],
      });
    } else {
      await pickWeighted(actions).run();
    }
    await think();
  }
}

async function hostLoop(admin, competition) {
  const startAt = Date.now() + ROOM_START_AFTER_SEC * 1000;
  let started = false;
  while (Date.now() < shared.stopAt) {
    if (!started && Date.now() >= startAt) {
      started = true;
      const result = await call(admin, 'POST', `/api/competitions/rooms/${competition.code}/start`, 'POST /api/competitions/rooms/:code/start');
      if (result.status !== 200) console.warn(`Room start failed: ${result.status} ${JSON.stringify(result.data)}`);
    }
    const state = await call(admin, 'GET', `/api/competitions/rooms/${competition.code}`, 'GET /api/competitions/rooms/:code (host)');
    if (state.data?.room?.status) shared.roomStatus = state.data.room.status;
    await sleep(2000);
  }
}

// ---------------- report ----------------
function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const rank = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank))];
}

function summarize(stats, seconds) {
  const rows = [];
  const all = [];
  const totals = { count: 0, ok: 0, expected4xx: 0, rateLimited: 0, errors: 0, unreachable: 0 };
  for (const [label, entry] of [...stats.endpoints].sort((a, b) => a[0].localeCompare(b[0]))) {
    const sorted = [...entry.latencies].sort((a, b) => a - b);
    all.push(...sorted);
    const count = entry.ok + entry.expected4xx + entry.rateLimited + entry.errors;
    totals.count += count;
    for (const key of ['ok', 'expected4xx', 'rateLimited', 'errors', 'unreachable']) totals[key] += entry[key];
    rows.push({ label, count, ok: entry.ok, expected4xx: entry.expected4xx, rateLimited: entry.rateLimited, errors: entry.errors, unreachable: entry.unreachable,
      rps: count / seconds, p50: percentile(sorted, 50), p95: percentile(sorted, 95), p99: percentile(sorted, 99), max: sorted[sorted.length - 1] || 0,
      statuses: entry.statuses });
  }
  all.sort((a, b) => a - b);
  const overall = { label: 'ALL', ...totals, rps: totals.count / seconds, p50: percentile(all, 50), p95: percentile(all, 95), p99: percentile(all, 99), max: all[all.length - 1] || 0 };
  return { rows, overall };
}

function printTable(title, summary) {
  console.log(`\n${title}`);
  const header = ['endpoint', 'n', 'ok', 'exp4xx', '429', 'err', 'req/s', 'p50', 'p95', 'p99', 'max'];
  const line = (row) => [row.label.padEnd(52), String(row.count).padStart(5), String(row.ok).padStart(5), String(row.expected4xx).padStart(6),
    String(row.rateLimited).padStart(4), String(row.errors).padStart(4), row.rps.toFixed(2).padStart(6),
    ...[row.p50, row.p95, row.p99, row.max].map((v) => `${Math.round(v)}`.padStart(6))].join(' ');
  console.log([header[0].padEnd(52), header[1].padStart(5), header[2].padStart(5), header[3].padStart(6), header[4].padStart(4), header[5].padStart(4),
    header[6].padStart(6), ...header.slice(7).map((h) => `${h}(ms)`.padStart(6))].join(' '));
  for (const row of summary.rows) console.log(line(row));
  console.log(line(summary.overall));
}

// ---------------- main ----------------
async function main() {
  console.log(`Load test -> ${BASE_URL}: ${USERS} users, ${DURATION_SEC}s, think ${THINK_MIN_MS}-${THINK_MAX_MS}ms`);
  const health = await fetch(`${BASE_URL}/health`).then((r) => r.json()).catch((error) => ({ error: error.message }));
  console.log(`Health: ${JSON.stringify(health)}`);

  const setupStarted = performance.now();
  let admin = null;
  let competition = null;
  if (ADMIN_EMAIL && ADMIN_PASSWORD) {
    admin = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
    competition = await setupCompetition(admin);
    console.log(`Competition room ${competition.code} (mission ${competition.missionId})`);
  } else {
    console.log('ADMIN_EMAIL/ADMIN_PASSWORD not set: competition part skipped');
  }
  const sessions = await Promise.all(Array.from({ length: USERS }, (_, index) => {
    const name = `${USER_PREFIX}${String(index + 1).padStart(2, '0')}`;
    return registerOrLogin(name, `${name}@example.test`, USER_PASSWORD);
  }));
  const setupSeconds = (performance.now() - setupStarted) / 1000;

  recorder = steadyStats;
  const steadyStarted = performance.now();
  shared.stopAt = Date.now() + DURATION_SEC * 1000;
  await Promise.all([
    ...sessions.map((session, index) => playerLoop(session, competition, index)),
    ...(competition ? [hostLoop(admin, competition)] : []),
  ]);
  const steadySeconds = (performance.now() - steadyStarted) / 1000;

  if (competition) {
    recorder = setupStats;
    await call(admin, 'POST', `/api/competitions/rooms/${competition.code}/end`, 'POST /api/competitions/rooms/:code/end (cleanup)', { expected: [409] });
  }

  const setup = summarize(setupStats, setupSeconds);
  const steady = summarize(steadyStats, steadySeconds);
  printTable(`Setup phase (${setupSeconds.toFixed(1)}s: ${USERS} register/login, admin, variants, room) - not part of pass criteria`, setup);
  printTable(`Steady state (${steadySeconds.toFixed(1)}s, ${USERS} concurrent users)`, steady);
  console.log(`Final room status: ${shared.roomStatus}`);

  const errorRate = steady.overall.count ? steady.overall.errors / steady.overall.count : 1;
  const slowEndpoints = steady.rows.filter((row) => row.p95 >= P95_LIMIT_MS).map((row) => row.label);
  const pass = errorRate < ERROR_RATE_LIMIT && steady.overall.p95 < P95_LIMIT_MS && !steady.overall.unreachable;
  console.log(`\nError rate: ${(errorRate * 100).toFixed(2)}% (limit < ${ERROR_RATE_LIMIT * 100}%, expected 4xx and 429 excluded)`);
  console.log(`p95 overall: ${Math.round(steady.overall.p95)}ms (limit < ${P95_LIMIT_MS}ms)`);
  if (steady.overall.unreachable) console.log(`!!! SERVER UNREACHABLE: ${steady.overall.unreachable} requests failed at transport level (server down?). Latency percentiles exclude them and are not representative.`);
  if (slowEndpoints.length) console.log(`Endpoints with p95 >= ${P95_LIMIT_MS}ms: ${slowEndpoints.join(', ')}`);
  if (errorSamples.length) console.log(`Error samples: ${JSON.stringify(errorSamples, null, 1)}`);
  console.log(pass ? 'RESULT: PASS' : 'RESULT: FAIL');

  if (process.env.JSON_OUT) {
    writeFileSync(process.env.JSON_OUT, JSON.stringify({ baseUrl: BASE_URL, users: USERS, durationSec: DURATION_SEC, setup, steady, errorRate, pass, errorSamples }, null, 2));
  }
  process.exitCode = pass ? 0 : 1;
}

main().catch((error) => {
  console.error(`Setup failure: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 2;
});
