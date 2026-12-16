import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import { missionScore, compareStandings } from '../server/competition-scoring.ts';

// A fresh database in a temporary directory; never touch local/remote user data.
// Optional: COMPETITION_TEST_DATABASE_URL=<empty throwaway PostgreSQL database> runs the same tests on PG
// (run from the project root; the PG worker applies supabase/schema.sql).
const originalDirectory = process.cwd();
const directory = mkdtempSync(path.join(tmpdir(), 'network-ctf-tests-'));
const postgresUrl = process.env.COMPETITION_TEST_DATABASE_URL || '';
process.env.DATABASE_URL = postgresUrl;
process.env.SUPABASE_DATABASE_URL = '';
if (!postgresUrl) process.chdir(directory);
const { db, initDatabase } = await import('../server/db.ts');
initDatabase();
const { requireAuth, createSession } = await import('../server/auth.ts');
const { competitionsRouter } = await import('../server/competitions.ts');
const { playerProfileRouter, initializePlayerProfiles } = await import('../server/playerProfile.ts');
initializePlayerProfiles();
const cookies = [];
for (const name of ['host-test', 'player-one-test', 'player-two-test', 'other-host-test']) {
  const result = db.prepare('INSERT INTO users(username,email,password_hash,created_at) VALUES(?,?,?,?)')
    .run(name, `${name}@example.test`, 'unused', new Date().toISOString());
  cookies.push(`network_ctf_session=${createSession(Number(result.lastInsertRowid))}`);
}
const app = express();
app.use(express.json(), requireAuth);
app.use('/api/competitions', competitionsRouter);
app.use('/api/competitions', playerProfileRouter);
const server = app.listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}/api/competitions`;
async function request(user, route, method = 'GET', body) {
  const response = await fetch(base + route, {
    method, headers: { Cookie: cookies[user], 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}
// Live leaderboard: other members expose only these fields until the room ends.
const liveFields = ['userId', 'username', 'joinedAt', 'isBot', 'avatar', 'isCurrentUser', 'rank', 'score', 'solvedCount', 'status'];
function noSecretKeys(value) {
  if (!value || typeof value !== 'object') return;
  for (const [key, item] of Object.entries(value)) {
    assert.doesNotMatch(key, /flag|variant|answer|hintText|hash/i, `Leaked field: ${key}`);
    noSecretKeys(item);
  }
}
function liveView(state) {
  noSecretKeys(state);
  const text = JSON.stringify(state);
  for (const flag of variantFlags.values()) assert.ok(!text.includes(flag), 'flag value leaked');
  for (const member of state.members.filter(item => !item.isCurrentUser)) {
    assert.deepEqual(Object.keys(member).filter(key => !liveFields.includes(key)), [], `extra fields for ${member.username}`);
    assert.equal(typeof member.rank, 'number');
    assert.equal(typeof member.score, 'number');
    assert.equal(typeof member.solvedCount, 'number');
  }
  for (let index = 1; index < state.members.length; index++) assert.ok(state.members[index - 1].rank <= state.members[index].rank, 'members are ranked');
}
const missionIds = db.prepare("SELECT id FROM missions WHERE status='published' ORDER BY id LIMIT 3").all().map(row => row.id);
// Rooms require >= 2 active variants per mission and never accept target_flag:
// seed two hashed variants per mission and submit the flag of the member's room variant.
const { hashFlag } = await import('../server/flags.ts');
const variantFlags = new Map();
for (const missionId of missionIds) {
  for (const suffix of ['a', 'b']) {
    const flag = `FLAG{competition_test_${missionId}_${suffix}}`;
    const variantId = Number(db.prepare(`INSERT INTO variants(mission_id,name,description,scenario_text,flag_hash,topology_json,checklists_json,is_active,created_at,updated_at)
      VALUES(?,?,'','',?,'{}','[]',1,?,?)`).run(missionId, `Test ${suffix}`, hashFlag(flag), new Date().toISOString(), new Date().toISOString()).lastInsertRowid);
    variantFlags.set(variantId, flag);
  }
}
async function roomFlag(user, route, missionId) {
  const variant = await request(user, `${route}/missions/${missionId}/variant`);
  assert.equal(variant.status, 200);
  return variantFlags.get(variant.data.variant.id);
}
async function room({ bots = false } = {}) {
  const created = await request(0, '/rooms', 'POST', { missionIds, durationMinutes: 5, maxParticipants: 20 });
  assert.equal(created.status, 201);
  const code = created.data.room.code;
  for (const user of [1, 2]) assert.equal((await request(user, `/rooms/${code}/join`, 'POST')).status, 200);
  if (bots) assert.equal((await request(0, `/rooms/${code}/bots`, 'POST', { count: 1 })).status, 200);
  assert.equal((await request(0, `/rooms/${code}/start`, 'POST')).status, 200);
  db.prepare("UPDATE competition_rooms SET status='running',started_at=? WHERE code=?")
    .run(new Date(Date.now() - 1000).toISOString(), code);
  return { code, id: created.data.room.id };
}

test('role filtering, hint/flag responses, reconnect, shared ranks and host authorization', async () => {
  const { code } = await room({ bots: true });
  const route = `/rooms/${code}`;
  const player = await request(1, route);
  liveView(player.data);
  assert.equal(player.data.isHost, false);
  assert.equal(player.data.missions[0].scoreValue, 1000);
  const playerBoard = await request(1, `${route}/leaderboard`);
  assert.equal(playerBoard.status, 200);
  liveView({ members: playerBoard.data.leaderboard });
  assert.equal((await request(3, `${route}/leaderboard`)).status, 403);
  assert.equal((await request(1, `${route}/end`, 'POST', { isHost: true })).status, 403);
  assert.equal((await request(3, `${route}/end`, 'POST')).status, 403);
  const host = await request(0, `${route}/leaderboard`);
  assert.equal(host.status, 200);
  assert.equal(host.data.leaderboard.length, 3);
  assert.ok(host.data.leaderboard.some(member => member.isBot));
  assert.ok(host.data.leaderboard.every(member => member.score === 0 && member.rank === 1));
  const hints = await request(1, `${route}/hints?missionId=${missionIds[0]}`);
  assert.equal(typeof hints.data.hints[0].penalty, 'number');
  assert.ok(hints.data.hints.every(hint => hint.hintText === null));
  const hintId = hints.data.hints[0].id;
  const unlocked = await request(1, `${route}/hints/${hintId}`, 'POST');
  assert.equal(unlocked.status, 200);
  assert.equal(typeof unlocked.data.totalPenalty, 'number');
  // Another player never receives the hint text unlocked by player one.
  assert.equal((await request(2, `${route}/hints?missionId=${missionIds[0]}`)).data.hints.find(hint => hint.id === hintId).hintText, null);
  const hostHints = await request(0, `${route}/hints?missionId=${missionIds[0]}`);
  assert.equal(typeof hostHints.data.hints[0].penalty, 'number');
  const flag = await roomFlag(1, route, missionIds[0]);
  const submission = await request(1, `${route}/flag`, 'POST', { missionId: missionIds[0], flag });
  assert.equal(submission.data.success, true);
  assert.ok(submission.data.awardedScore > 1000);
  assert.equal(submission.data.score, submission.data.awardedScore);
  liveView(submission.data.state);
  assert.deepEqual(submission.data.state.solvedMissionIds, [missionIds[0]]);
  assert.equal((await request(1, `${route}/join`, 'POST')).status, 409);
  liveView((await request(1, route)).data);
  // Player two follows player one's live score, rank and progress, but nothing else.
  const rival = await request(2, route);
  liveView(rival.data);
  const leader = rival.data.members[0];
  assert.equal(leader.username, 'player-one-test');
  assert.equal(leader.rank, 1);
  assert.equal(leader.score, submission.data.score);
  assert.equal(leader.solvedCount, 1);
  assert.equal(leader.status, 'active');
  const me = rival.data.members.find(member => member.isCurrentUser);
  assert.equal(me.score, 0);
  assert.ok(me.rank > 1);
  const hostSubmission = await request(0, `${route}/flag`, 'POST', { missionId: missionIds[0], flag });
  assert.equal(hostSubmission.status, 409);
  assert.ok(host.data.leaderboard.every(member => member.username !== 'host-test'));
  for (const action of ['hints/1', 'answer', 'finish']) {
    assert.equal((await request(0, `${route}/${action}`, 'POST', {})).status, 409);
  }
});

test('ending twice freezes results and blocks all scoring actions', async () => {
  const { code } = await room();
  const route = `/rooms/${code}`;
  const ended = await request(0, `${route}/end`, 'POST');
  assert.equal(ended.status, 200);
  assert.equal(ended.data.room.status, 'finished');
  assert.equal(ended.data.room.endReason, 'host_ended');
  const repeat = await request(0, `${route}/end`, 'POST');
  assert.equal(repeat.status, 200);
  assert.deepEqual(repeat.data.room, ended.data.room);
  assert.deepEqual(repeat.data.members, ended.data.members);
  for (const user of [1, 2]) {
    assert.equal((await request(user, `${route}/leaderboard`)).status, 200);
    for (const [action, body] of [['flag', { missionId: missionIds[0], flag: 'anything' }], ['hints/1', {}], ['answer', { questionId: 1, answer: 'anything' }], ['finish', {}]]) {
      assert.equal((await request(user, `${route}/${action}`, 'POST', body)).status, 409);
    }
  }
  await request(1, `${route}/cancel`, 'POST');
  assert.deepEqual((await request(0, route)).data.members, ended.data.members);
});

test('timeout preserves earned flag scores and repeated ending cannot change finalization', async () => {
  const { code, id } = await room();
  const route = `/rooms/${code}`;
  const flag = await roomFlag(1, route, missionIds[0]);
  await request(1, `${route}/flag`, 'POST', { missionId: missionIds[0], flag });
  const earned = db.prepare('SELECT score FROM competition_members WHERE room_id=? AND user_id=(SELECT id FROM users WHERE username=?)').get(id, 'player-one-test').score;
  db.prepare('UPDATE competition_rooms SET started_at=? WHERE id=?').run(new Date(Date.now() - 301000).toISOString(), id);
  const final = await request(1, route);
  assert.equal(final.data.room.status, 'finished');
  assert.equal(final.data.room.endReason, 'timeout');
  assert.equal(final.data.members.find(member => member.isCurrentUser).score, earned);
  assert.equal((await request(0, `${route}/end`, 'POST')).data.room.endedAt, final.data.room.endedAt);
});

test('human completion waits for bots; all finished reveals full final scores', async () => {
  const { code, id } = await room({ bots: true });
  const route = `/rooms/${code}`;
  for (const user of [1, 2]) {
    for (const missionId of missionIds) {
      const flag = await roomFlag(user, route, missionId);
      const result = await request(user, `${route}/flag`, 'POST', { missionId, flag });
      assert.equal(result.data.success, true);
      assert.equal(typeof result.data.awardedScore, 'number');
    }
  }
  assert.equal((await request(0, route)).data.room.status, 'running');
  db.prepare('UPDATE competition_rooms SET started_at=? WHERE id=?').run(new Date(Date.now() - 290000).toISOString(), id);
  const final = await request(1, route);
  assert.equal(final.data.room.status, 'finished');
  assert.equal(final.data.room.endReason, 'all_finished');
  assert.ok(final.data.members.every(member => typeof member.score === 'number'));
  assert.equal(final.data.members.find(member => member.isBot).solvedCount, missionIds.length);
});

test('the last human flag immediately returns the complete final scoreboard', async () => {
  const { code } = await room();
  let last;
  for (const user of [1, 2]) {
    for (const missionId of missionIds) {
      const flag = await roomFlag(user, `/rooms/${code}`, missionId);
      last = await request(user, `/rooms/${code}/flag`, 'POST', { missionId, flag });
    }
  }
  assert.equal(last.data.state.room.status, 'finished');
  assert.equal(last.data.state.room.endReason, 'all_finished');
  assert.ok(last.data.state.members.every(member => member.score > 3000 && member.score <= 4500));
  assert.equal(last.data.state.members.length, 2);
  assert.equal((await request(0, `/rooms/${code}/end`, 'POST')).status, 200);
});

test('host-only rooms stay running with an empty board and the host does not use player capacity', async () => {
  const created = await request(0, '/rooms', 'POST', { missionIds, durationMinutes: 5, maxParticipants: 2 });
  const code = created.data.room.code;
  assert.deepEqual(created.data.members, []);
  await request(0, `/rooms/${code}/start`, 'POST');
  db.prepare("UPDATE competition_rooms SET status='running',started_at=? WHERE code=?")
    .run(new Date(Date.now() - 1000).toISOString(), code);
  assert.equal((await request(0, `/rooms/${code}`)).data.room.status, 'running');
  await request(0, `/rooms/${code}/end`, 'POST');

  const lobby = await request(0, '/rooms', 'POST', { missionIds, durationMinutes: 5, maxParticipants: 2 });
  for (const user of [1, 2]) {
    assert.equal((await request(user, `/rooms/${lobby.data.room.code}/join`, 'POST')).status, 200);
  }
  assert.equal((await request(0, `/rooms/${lobby.data.room.code}`)).data.members.length, 2);
});

test('time bonus boundaries, score floor, and standings tie breakers', () => {
  assert.equal(missionScore(1000, 1800000, 360000, 0), 1400);
  assert.equal(missionScore(1000, 1800000, 900000, 30), 1220);
  assert.equal(missionScore(1000, 1800000, 1440000, 60), 1040);
  assert.equal(missionScore(1000, 1800000, 0, 0), 1500);
  assert.equal(missionScore(1000, 1800000, 1800000, 0), 1000);
  assert.equal(missionScore(1000, 1800000, 1, 0), 1499);
  assert.equal(missionScore(1000, 1800000, 0, 9999), 0);
  const member = { score: 1000, solvedCount: 1, lastSolvedAt: '2026-10-06T01:00:00Z' };
  assert.ok(compareStandings({ ...member, solvedCount: 2 }, member) < 0);
  assert.ok(compareStandings(member, { ...member, lastSolvedAt: '2026-10-06T01:01:00Z' }) < 0);
  assert.equal(compareStandings(member, { ...member }), 0);
});

test('multiple missions use room time, hints deduct once per mission, and unfinished missions cost nothing', async () => {
  const { code, id } = await room();
  const route = `/rooms/${code}`;
  const start = Date.now();
  db.prepare('UPDATE competition_rooms SET duration_seconds=1800,started_at=? WHERE id=?').run(new Date(start).toISOString(), id);
  const addHint = (missionId, penalty) => Number(db.prepare('INSERT INTO hints(mission_id,hint_order,hint_text,xp_penalty) VALUES(?,99,?,?)').run(missionId, 'Scoring test hint', penalty).lastInsertRowid);
  const secondHint = addHint(missionIds[1], 30);
  const thirdHint = addHint(missionIds[2], 60);
  const realNow = Date.now;
  try {
    for (const [index, minutes] of [6, 15, 24].entries()) {
      Date.now = () => start + minutes * 60000;
      const hintId = index === 1 ? secondHint : index === 2 ? thirdHint : null;
      if (hintId) {
        for (let repeat = 0; repeat < 2; repeat++) assert.equal((await request(1, `${route}/hints/${hintId}`, 'POST')).status, 200);
      }
      const missionId = missionIds[index];
      const flag = await roomFlag(1, route, missionId);
      const submitted = await request(1, `${route}/flag`, 'POST', { missionId, flag, elapsedMs: 0, score: 999999 });
      assert.equal(submitted.data.success, true);
      liveView(submitted.data.state);
      assert.equal((await request(1, `${route}/flag`, 'POST', { missionId, flag })).status, 409);
      if (hintId) assert.equal((await request(1, `${route}/hints/${hintId}`, 'POST')).status, 409);
    }
    const board = await request(0, `${route}/leaderboard`);
    assert.equal(board.data.leaderboard.find(member => member.username === 'player-one-test').score, 3660);
    assert.equal(board.data.leaderboard.find(member => member.username === 'player-one-test').hintsUsed, 2);
    const unfinishedHint = addHint(missionIds[0], 100);
    await request(2, `${route}/hints/${unfinishedHint}`, 'POST');
    // Old question endpoints cannot replace accumulated mission scores.
    const question = db.prepare(`SELECT question.* FROM competition_room_questions map JOIN questions question ON question.id=map.question_id WHERE map.room_id=? LIMIT 1`).get(id);
    assert.equal((await request(2, `${route}/answer`, 'POST', { questionId: question.id, answer: question[`option_${question.correct_answer.toLowerCase()}`] })).data.isCorrect, true);
    assert.equal((await request(0, `${route}/leaderboard`)).data.leaderboard.find(member => member.username === 'player-two-test').score, 0);
    assert.equal((await request(2, `${route}/finish`, 'POST')).status, 409);
    Date.now = () => start + 30 * 60000;
    assert.equal((await request(2, `${route}/flag`, 'POST', { missionId: missionIds[0], flag: 'anything' })).status, 409);
    const final = await request(2, route);
    assert.equal(final.data.room.status, 'finished');
    assert.equal(final.data.members.find(member => member.username === 'player-one-test').score, 3660);
    assert.equal(final.data.members.find(member => member.isCurrentUser).score, 0);
  } finally {
    Date.now = realNow;
  }
});

test('profiles persist personal edits without changing another account or scoring data', async () => {
  const initial = await request(1, '/profile');
  assert.equal(initial.data.profile.displayName, 'player-one-test');
  const updated = await request(1, '/profile', 'PUT', { displayName: ' New Player ', bio: 'Learning networking', avatar: null, userId: 999, score: 999999 });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.user.displayName, 'New Player');
  assert.equal(updated.data.user.avatar, null);
  assert.equal((await request(1, '/profile')).data.profile.displayName, 'New Player');
  assert.equal((await request(2, '/profile')).data.profile.displayName, 'player-two-test');
  assert.equal((await request(1, '/profile', 'PUT', { displayName: '', bio: '', avatar: null })).status, 400);
  assert.equal((await request(1, '/profile', 'PUT', { displayName: 'Player', bio: 'x'.repeat(201), avatar: null })).status, 400);
  assert.equal((await request(1, '/profile', 'PUT', { displayName: 'Player', bio: '', avatar: 'data:image/svg+xml;base64,PHN2Zz4=' })).status, 400);
  assert.equal((await request(1, '/profile', 'PUT', { displayName: 'Player', bio: '', avatar: 'data:image/jpeg;base64,ZmFrZQ==' })).status, 400);
  const avatar = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aHf8AAAAASUVORK5CYII=';
  const avatarSaved = await request(1, '/profile', 'PUT', { displayName: 'Player', bio: '', avatar });
  assert.equal(avatarSaved.status, 200);
  assert.equal(avatarSaved.data.user.avatar, avatar);
  assert.equal((await request(1, '/profile')).data.profile.avatar, avatar);
  assert.equal((await fetch(base + '/profile')).status, 401);
});

test('host cannot compete, players see only live leaderboard fields of others, legacy competing host cannot end or cancel', async () => {
  const { code, id } = await room({ bots: true });
  const route = `/rooms/${code}`;
  assert.equal((await request(0, `${route}/missions/${missionIds[0]}/variant`)).status, 409);
  const flag = await roomFlag(2, route, missionIds[0]);
  assert.equal((await request(2, `${route}/flag`, 'POST', { missionId: missionIds[0], flag })).data.success, true);
  const view = (await request(1, route)).data;
  assert.equal(view.room.status, 'running');
  liveView(view);
  const others = view.members.filter(member => !member.isCurrentUser);
  assert.equal(others.length, 2);
  for (const member of others) {
    for (const key of ['correctCount', 'lastSolvedAt', 'hintsUsed', 'elapsedMs', 'finishedAt', 'botDifficulty', 'isDisqualified']) assert.equal(key in member, false, key);
  }
  assert.equal(others.find(member => member.username === 'player-two-test').solvedCount, 1);
  assert.equal(others.find(member => member.isBot).avatar !== undefined, true);
  assert.equal(typeof view.members.find(member => member.isCurrentUser).solvedCount, 'number');
  // A disqualified rival is shown as 'disqualified' on the live board, ranked last.
  db.prepare(`INSERT INTO competition_disqualifications(room_id,user_id,mission_id,reason,created_at)
    SELECT ?,id,?,'other_variant_flag',? FROM users WHERE username=?`).run(id, missionIds[0], new Date().toISOString(), 'player-two-test');
  const afterDq = (await request(1, route)).data;
  liveView(afterDq);
  assert.equal(afterDq.members.at(-1).username, 'player-two-test');
  assert.equal(afterDq.members.at(-1).status, 'disqualified');
  assert.equal((await request(0, route)).data.members.find(member => member.username === 'player-two-test').solvedCount, 1);
  // Rooms created before the host stopped being a member still have a host member row.
  db.prepare('INSERT INTO competition_members(room_id,user_id,joined_at) SELECT ?,id,? FROM users WHERE username=?').run(id, new Date().toISOString(), 'host-test');
  assert.equal((await request(0, `${route}/end`, 'POST')).status, 403);
  assert.equal((await request(0, `${route}/cancel`, 'POST')).status, 403);
  assert.equal(db.prepare('SELECT status FROM competition_rooms WHERE id=?').get(id).status, 'running');
});

test('profile history contains finished player rooms only with the same final standings', async () => {
  const live = await room();
  const profile = (await request(1, '/profile')).data;
  assert.ok(profile.history.length > 0);
  assert.ok(!profile.history.some(item => item.code === live.code));
  assert.equal(profile.stats.competitions, profile.history.length);
  assert.equal(profile.stats.bestRank, Math.min(...profile.history.map(item => item.rank)));
  assert.equal(profile.stats.completedMissions, 3);
  const first = profile.history[0];
  const final = (await request(1, `/rooms/${first.code}`)).data;
  const me = final.members.find(member => member.isCurrentUser);
  assert.equal(first.score, me.score);
  assert.equal(first.rank, me.rank);
  assert.equal((await request(0, '/profile')).data.stats.competitions, 0);
  assert.deepEqual((await request(0, '/profile')).data.history, []);
});

after(async () => {
  await new Promise(resolve => server.close(resolve));
  db.close();
  if (!postgresUrl) process.chdir(originalDirectory);
  rmSync(directory, { recursive: true, force: true });
});
