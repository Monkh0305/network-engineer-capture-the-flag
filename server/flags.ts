import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

// Pure helpers for mission/variant flags. Only digests are stored
// (variants.flag_hash, flags.submitted_flag_hash); raw flags never reach the DB.
//
// Normalization matches the legacy /complete check: trim + case-insensitive.
// Hashing: HMAC-SHA256 keyed with FLAG_HASH_PEPPER when set, otherwise plain
// SHA-256. Output is lowercase hex (64 chars). Changing the pepper invalidates
// every stored flag hash, so admins must re-enter all variant flags.

const FLAG_FORMAT = /^FLAG\{[^{}\s]{1,120}\}$/i;
const HASH_FORMAT = /^[0-9a-f]{64}$/;

export function normalizeFlag(raw: unknown): string {
  return typeof raw === 'string' ? raw.normalize('NFC').trim().toLowerCase() : '';
}

export function isValidFlagFormat(raw: unknown): boolean {
  return FLAG_FORMAT.test(normalizeFlag(raw));
}

// Production must use a server-side pepper; plain SHA-256 of a short flag is guessable.
// Read at call time so tests can toggle the environment.
export class FlagConfigError extends Error {
  constructor() {
    super('FLAG_HASH_PEPPER is required in production to create or verify flags');
    this.name = 'FlagConfigError';
  }
}

export function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === 'production' || Boolean(process.env.NETLIFY) || Boolean(process.env.LAMBDA_TASK_ROOT);
}

export function assertFlagHashingConfigured(pepper: string | undefined = process.env.FLAG_HASH_PEPPER): void {
  if (!pepper && isProductionRuntime()) throw new FlagConfigError();
}

export function hashFlag(raw: unknown, pepper: string | undefined = process.env.FLAG_HASH_PEPPER): string {
  assertFlagHashingConfigured(pepper);
  const normalized = normalizeFlag(raw);
  return pepper
    ? createHmac('sha256', pepper).update(normalized).digest('hex')
    : createHash('sha256').update(normalized).digest('hex');
}

export function verifyFlagHash(raw: unknown, storedHash: string, pepper?: string): boolean {
  assertFlagHashingConfigured(pepper ?? process.env.FLAG_HASH_PEPPER);
  if (!HASH_FORMAT.test(storedHash) || !normalizeFlag(raw)) return false;
  const supplied = Buffer.from(hashFlag(raw, pepper ?? process.env.FLAG_HASH_PEPPER), 'hex');
  return timingSafeEqual(supplied, Buffer.from(storedHash, 'hex'));
}

export type FlagSubmissionResult = 'correct' | 'incorrect' | 'other_variant';

// Classify a submission given the submitted digest, the user's assigned
// variant, and the variant (if any) that owns that digest.
export function classifyFlagSubmission(assignedVariantId: number, matchedVariantId: number | null | undefined): FlagSubmissionResult {
  if (!matchedVariantId) return 'incorrect';
  return Number(matchedVariantId) === Number(assignedVariantId) ? 'correct' : 'other_variant';
}
