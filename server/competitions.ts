import { Router, type Request } from 'express';
import { db } from './db.ts';
import { getAuthenticatedUser } from './auth.ts';
import { logActivity } from './activity.ts';
import { getStoredLabForMission, sendStoredFile, sendStoredLab } from './adminPacketTracer.ts';
import { FlagConfigError } from './flags.ts';
import { allowFlagSubmission } from './rate-limit.ts';
import { assignVariant, checkVariantFlag, countActiveVariants, getAssignedVariant, logFlagSubmission, redirectToDriveLab, resolveVariantLab, toPublicVariant, VARIANT_LAB_MISSING } from './variants.ts';
import { checkAndAwardAchievements } from './adminAchievements.ts';
import { compareStandings, missionScore } from './competition-scoring.ts';

export const competitionsRouter = Router();

const ROOM_STATUS = {
  WAITING: 'waiting', COUNTDOWN: 'countdown', RUNNING: 'running', FINISHED: 'finished', CANCELLED: 'cancelled',
} as const;
const waitingStatuses = new Set<string>([ROOM_STATUS.WAITING, 'lobby']);
const botNames = ['PacketHunter','RouterMaster','SwitchWizard','SubnetGhost','VLANRunner','RouteSeeker','PingMaster','CoreNode','NetProbe','TraceHunter'];
const botAvatars = ['router','switch','server','packet','terminal','node'];

// Language-agnostic code; the client shows the TH/EN message.
export const COMPETITION_DISQUALIFIED = 'COMPETITION_DISQUALIFIED';
// PM rule: every room mission needs >= 2 active variants (anti flag sharing).
export const MIN_ROOM_VARIANTS = 2;
function missionsWithoutVariants(missionIds: number[]): number[] {
  return missionIds.filter((id) => countActiveVariants(id) < MIN_ROOM_VARIANTS);
}
function insufficientVariants(missionIds: number[]) {
  return { error: `Each competition challenge needs at least ${MIN_ROOM_VARIANTS} active variants`, code: 'INSUFFICIENT_VARIANTS', missionIds };
}

const isDisqualified = (roomId: number, userId: number) =>
  Boolean(db.prepare('SELECT id FROM competition_disqualifications WHERE room_id=? AND user_id=?').get(roomId, userId));

const roomCode = () => Math.random().toString(36).slice(2, 8).toUpperCase();
const normalized = (value: unknown) => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

function getRoom(code: string) {
  return db.prepare(`SELECT room.id,room.code,room.mission_id AS missionId,mission.title AS missionTitle,
    mission.description AS missionDescription,mission.scenario_text AS scenarioText,mission.category,mission.difficulty,
    mission.packet_tracer_file AS packetTracerFile,
    room.host_user_id AS hostUserId,host.username AS hostName,room.status,room.duration_seconds AS durationSeconds,
    room.started_at AS startedAt,room.ended_at AS endedAt,room.ended_by AS endedBy,room.end_reason AS endReason,
    room.room_name AS roomName,room.max_participants AS maxParticipants,room.created_at AS createdAt
    FROM competition_rooms room JOIN missions mission ON mission.id=room.mission_id
    JOIN users host ON host.id=room.host_user_id WHERE room.code=?`).get(code.toUpperCase()) as any;
}

function requireMember(req: Request, code: string) {
  const room = getRoom(code);
  if (!room) return { error: 'Room not found', status: 404 } as const;
  const user = getAuthenticatedUser(req);
  const member = (db.prepare('SELECT * FROM competition_members WHERE room_id=? AND user_id=?').get(room.id, user.id) as any) || null;
  // The host manages the room without being a participant (no member row).
  if (!member && room.hostUserId !== user.id) return { error: 'Join this room first', status: 403 } as const;
  return { room, user, member };
}

// Live ranking (proposal 2.3.1.7 / 2.4.4): every member sees rank, score, solved count and status of
// everyone while the room runs. Other members' details (hints, timings, bot difficulty) stay hidden until
// the room has ended; only a host who is not competing (no member row) sees them live. A legacy host
// with a member row is treated as a player.
const isSpectatingHost = (access: { room: any; user: { id: number }; member: any }) => access.room.hostUserId === access.user.id && !access.member;
const resultsRevealed = (room: any, spectatingHost: boolean) => spectatingHost || room.status === ROOM_STATUS.FINISHED || room.status === ROOM_STATUS.CANCELLED;
// Whitelisted fields of another member on the live leaderboard (no flags, variants, answers or hints).
const liveMember = (member: any) => ({ userId: member.userId, username: member.username, joinedAt: member.joinedAt, isBot: member.isBot,
  avatar: member.avatar ?? null, isCurrentUser: member.isCurrentUser, rank: member.rank, score: Number(member.score) || 0,
  solvedCount: Number(member.solvedCount) || 0, status: member.status });

// Ends a running room once it has at least one participant (member who has not left, or bot)
// and nobody is still active. Disqualified members are stored as finished, so they never block.
function finishRoomIfAllDone(roomId: number, endedAt: string) {
  const counts = db.prepare(`SELECT
    (SELECT COUNT(*) FROM competition_members WHERE room_id=? AND status<>'left') AS members,
    (SELECT COUNT(*) FROM competition_bots WHERE room_id=?) AS bots,
    (SELECT COUNT(*) FROM competition_members WHERE room_id=? AND status='active') AS activeMembers,
    (SELECT COUNT(*) FROM competition_bots WHERE room_id=? AND status='active') AS activeBots`).get(roomId, roomId, roomId, roomId) as any;
  if (Number(counts.members) + Number(counts.bots) === 0 || Number(counts.activeMembers) + Number(counts.activeBots) > 0) return false;
  return Number(db.prepare("UPDATE competition_rooms SET status='finished',ended_at=?,end_reason='all_finished' WHERE id=? AND status='running'").run(endedAt, roomId).changes) > 0;
}

function updateRoomClock(room: any) {
  if (room.status === ROOM_STATUS.COUNTDOWN && room.startedAt && Date.now() >= Date.parse(room.startedAt)) {
    db.prepare("UPDATE competition_rooms SET status='running' WHERE id=? AND status='countdown'").run(room.id);
    room.status = ROOM_STATUS.RUNNING;
  }
  if (room.status === 'running' && room.startedAt) {
    const elapsed = Date.now() - Date.parse(room.startedAt);
    const bots = db.prepare("SELECT id,difficulty FROM competition_bots WHERE room_id=? AND status='active'").all(room.id) as Array<{ id: number; difficulty: string }>;
    for (const bot of bots) {
      const pace = bot.difficulty === 'hard' ? 0.45 : bot.difficulty === 'easy' ? 0.8 : 0.62;
      const targetMs = Math.min(room.durationSeconds * 1000 - 1000, Math.round(room.durationSeconds * 1000 * pace + (bot.id % 17) * 1000));
      if (elapsed >= targetMs) {
        const hintsUsed = bot.id % 3;
        const solvedAt = new Date(Date.parse(room.startedAt) + targetMs).toISOString();
        const values = db.prepare('SELECT score_value AS scoreValue FROM competition_room_missions WHERE room_id=?').all(room.id) as Array<{ scoreValue: number }>;
        const botScore = values.reduce((sum, item) => sum + missionScore(Number(item.scoreValue), room.durationSeconds * 1000, targetMs, 0), 0);
        db.prepare("UPDATE competition_bots SET status='finished',finished_at=?,last_solved_at=?,solved_count=?,elapsed_ms=?,score=? WHERE id=?")
          .run(solvedAt, solvedAt, values.length, targetMs, Math.max(0, botScore - hintsUsed * 10), bot.id);
      }
    }
    const now = new Date().toISOString();
    if (finishRoomIfAllDone(room.id, now)) {
      room.status = 'finished';
      room.endedAt = now;
      room.endReason = 'all_finished';
    }
  }
  if (room.status === 'running' && room.startedAt && Date.now() >= Date.parse(room.startedAt) + room.durationSeconds * 1000) {
    const finishedAt = new Date(Date.parse(room.startedAt) + room.durationSeconds * 1000).toISOString();
    db.prepare(`UPDATE competition_members SET finished_at=COALESCE(finished_at,?),elapsed_ms=COALESCE(elapsed_ms,?)
      WHERE room_id=? AND finished_at IS NULL`).run(finishedAt, room.durationSeconds * 1000, room.id);
    db.prepare("UPDATE competition_rooms SET status='finished',ended_at=?,end_reason='timeout' WHERE id=? AND status='running'").run(finishedAt, room.id);
    room.status = 'finished';
    room.endedAt = finishedAt;
    room.endReason = 'timeout';
  }
}

function remainingSeconds(room: any, nowMs = Date.now()) {
  if (room.status === ROOM_STATUS.FINISHED || room.status === ROOM_STATUS.CANCELLED) return 0;
  if (!room.startedAt) return room.durationSeconds;
  return Math.max(0, Math.ceil((Date.parse(room.startedAt) + room.durationSeconds * 1000 - nowMs) / 1000));
}

// Protected actions always verify expiry. This sweep additionally closes an
// idle running room even when no participant is currently sending requests.
const competitionClock = setInterval(() => {
  try {
    const rooms = db.prepare(`SELECT id,status,duration_seconds AS durationSeconds,started_at AS startedAt
      FROM competition_rooms WHERE status='running'`).all() as any[];
    rooms.forEach(updateRoomClock);
  } catch (err) {
    console.error('competition clock sweep failed', err);
  }
}, 1000);
competitionClock.unref();

function requireRunning(access: { room: any; member: any }) {
  updateRoomClock(access.room);
  if (!access.member) return 'The host is not a participant in this competition';
  if (isDisqualified(access.room.id, access.member.user_id)) return 'You have been disqualified from this competition';
  if (access.room.status !== ROOM_STATUS.RUNNING) return 'Competition is not accepting submissions';
  if (!access.room.startedAt) return 'Competition start time is missing';
  if (access.member.status === 'finished' || access.member.finished_at) return 'You have already finished this competition';
  if (access.member.status === 'left') return 'You are no longer an active participant';
  return null;
}

export function roomState(req: Request, code: string) {
  const access = requireMember(req, code);
  if ('error' in access) return access;
  updateRoomClock(access.room);
  const missions = db.prepare(`SELECT mission.id,mission.mission_number AS missionNumber,mission.title,mission.description,
    mission.scenario_text AS scenarioText,mission.category,mission.difficulty,mission.estimated_minutes AS estimatedMinutes,
    mission.packet_tracer_file AS packetTracerFile,map.order_index AS orderIndex,map.score_value AS scoreValue
    FROM competition_room_missions map JOIN missions mission ON mission.id=map.mission_id
    WHERE map.room_id=? ORDER BY map.order_index,mission.id`).all(access.room.id) as any[];
  const members = db.prepare(`SELECT member.user_id AS userId,user.username,member.joined_at AS joinedAt,
    member.finished_at AS finishedAt,member.correct_count AS correctCount,member.hints_used AS hintsUsed,member.is_bot AS isBot,
    member.elapsed_ms AS elapsedMs,member.score,member.status,member.last_solved_at AS lastSolvedAt,
    CASE WHEN EXISTS (SELECT 1 FROM competition_disqualifications dq WHERE dq.room_id=member.room_id AND dq.user_id=member.user_id) THEN 1 ELSE 0 END AS isDisqualified,
    (SELECT COUNT(*) FROM competition_mission_solves solve WHERE solve.room_id=member.room_id AND solve.user_id=member.user_id) AS solvedCount
    FROM competition_members member JOIN users user ON user.id=member.user_id WHERE member.room_id=?
    ORDER BY member.score DESC,member.correct_count DESC,
      CASE WHEN member.finished_at IS NULL THEN 1 ELSE 0 END,member.finished_at,
      CASE WHEN member.last_solved_at IS NULL THEN 1 ELSE 0 END,member.last_solved_at,member.joined_at,user.id`).all(access.room.id) as any[];
  const bots = db.prepare(`SELECT -id AS userId,display_name AS username,joined_at AS joinedAt,finished_at AS finishedAt,
    solved_count AS correctCount,0 AS hintsUsed,1 AS isBot,elapsed_ms AS elapsedMs,score,status,
    last_solved_at AS lastSolvedAt,solved_count AS solvedCount,difficulty AS botDifficulty,avatar,0 AS isDisqualified
    FROM competition_bots WHERE room_id=?`).all(access.room.id) as any[];
  // Disqualified members are stored as finished (DB status CHECK) and reported as 'disqualified', ranked last.
  for (const member of members) if (Number(member.isDisqualified)) member.status = 'disqualified';
  const standing = (a: any, b: any) => Number(a.isDisqualified) - Number(b.isDisqualified)
    || compareStandings({ ...a, score: Number(a.score), solvedCount: Number(a.solvedCount) }, { ...b, score: Number(b.score), solvedCount: Number(b.solvedCount) });
  const byJoin = (a: any, b: any) => Date.parse(a.joinedAt) - Date.parse(b.joinedAt) || a.userId - b.userId;
  const ranked = [...members, ...bots].filter((member) => member.status !== 'left').sort((a, b) => standing(a, b) || byJoin(a, b));
  // Equal standings share a rank.
  const withRanks = ranked.map((member, index) => ({ ...member, rank: index + 1, isCurrentUser: !member.isBot && member.userId === access.user.id }));
  withRanks.forEach((member, index) => { if (index > 0 && standing(ranked[index - 1], ranked[index]) === 0) member.rank = withRanks[index - 1].rank; });
  const isHost = access.room.hostUserId === access.user.id;
  const revealed = resultsRevealed(access.room, isSpectatingHost(access));
  const solvedMissionIds = (db.prepare('SELECT mission_id AS missionId FROM competition_mission_solves WHERE room_id=? AND user_id=? ORDER BY solved_at,mission_id')
    .all(access.room.id, access.user.id) as Array<{ missionId: number }>).map((row) => Number(row.missionId));
  const serverNow = Date.now();
  return {
    room: { ...access.room, remainingSeconds: remainingSeconds(access.room, serverNow) },
    missions,
    // Ranked order for everyone. Before the end, the caller's own row is complete and other rows are live fields only.
    members: revealed ? withRanks : withRanks.map((member) => member.isCurrentUser ? member : liveMember(member)),
    isHost,
    serverTime: new Date(serverNow).toISOString(),
    solvedMissionIds,
  };
}

competitionsRouter.get('/missions', (_req, res) => {
  const missions = db.prepare(`SELECT id,mission_number AS missionNumber,title,description,category,difficulty,
    estimated_minutes AS estimatedMinutes,packet_tracer_file AS packetTracerFile,
    (SELECT COUNT(*) FROM variants v WHERE v.mission_id=missions.id AND v.is_active=1) AS activeVariantCount
    FROM missions WHERE status='published' ORDER BY order_index,id`).all();
  res.json({ missions });
});

competitionsRouter.get('/current', (req, res) => {
  const user = getAuthenticatedUser(req);
  const row = db.prepare(`SELECT room.code FROM competition_rooms room LEFT JOIN competition_members member ON member.room_id=room.id AND member.user_id=?
    WHERE room.status IN ('waiting','lobby','countdown','running') AND (room.host_user_id=? OR (member.user_id IS NOT NULL AND member.status<>'left'))
    ORDER BY room.created_at DESC LIMIT 1`).get(user.id, user.id) as { code: string } | undefined;
  res.json({ code: row?.code ?? null });
});

competitionsRouter.post('/rooms', (req, res) => {
  const user = getAuthenticatedUser(req);
  const requestedMissionIds = Array.isArray(req.body.missionIds) ? req.body.missionIds : [req.body.missionId];
  const missionIds = [...new Set<number>(requestedMissionIds.map((value: unknown) => Number(value)))].filter((id) => Number.isInteger(id) && id > 0);
  const missionId = missionIds[0];
  const durationMinutes = Number(req.body.durationMinutes);
  const roomName = String(req.body.roomName || '').trim().slice(0, 80) || `${user.username}'s Competition`;
  const maxParticipants = req.body.maxParticipants == null || req.body.maxParticipants === '' ? null : Number(req.body.maxParticipants);
  if (!missionIds.length || missionIds.length > 20) return res.status(400).json({ error: 'Select 1-20 challenges' });
  if (!Number.isFinite(durationMinutes) || durationMinutes < 5 || durationMinutes > 120) return res.status(400).json({ error: 'Duration must be 5-120 minutes' });
  if (maxParticipants !== null && (!Number.isInteger(maxParticipants) || maxParticipants < 2 || maxParticipants > 200)) return res.status(400).json({ error: 'Maximum participants must be 2-200' });
  const published = missionIds.filter((id) => db.prepare("SELECT id FROM missions WHERE id=? AND status='published'").get(id));
  if (published.length !== missionIds.length) return res.status(404).json({ error: 'One or more challenges were not found' });
  const lacking = missionsWithoutVariants(missionIds);
  if (lacking.length) return res.status(409).json(insufficientVariants(lacking));
  let code = roomCode();
  while (getRoom(code)) code = roomCode();
  const now = new Date().toISOString();
  const result = db.prepare(`INSERT INTO competition_rooms(code,mission_id,host_user_id,status,duration_seconds,room_name,max_participants,created_at)
    VALUES(?,?,?,'lobby',?,?,?,?)`).run(code, missionId, user.id, Math.round(durationMinutes * 60), roomName, maxParticipants, now);
  const id = Number(result.lastInsertRowid);
  const insertMission = db.prepare('INSERT INTO competition_room_missions(room_id,mission_id,order_index,score_value) VALUES(?,?,?,1000)');
  missionIds.forEach((selectedId, index) => insertMission.run(id, selectedId, index + 1));
  const questions = db.prepare(`SELECT id FROM questions ORDER BY CASE WHEN mission_id=? THEN 0 ELSE 1 END,mission_id,id LIMIT 10`).all(missionId) as Array<{ id: number }>;
  const insert = db.prepare('INSERT INTO competition_room_questions(room_id,question_id,order_index) VALUES(?,?,?)');
  questions.forEach((question, index) => insert.run(id, question.id, index + 1));
  res.status(201).json(roomState(req, code));
});

competitionsRouter.post('/rooms/:code/join', (req, res) => {
  const room = getRoom(req.params.code);
  if (!room) return res.status(404).json({ error: 'Room not found' });
  if (!waitingStatuses.has(room.status)) return res.status(409).json({ error: 'This competition has already started' });
  const user = getAuthenticatedUser(req);
  if (room.hostUserId === user.id) return res.json(roomState(req, room.code));
  const existing = db.prepare('SELECT status FROM competition_members WHERE room_id=? AND user_id=?').get(room.id, user.id) as { status: string } | undefined;
  const memberCount = Number((db.prepare("SELECT COUNT(*) AS count FROM competition_members WHERE room_id=? AND status<>'left'").get(room.id) as any).count);
  if (!existing && room.maxParticipants !== null && memberCount >= room.maxParticipants) return res.status(409).json({ error: 'This competition room is full' });
  db.prepare('INSERT OR IGNORE INTO competition_members(room_id,user_id,joined_at) VALUES(?,?,?)').run(room.id, user.id, new Date().toISOString());
  if (existing?.status === 'left') db.prepare("UPDATE competition_members SET status='active' WHERE room_id=? AND user_id=?").run(room.id, user.id);
  res.json(roomState(req, room.code));
});

competitionsRouter.get('/rooms/:code', (req, res) => {
  const state = roomState(req, req.params.code);
  if ('error' in state) return res.status(state.status).json({ error: state.error });
  res.json(state);
});

competitionsRouter.get('/rooms/:code/leaderboard', (req, res) => {
  const access = requireMember(req, req.params.code);
  if ('error' in access) return res.status(access.status).json({ error: access.error });
  const state = roomState(req, req.params.code);
  if ('error' in state) return res.status(state.status).json({ error: state.error });
  if (!('members' in state)) return res.status(500).json({ error: 'Unable to load the leaderboard' });
  res.json({ leaderboard: state.members });
});

competitionsRouter.post('/rooms/:code/start', (req, res) => {
  const access = requireMember(req, req.params.code);
  if ('error' in access) return res.status(access.status).json({ error: access.error });
  if (access.room.hostUserId !== access.user.id) return res.status(403).json({ error: 'Only the host can start' });
  if (!waitingStatuses.has(access.room.status)) return res.status(409).json({ error: 'Room already started' });
  const roomMissionIds = (db.prepare('SELECT mission_id AS missionId FROM competition_room_missions WHERE room_id=?').all(access.room.id) as Array<{ missionId: number }>).map((row) => Number(row.missionId));
  const lacking = missionsWithoutVariants(roomMissionIds);
  if (lacking.length) return res.status(409).json(insufficientVariants(lacking));
  const startsAt = new Date(Date.now() + 4000).toISOString();
  const result = db.prepare("UPDATE competition_rooms SET status='countdown',started_at=? WHERE id=? AND status IN ('waiting','lobby')")
    .run(startsAt, access.room.id);
  if (!result.changes) return res.status(409).json({ error: 'Competition start is already in progress' });
  res.json(roomState(req, access.room.code));
});

competitionsRouter.post('/rooms/:code/bots', (req, res) => {
  const access = requireMember(req, req.params.code);
  if ('error' in access) return res.status(access.status).json({ error: access.error });
  if (access.room.hostUserId !== access.user.id) return res.status(403).json({ error: 'Only the host can add bots' });
  if (!waitingStatuses.has(access.room.status)) return res.status(409).json({ error: 'Bots can only join in the lobby' });
  const count = Math.max(1, Math.min(10, Number(req.body.count) || 1));
  const requestedDifficulty = ['easy','medium','hard','mixed'].includes(req.body.difficulty) ? req.body.difficulty : 'medium';
  for (let index = 0; index < count; index += 1) {
    const baseName = String(req.body.displayName || '').trim().slice(0, 32) || botNames[(Date.now() + index) % botNames.length];
    const duplicate = Number((db.prepare('SELECT COUNT(*) AS count FROM competition_bots WHERE room_id=? AND display_name LIKE ?').get(access.room.id, `${baseName}%`) as any).count);
    const displayName = duplicate ? `${baseName}${duplicate + 1}` : baseName;
    const difficulty = requestedDifficulty === 'mixed' ? ['easy','medium','hard'][(Date.now() + index) % 3] : requestedDifficulty;
    const avatar = botAvatars.includes(req.body.avatar) ? req.body.avatar : botAvatars[(Date.now() + index) % botAvatars.length];
    db.prepare('INSERT INTO competition_bots(room_id,display_name,difficulty,avatar,joined_at) VALUES(?,?,?,?,?)')
      .run(access.room.id, displayName, difficulty, avatar, new Date().toISOString());
  }
  res.json(roomState(req, access.room.code));
});

competitionsRouter.delete('/rooms/:code/bots/:botId', (req, res) => {
  const access = requireMember(req, req.params.code);
  if ('error' in access) return res.status(access.status).json({ error: access.error });
  if (access.room.hostUserId !== access.user.id) return res.status(403).json({ error: 'Only the host can remove bots' });
  if (!waitingStatuses.has(access.room.status)) return res.status(409).json({ error: 'Bots can only be removed in the lobby' });
  db.prepare('DELETE FROM competition_bots WHERE id=? AND room_id=?').run(Math.abs(Number(req.params.botId)), access.room.id);
  res.json(roomState(req, access.room.code));
});

competitionsRouter.post('/rooms/:code/cancel', (req, res) => {
  const access = requireMember(req, req.params.code);
  if ('error' in access) return res.status(access.status).json({ error: access.error });
  // Same rule as /end: a legacy host stored as a member competes and must not void the room.
  if (access.room.hostUserId === access.user.id && access.member) return res.status(403).json({ error: 'A host who competes cannot cancel the competition' });
  if (access.room.hostUserId === access.user.id) {
    const now = new Date().toISOString();
    db.prepare("UPDATE competition_rooms SET status='cancelled',ended_at=?,ended_by=?,end_reason='host_cancelled' WHERE id=? AND status NOT IN ('finished','cancelled')")
      .run(now, access.user.id, access.room.id);
  } else if ([ROOM_STATUS.FINISHED, ROOM_STATUS.CANCELLED].includes(access.room.status)) {
    // Results are final; leaving an ended room must not change the standings.
  } else if (waitingStatuses.has(access.room.status)) {
    db.prepare("UPDATE competition_members SET status='left' WHERE room_id=? AND user_id=?").run(access.room.id, access.user.id);
  } else {
    db.prepare("UPDATE competition_members SET status='left' WHERE room_id=? AND user_id=?").run(access.room.id, access.user.id);
  }
  res.json({ success: true });
});

competitionsRouter.get('/rooms/:code/hints', (req, res) => {
  const access = requireMember(req, req.params.code);
  if ('error' in access) return res.status(access.status).json({ error: access.error });
  const missionId = Number(req.query.missionId || access.room.missionId);
  if (!db.prepare('SELECT 1 FROM competition_room_missions WHERE room_id=? AND mission_id=?').get(access.room.id, missionId)) return res.status(404).json({ error: 'Challenge not found in this room' });
  const hints = db.prepare(`SELECT hint.id,hint.hint_order AS hintOrder,hint.xp_penalty AS penalty,
    CASE WHEN usage.hint_id IS NULL THEN NULL ELSE hint.hint_text END AS hintText,
    CASE WHEN usage.hint_id IS NULL THEN 0 ELSE 1 END AS isUnlocked
    FROM hints hint LEFT JOIN competition_hint_usage usage ON usage.hint_id=hint.id AND usage.room_id=? AND usage.user_id=?
    WHERE hint.mission_id=? ORDER BY hint.hint_order`).all(access.room.id, access.user.id, missionId) as any[];
  res.json({ hints });
});

competitionsRouter.post('/rooms/:code/hints/:hintId', (req, res) => {
  const access = requireMember(req, req.params.code);
  if ('error' in access) return res.status(access.status).json({ error: access.error });
  const unavailable = requireRunning(access);
  if (unavailable) return res.status(409).json({ error: unavailable });
  const hintId = Number(req.params.hintId);
  const hint = db.prepare(`SELECT hint.id,hint.hint_order AS hintOrder,hint.hint_text AS hintText,hint.xp_penalty AS penalty
    FROM hints hint JOIN competition_room_missions map ON map.mission_id=hint.mission_id
    WHERE hint.id=? AND map.room_id=?`).get(hintId, access.room.id) as any;
  if (!hint) return res.status(404).json({ error: 'Hint not found' });
  const hintMission = db.prepare('SELECT mission_id AS missionId FROM hints WHERE id=?').get(hintId) as any;
  if (db.prepare('SELECT 1 FROM competition_mission_solves WHERE room_id=? AND user_id=? AND mission_id=?').get(access.room.id, access.user.id, hintMission.missionId)) {
    return res.status(409).json({ error: 'This challenge has already been solved' });
  }
  db.prepare('INSERT OR IGNORE INTO competition_hint_usage(room_id,user_id,hint_id,used_at) VALUES(?,?,?,?)')
    .run(access.room.id, access.user.id, hintId, new Date().toISOString());
  const usage = db.prepare(`SELECT COUNT(*) AS count,COALESCE(SUM(hint.xp_penalty),0) AS penalty FROM competition_hint_usage usage
    JOIN hints hint ON hint.id=usage.hint_id WHERE usage.room_id=? AND usage.user_id=?`).get(access.room.id, access.user.id) as any;
  db.prepare('UPDATE competition_members SET hints_used=? WHERE room_id=? AND user_id=?').run(usage.count, access.room.id, access.user.id);
  res.json({ ...hint, totalHintsUsed: Number(usage.count), totalPenalty: Number(usage.penalty) });
});

competitionsRouter.post('/rooms/:code/flag', (req, res) => {
  try {
    submitRoomFlag(req, res);
  } catch (err: any) {
    if (err instanceof FlagConfigError) {
      console.error('Competition flag refused:', err.message);
      return res.status(503).json({ error: 'Flag verification is not configured' });
    }
    console.error('Competition flag failed', err);
    if (!res.headersSent) res.status(500).json({ error: 'Unable to check the flag' });
  }
});

function submitRoomFlag(req: Request, res: import('express').Response) {
  const access = requireMember(req, req.params.code);
  if ('error' in access) return res.status(access.status).json({ error: access.error });
  if (isDisqualified(access.room.id, access.user.id)) return res.status(403).json({ error: COMPETITION_DISQUALIFIED, disqualified: true });
  const unavailable = requireRunning(access);
  if (unavailable) return res.status(409).json({ error: unavailable });
  const submittedFlag = String(req.body.flag ?? '').trim();
  const missionId = Number(req.body.missionId || access.room.missionId);
  const mission = db.prepare(`SELECT map.score_value AS scoreValue
    FROM competition_room_missions map JOIN missions mission ON mission.id=map.mission_id
    WHERE map.room_id=? AND mission.id=?`).get(access.room.id, missionId) as any;
  if (!mission) return res.status(404).json({ error: 'Challenge not found in this room' });
  if (!submittedFlag) return res.status(400).json({ error: 'Flag is required' });
  if (!allowFlagSubmission(`room:${access.room.id}`, access.user.id)) return res.status(429).json({ error: 'Too many flag submissions. Please wait a minute and try again.' });
  const incorrectMessage = 'Flag ไม่ถูกต้อง ลองตรวจสอบ Network อีกครั้ง';
  // Rooms accept only the member's own room variant; the practice target_flag is never accepted.
  const assigned = assignVariant(access.user.id, missionId, access.room.id);
  if (!assigned) return res.status(409).json(insufficientVariants([missionId]));
  const check = checkVariantFlag(missionId, assigned, submittedFlag);
  // PM rule: any flag of another variant of this mission is cheating, even one the user
  // was assigned earlier (practice or another room) — they did not solve this room's file.
  const result = check.result;
  const submissionId = logFlagSubmission({ userId: access.user.id, missionId, variantId: Number(assigned.id), roomId: access.room.id, submittedFlag, submittedHash: check.submittedHash, result, matchedVariantId: check.matchedVariantId });
  if (result === 'other_variant') {
    const now = new Date().toISOString();
    db.prepare(`INSERT OR IGNORE INTO competition_disqualifications(room_id,user_id,mission_id,assigned_variant_id,submitted_variant_id,flag_submission_id,reason,created_at)
      VALUES(?,?,?,?,?,?,'other_variant_flag',?)`).run(access.room.id, access.user.id, missionId, assigned.id, check.matchedVariantId, submissionId, now);
    db.prepare("UPDATE competition_members SET status='finished',finished_at=COALESCE(finished_at,?) WHERE room_id=? AND user_id=?").run(now, access.room.id, access.user.id);
    logActivity(access.user.id, 'COMPETITION_DISQUALIFIED', 'competition_room', access.room.id, { missionId, assignedVariantId: Number(assigned.id), submittedVariantId: check.matchedVariantId });
    finishRoomIfAllDone(access.room.id, now);
    return res.status(403).json({ error: COMPETITION_DISQUALIFIED, disqualified: true });
  }
  if (result !== 'correct') return res.json({ success: false, message: incorrectMessage });
  const alreadySolved = db.prepare('SELECT 1 FROM competition_mission_solves WHERE room_id=? AND user_id=? AND mission_id=?').get(access.room.id, access.user.id, missionId);
  if (alreadySolved) return res.status(409).json({ error: 'This challenge has already been solved' });
  const penalty = Number((db.prepare(`SELECT COALESCE(SUM(hint.xp_penalty),0) AS value FROM competition_hint_usage usage
    JOIN hints hint ON hint.id=usage.hint_id WHERE usage.room_id=? AND usage.user_id=? AND hint.mission_id=?`).get(access.room.id, access.user.id, missionId) as any).value);
  const hintsUsed = Number((db.prepare('SELECT COUNT(*) AS count FROM competition_hint_usage WHERE room_id=? AND user_id=?').get(access.room.id, access.user.id) as any).count);
  const elapsedMs = Math.min(access.room.durationSeconds * 1000, Math.max(0, Date.now() - Date.parse(access.room.startedAt)));
  // Client-sent score/elapsed values are ignored; the room clock decides the time bonus.
  const awardedScore = missionScore(Number(mission.scoreValue), access.room.durationSeconds * 1000, elapsedMs, penalty);
  const solvedAt = new Date().toISOString();
  db.prepare('INSERT INTO competition_mission_solves(room_id,user_id,mission_id,solved_at,awarded_score) VALUES(?,?,?,?,?)')
    .run(access.room.id, access.user.id, missionId, solvedAt, awardedScore);
  const progress = db.prepare(`SELECT COUNT(*) AS solvedCount,COALESCE(SUM(awarded_score),0) AS score
    FROM competition_mission_solves WHERE room_id=? AND user_id=?`).get(access.room.id, access.user.id) as any;
  const totalChallenges = Number((db.prepare('SELECT COUNT(*) AS count FROM competition_room_missions WHERE room_id=?').get(access.room.id) as any).count);
  const completed = Number(progress.solvedCount) === totalChallenges;
  db.prepare(`UPDATE competition_members SET status=?,finished_at=?,last_solved_at=?,correct_count=?,hints_used=?,elapsed_ms=?,score=?
    WHERE room_id=? AND user_id=?`).run(completed ? 'finished' : 'active', completed ? solvedAt : null, solvedAt,
      Number(progress.solvedCount), hintsUsed, completed ? elapsedMs : null, Number(progress.score), access.room.id, access.user.id);
  finishRoomIfAllDone(access.room.id, solvedAt);
  const state = roomState(req, access.room.code) as any;
  res.json({ success: true, score: Number(progress.score), awardedScore, penalty, elapsedMs: completed ? elapsedMs : null, completed, state });
}

function requireRoomMissionForVariant(req: Request, res: import('express').Response) {
  const access = requireMember(req, String(req.params.code));
  if ('error' in access) { res.status(access.status).json({ error: access.error }); return null; }
  if (isDisqualified(access.room.id, access.user.id)) { res.status(403).json({ error: COMPETITION_DISQUALIFIED, disqualified: true }); return null; }
  const unavailable = requireRunning(access);
  if (unavailable) { res.status(409).json({ error: unavailable }); return null; }
  const missionId = Number(req.params.missionId);
  if (!db.prepare('SELECT 1 FROM competition_room_missions WHERE room_id=? AND mission_id=?').get(access.room.id, missionId)) {
    res.status(404).json({ error: 'Challenge not found in this room' }); return null;
  }
  return { access, missionId };
}

// Per (user, mission, room) variant; public fields only.
competitionsRouter.get('/rooms/:code/missions/:missionId/variant', (req, res) => {
  try {
    const context = requireRoomMissionForVariant(req, res);
    if (!context) return;
    res.json({ variant: toPublicVariant(assignVariant(context.access.user.id, context.missionId, context.access.room.id)) });
  } catch (err: any) {
    console.error('Competition variant failed', err);
    res.status(500).json({ error: 'Unable to load challenge variant' });
  }
});

competitionsRouter.get('/rooms/:code/missions/:missionId/lab', (req, res) => {
  try {
    const context = requireRoomMissionForVariant(req, res);
    if (!context) return;
    const userId = context.access.user.id;
    // Only the member's own room variant: Drive link, stored .pka, else the mission lab
    // unless other variants carry their own lab (then 404 instead of another variant's file).
    const variant = assignVariant(userId, context.missionId, context.access.room.id);
    const variantLab = resolveVariantLab(variant, context.missionId);
    if (variantLab.kind === 'variant_missing') return res.status(404).json(VARIANT_LAB_MISSING);
    if (variantLab.kind === 'drive') {
      redirectToDriveLab(res, variantLab.url);
    } else if (variantLab.kind === 'file' && variant?.pka_stored_filename) {
      if (!sendStoredFile(res, variant.pka_stored_filename, variant.pka_original_filename || 'lab.pka')) return res.status(410).json({ error: 'Stored lab file is missing' });
    } else {
      const lab = getStoredLabForMission(context.missionId);
      if (!lab) return res.status(404).json({ error: 'Uploaded lab file not found' });
      if (!sendStoredLab(res, lab)) return res.status(410).json({ error: 'Stored lab file is missing' });
    }
    logActivity(userId, 'PACKET_TRACER_DOWNLOADED', 'mission', context.missionId, { roomId: Number(context.access.room.id), variantId: variant ? Number(variant.id) : null, source: variantLab.kind === 'none' ? 'mission' : variantLab.kind });
    checkAndAwardAchievements(userId);
  } catch (err: any) {
    console.error('Competition lab download failed', err);
    if (!res.headersSent) res.status(500).json({ error: 'Lab download failed' });
  }
});

competitionsRouter.post('/rooms/:code/end', (req, res) => {
  const access = requireMember(req, req.params.code);
  if ('error' in access) return res.status(access.status).json({ error: access.error });
  if (access.room.hostUserId !== access.user.id) return res.status(403).json({ error: 'Only the host can end the competition' });
  // Legacy rooms stored the host as a member; a competing host must not decide when the room ends.
  if (access.member) return res.status(403).json({ error: 'A host who competes cannot end the competition' });
  updateRoomClock(access.room);
  // Ending again returns the frozen final state unchanged.
  if ([ROOM_STATUS.FINISHED, ROOM_STATUS.CANCELLED].includes(access.room.status)) return res.json(roomState(req, access.room.code));
  if (![ROOM_STATUS.COUNTDOWN, ROOM_STATUS.RUNNING].includes(access.room.status)) return res.status(409).json({ error: 'Competition is not running' });
  const now = new Date().toISOString();
  db.prepare("UPDATE competition_rooms SET status='finished',ended_at=?,ended_by=?,end_reason='host_ended' WHERE id=? AND status IN ('countdown','running')")
    .run(now, access.user.id, access.room.id);
  res.json(roomState(req, access.room.code));
});

competitionsRouter.get('/rooms/:code/questions', (req, res) => {
  const access = requireMember(req, req.params.code);
  if ('error' in access) return res.status(access.status).json({ error: access.error });
  const unavailable = requireRunning(access);
  if (unavailable) return res.status(409).json({ error: unavailable });
  const rows = db.prepare(`SELECT question.id,question.question,question.option_a,question.option_b,question.option_c,question.option_d,
    question.correct_answer AS correctAnswer,map.order_index AS orderIndex,answer.answer AS submittedAnswer,answer.is_correct AS isCorrect
    FROM competition_room_questions map JOIN questions question ON question.id=map.question_id
    LEFT JOIN competition_answers answer ON answer.room_id=map.room_id AND answer.question_id=question.id AND answer.user_id=?
    WHERE map.room_id=? ORDER BY map.order_index`).all(access.user.id, access.room.id) as any[];
  const questions = rows.map(({ correctAnswer, option_a, option_b, option_c, option_d, ...question }) => {
    const options: Record<string, string> = { A: option_a, B: option_b, C: option_c, D: option_d };
    const answer = options[String(correctAnswer).toUpperCase()] || '';
    const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(answer.trim());
    return { ...question, inputType: isIp ? 'ip' : 'text', answerMask: isIp ? '___.___.___.___' : String(answer).replace(/[A-Za-z0-9ก-๙]/g, '_') };
  });
  res.json({ questions });
});

competitionsRouter.post('/rooms/:code/answer', (req, res) => {
  const access = requireMember(req, req.params.code);
  if ('error' in access) return res.status(access.status).json({ error: access.error });
  const unavailable = requireRunning(access);
  if (unavailable) return res.status(409).json({ error: unavailable });
  const questionId = Number(req.body.questionId);
  const row = db.prepare(`SELECT question.correct_answer AS correctAnswer,question.option_a,question.option_b,question.option_c,question.option_d
    FROM competition_room_questions map JOIN questions question ON question.id=map.question_id
    WHERE map.room_id=? AND question.id=?`).get(access.room.id, questionId) as any;
  if (!row) return res.status(404).json({ error: 'Question not found' });
  const expected = row[`option_${String(row.correctAnswer).toLowerCase()}`];
  const answer = String(req.body.answer ?? '').trim();
  if (!answer) return res.status(400).json({ error: 'Answer is required' });
  const isCorrect = normalized(answer) === normalized(expected) ? 1 : 0;
  db.prepare(`INSERT INTO competition_answers(room_id,user_id,question_id,answer,is_correct,answered_at) VALUES(?,?,?,?,?,?)
    ON CONFLICT(room_id,user_id,question_id) DO UPDATE SET answer=excluded.answer,is_correct=excluded.is_correct,answered_at=excluded.answered_at`)
    .run(access.room.id, access.user.id, questionId, answer, isCorrect, new Date().toISOString());
  // Question answers never change the mission-based score.
  res.json({ isCorrect: Boolean(isCorrect) });
});

competitionsRouter.post('/rooms/:code/finish', (req, res) => {
  const access = requireMember(req, req.params.code);
  if ('error' in access) return res.status(access.status).json({ error: access.error });
  const unavailable = requireRunning(access);
  if (unavailable) return res.status(409).json({ error: unavailable });
  const correct = Number((db.prepare('SELECT COUNT(*) AS count FROM competition_answers WHERE room_id=? AND user_id=? AND is_correct=1').get(access.room.id, access.user.id) as any).count);
  const required = Number((db.prepare('SELECT COUNT(*) AS count FROM competition_room_questions WHERE room_id=?').get(access.room.id) as any).count);
  if (required === 0 || correct < required) return res.status(409).json({ error: 'Complete every competition question before finishing' });
  const elapsedMs = Math.min(access.room.durationSeconds * 1000, Math.max(0, Date.now() - Date.parse(access.room.startedAt)));
  const finishedAt = new Date().toISOString();
  // Finishing early keeps the score earned from solved missions.
  db.prepare("UPDATE competition_members SET status='finished',finished_at=COALESCE(finished_at,?),elapsed_ms=? WHERE room_id=? AND user_id=?")
    .run(finishedAt, elapsedMs, access.room.id, access.user.id);
  finishRoomIfAllDone(access.room.id, finishedAt);
  res.json(roomState(req, access.room.code));
});
