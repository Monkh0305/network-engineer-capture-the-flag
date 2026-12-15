import { db } from './db.ts';
import { hashFlag, isValidFlagFormat, verifyFlagHash, type FlagSubmissionResult } from './flags.ts';

// Mission variants: assignment, public projection and flag verification.
// flag_hash never leaves this module except for verification.

export interface VariantRow {
  id: number;
  mission_id: number;
  name: string;
  description: string;
  scenario_text: string;
  flag_hash: string;
  topology_json: string;
  checklists_json: string;
  is_active: number;
  pka_original_filename: string | null;
  pka_stored_filename: string | null;
  pka_mime_type: string | null;
  pka_file_size: number | null;
  pka_uploaded_at: string | null;
}

export interface MissionVariantPublic {
  id: number;
  name: string;
  description: string;
  scenarioText: string;
  topology: unknown;
  checklists: unknown[];
  hasLabFile: boolean;
}

export function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string' || !value.trim()) return fallback;
  try { return JSON.parse(value) as T; } catch { return fallback; }
}

export function toPublicVariant(row: VariantRow | null | undefined): MissionVariantPublic | null {
  if (!row) return null;
  const checklists = parseJson<unknown>(row.checklists_json, []);
  return {
    id: Number(row.id),
    name: row.name,
    description: row.description || '',
    scenarioText: row.scenario_text || '',
    topology: parseJson<unknown>(row.topology_json, null),
    checklists: Array.isArray(checklists) ? checklists : [],
    hasLabFile: Boolean(row.pka_stored_filename),
  };
}

export function missionHasActiveVariants(missionId: number): boolean {
  return Boolean(db.prepare('SELECT id FROM variants WHERE mission_id=? AND is_active=1 LIMIT 1').get(missionId));
}

export function getAssignedVariant(userId: number, missionId: number, roomId: number | null = null): VariantRow | undefined {
  const scope = roomId === null ? 'a.room_id IS NULL' : 'a.room_id=?';
  const params = roomId === null ? [userId, missionId] : [userId, missionId, roomId];
  return db.prepare(`SELECT v.* FROM variant_assignments a JOIN variants v ON v.id=a.variant_id
    WHERE a.user_id=? AND a.mission_id=? AND ${scope}`).get(...params) as unknown as VariantRow | undefined;
}

// Returns the user's variant for this mission (practice: roomId null), assigning a
// random active one on first use. INSERT OR IGNORE + read back keeps concurrent
// requests on the same variant (unique partial indexes on variant_assignments).
// A new assignment avoids variants the user already holds for this mission (practice
// or other rooms) while another active variant exists, so a flag the user legitimately
// learned elsewhere is never the answer here.
export function assignVariant(userId: number, missionId: number, roomId: number | null = null): VariantRow | null {
  const existing = getAssignedVariant(userId, missionId, roomId);
  if (existing) return existing;
  const pick = (db.prepare(`SELECT id FROM variants WHERE mission_id=? AND is_active=1
    AND id NOT IN (SELECT variant_id FROM variant_assignments WHERE user_id=? AND mission_id=?) ORDER BY RANDOM() LIMIT 1`).get(missionId, userId, missionId)
    ?? db.prepare('SELECT id FROM variants WHERE mission_id=? AND is_active=1 ORDER BY RANDOM() LIMIT 1').get(missionId)) as { id: number } | undefined;
  if (!pick) return null;
  db.prepare('INSERT OR IGNORE INTO variant_assignments(user_id,mission_id,variant_id,room_id,assigned_at) VALUES(?,?,?,?,?)')
    .run(userId, missionId, pick.id, roomId, new Date().toISOString());
  return getAssignedVariant(userId, missionId, roomId) ?? null;
}

export function countActiveVariants(missionId: number): number {
  return Number((db.prepare('SELECT COUNT(*) AS count FROM variants WHERE mission_id=? AND is_active=1').get(missionId) as { count: number }).count);
}

// True when the user was ever assigned this variant (practice or any room).
export function userHeldVariant(userId: number, variantId: number): boolean {
  return Boolean(db.prepare('SELECT 1 AS held FROM variant_assignments WHERE user_id=? AND variant_id=? LIMIT 1').get(userId, variantId));
}

export interface FlagCheck {
  result: FlagSubmissionResult;
  matchedVariantId: number | null;
  submittedHash: string;
}

export function checkVariantFlag(missionId: number, assigned: VariantRow, submittedFlag: unknown): FlagCheck {
  const submittedHash = hashFlag(submittedFlag);
  if (verifyFlagHash(submittedFlag, assigned.flag_hash)) return { result: 'correct', matchedVariantId: Number(assigned.id), submittedHash };
  const other = db.prepare('SELECT id FROM variants WHERE flag_hash=? AND mission_id=? AND id<>?')
    .get(submittedHash, missionId, assigned.id) as { id: number } | undefined;
  if (other) return { result: 'other_variant', matchedVariantId: Number(other.id), submittedHash };
  return { result: 'incorrect', matchedVariantId: null, submittedHash };
}

// Submissions that are not FLAG{...} are not logged (still rate limited by the caller).
export function logFlagSubmission(entry: {
  userId: number; missionId: number; variantId: number | null; roomId: number | null;
  submittedFlag: unknown; submittedHash?: string; result: FlagSubmissionResult; matchedVariantId: number | null;
}): number | null {
  if (!isValidFlagFormat(entry.submittedFlag)) return null;
  const submittedHash = entry.submittedHash ?? hashFlag(entry.submittedFlag);
  const result = db.prepare(`INSERT INTO flags(user_id,mission_id,variant_id,room_id,submitted_flag_hash,is_correct,result,matched_variant_id,submitted_at)
    VALUES(?,?,?,?,?,?,?,?,?)`).run(entry.userId, entry.missionId, entry.variantId, entry.roomId, submittedHash,
    entry.result === 'correct' ? 1 : 0, entry.result, entry.matchedVariantId, new Date().toISOString());
  return Number(result.lastInsertRowid);
}
