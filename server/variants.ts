import type { Response } from 'express';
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
  pka_drive_url?: string | null;
}

export interface MissionVariantPublic {
  id: number;
  name: string;
  description: string;
  scenarioText: string;
  topology: unknown;
  checklists: unknown[];
  hasLabFile: boolean;
  // True when other variants of the mission have their own lab but this one does not (lab routes answer 404).
  labUnavailable: boolean;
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
    // The Drive link itself stays server-side; the lab routes redirect to it.
    hasLabFile: Boolean(row.pka_stored_filename || variantDriveUrl(row)),
    labUnavailable: resolveVariantLab(row, Number(row.mission_id)).kind === 'variant_missing',
  };
}

// Google Drive link of a variant's .pka (migration 018). Strict: https, exact Google host,
// no credentials/port/whitespace, <= 500 chars. Returns the normalized URL or null.
export const MAX_DRIVE_URL_LENGTH = 500;
const driveHosts = new Set(['drive.google.com', 'docs.google.com']);
export function parseDriveUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw || raw.length > MAX_DRIVE_URL_LENGTH || /[\s\p{Cc}]/u.test(raw)) return null;
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  if (url.protocol !== 'https:' || !driveHosts.has(url.hostname) || url.username || url.password || url.port) return null;
  const normalized = url.toString();
  return normalized.length > MAX_DRIVE_URL_LENGTH ? null : normalized;
}

export function variantDriveUrl(row: Pick<VariantRow, 'pka_drive_url'> | null | undefined): string | null {
  return row ? parseDriveUrl(row.pka_drive_url) : null;
}

// True when any variant of the mission carries its own lab (file or Drive link). Then a
// variant without one must not fall back to the mission lab, which may belong to another variant.
export function missionHasVariantLabs(missionId: number): boolean {
  return Boolean(db.prepare(`SELECT id FROM variants WHERE mission_id=? AND is_active=1 AND ((pka_stored_filename IS NOT NULL AND pka_stored_filename<>'')
    OR (pka_drive_url IS NOT NULL AND pka_drive_url<>'')) LIMIT 1`).get(missionId));
}

// Which lab the holder of this variant gets: Drive link, stored .pka, nothing of its own while
// other variants have one ('variant_missing' -> 404), or 'none' (keep the mission lab behavior).
export type VariantLab = { kind: 'drive'; url: string } | { kind: 'file' } | { kind: 'variant_missing' } | { kind: 'none' };
export function resolveVariantLab(variant: VariantRow | null | undefined, missionId: number): VariantLab {
  const url = variantDriveUrl(variant);
  if (url) return { kind: 'drive', url };
  if (variant?.pka_stored_filename) return { kind: 'file' };
  return variant && missionHasVariantLabs(missionId) ? { kind: 'variant_missing' } : { kind: 'none' };
}

export const VARIANT_LAB_MISSING = { error: 'The lab for your challenge variant is not available yet', code: 'VARIANT_LAB_MISSING' } as const;

export function redirectToDriveLab(res: Response, url: string): void {
  res.setHeader('Cache-Control', 'no-store');
  res.redirect(302, url);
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
