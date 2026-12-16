import { db } from './db.ts';

// Daily activity streak (docs/api-contract.md section 2). Calendar days are counted in
// Asia/Bangkok, which is a fixed UTC+7 offset (no daylight saving time).
const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface StreakUser {
  id: number;
  streak: number | null;
  last_active_date?: string | null;
  last_activity?: string | null;
}

// Returns the Asia/Bangkok calendar date as YYYY-MM-DD, or null for an invalid time.
export function activityDate(time: Date | string): string | null {
  const ms = typeof time === 'string' ? Date.parse(time) : time.getTime();
  if (!Number.isFinite(ms)) return null;
  return new Date(ms + BANGKOK_OFFSET_MS).toISOString().slice(0, 10);
}

// Same day: unchanged. Next day: +1. Gap of 2+ days, no previous day, or streak 0: 1.
export function nextStreak(streak: number | null, lastDate: string | null, today: string): number {
  const current = Number(streak) || 0;
  if (!lastDate || current <= 0) return 1;
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${lastDate}T00:00:00Z`)) / DAY_MS);
  if (!Number.isFinite(days)) return 1;
  if (days <= 0) return current;
  return days === 1 ? current + 1 : 1;
}

// Records learner activity for `now`; writes at most once per Bangkok day. Must run
// before last_activity is overwritten so legacy users (no last_active_date) keep their streak.
export function recordDailyActivity(user: StreakUser, now: Date = new Date()): number {
  const today = activityDate(now) as string;
  const current = Number(user.streak) || 0;
  if (user.last_active_date === today && current > 0) return current;
  const lastDate = user.last_active_date || (current > 0 && user.last_activity ? activityDate(user.last_activity) : null);
  const streak = nextStreak(current, lastDate, today);
  db.prepare('UPDATE users SET streak = ?, last_active_date = ? WHERE id = ?').run(streak, today, user.id);
  user.streak = streak;
  user.last_active_date = today;
  return streak;
}
