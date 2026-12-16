import { Router } from 'express';
import { db } from './db.ts';
import { getAuthenticatedUser } from './auth.ts';
import { roomState } from './competitions.ts';
import { allowRateLimited } from './rate-limit.ts';

export const playerProfileRouter = Router();
export function initializePlayerProfiles() {
  db.exec(`CREATE TABLE IF NOT EXISTS user_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL, bio TEXT NOT NULL DEFAULT '', avatar_data TEXT,
    updated_at TEXT NOT NULL
  )`);
}
export function profile(user: { id: number; username: string }): { displayName: string; bio: string; avatar: string | null } {
  return db.prepare('SELECT display_name AS displayName,bio,avatar_data AS avatar FROM user_profiles WHERE user_id=?').get(user.id) as { displayName: string; bio: string; avatar: string | null } | undefined
    || { displayName: user.username, bio: '', avatar: null };
}
// Control and format characters (incl. bidi overrides/isolates, zero-width) could spoof how text renders to others.
const unsafeNameText = /[\p{Cc}\p{Cf}]/gu;
// Bio keeps line breaks: \r\n becomes \n, other control/format characters are removed, at most 2 newlines in a row.
const unsafeBioText = /[\p{Cf}]|[^\P{Cc}\n]/gu;
const cleanBio = (value: string) => value.replace(/\r\n?/g, '\n').replace(unsafeBioText, '').replace(/\n{3,}/g, '\n\n');
const PROFILE_UPDATES_PER_MINUTE = 10;
playerProfileRouter.get('/profile', (req, res) => {
  try {
  const user = getAuthenticatedUser(req);
  const rooms = db.prepare(`SELECT room.code FROM competition_members member JOIN competition_rooms room ON room.id=member.room_id
    WHERE member.user_id=? AND member.status<>'left' AND room.host_user_id<>member.user_id AND room.status='finished'
    ORDER BY room.ended_at DESC,room.id DESC`).all(user.id) as Array<{ code: string }>;
  const history = rooms.flatMap(({ code }) => {
    const state = roomState(req, code);
    // Narrow on 'members': roomState's inferred error branch also carries an optional error key.
    if (!('members' in state)) return [];
    const me = state.members.find((member: any) => member.isCurrentUser);
    if (!me) return [];
    return [{ code, name: state.room.roomName, endedAt: state.room.endedAt,
      rank: me.rank, score: me.score, solved: me.solvedCount, missions: state.missions.length,
      elapsedMs: me.elapsedMs, hintsUsed: me.hintsUsed, participants: state.members.length }];
  });
  const completed = db.prepare(`SELECT COUNT(*) AS count FROM (
    SELECT mission_id FROM user_progress WHERE user_id=? AND status='completed'
    UNION SELECT solve.mission_id FROM competition_mission_solves solve
    JOIN competition_rooms room ON room.id=solve.room_id
    JOIN competition_members member ON member.room_id=solve.room_id AND member.user_id=solve.user_id
    WHERE solve.user_id=? AND room.status='finished' AND room.host_user_id<>solve.user_id AND member.status<>'left'
  ) completed`).get(user.id, user.id) as { count: number };
  res.json({ profile: profile(user), stats: { completedMissions: Number(completed.count),
    competitions: history.length, bestRank: history.length ? Math.min(...history.map(item => item.rank)) : null }, history });
  } catch (err) {
    console.error('Player profile load failed', err);
    res.status(500).json({ error: 'Unable to load the profile' });
  }
});
playerProfileRouter.put('/profile', (req, res) => {
  try {
  const user = getAuthenticatedUser(req);
  if (!allowRateLimited(`profile:${user.id}`, PROFILE_UPDATES_PER_MINUTE, 60 * 1000)) return res.status(429).json({ error: 'Too many profile updates. Please try again later.' });
  const { avatar } = req.body;
  const displayName = typeof req.body.displayName === 'string' ? req.body.displayName.replace(unsafeNameText, '') : req.body.displayName;
  const bio = typeof req.body.bio === 'string' ? cleanBio(req.body.bio) : req.body.bio;
  if (typeof displayName !== 'string' || !displayName.trim() || displayName.trim().length > 40 || typeof bio !== 'string' || bio.length > 200) {
    return res.status(400).json({ error: 'Name must be 1–40 characters and bio at most 200 characters' });
  }
  if (avatar !== null) {
    if (typeof avatar !== 'string' || avatar.length > 70000 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(avatar)) return res.status(400).json({ error: 'Invalid profile image' });
    const bytes = Buffer.from(avatar.split(',')[1], 'base64');
    const valid = avatar.startsWith('data:image/jpeg;') ? bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
      : avatar.startsWith('data:image/png;') ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP';
    if (!valid) return res.status(400).json({ error: 'Invalid profile image' });
  }
  db.prepare(`INSERT INTO user_profiles(user_id,display_name,bio,avatar_data,updated_at) VALUES(?,?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET display_name=excluded.display_name,bio=excluded.bio,avatar_data=excluded.avatar_data,updated_at=excluded.updated_at`)
    .run(user.id, displayName.trim(), bio.trim(), avatar, new Date().toISOString());
  const saved = profile(user);
  res.json({ profile: saved, user: { ...user, displayName: saved.displayName, avatar: saved.avatar } });
  } catch (err) {
    console.error('Player profile update failed', err);
    res.status(500).json({ error: 'Unable to save the profile' });
  }
});
