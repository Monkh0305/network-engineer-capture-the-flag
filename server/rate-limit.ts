// Small in-memory sliding-window limiter, shared by flag submissions (`flag:`)
// and password reset requests (`reset:`). On Netlify each function instance keeps its own
// map, so this slows down brute force but is not a global guarantee.
// Each bucket keeps its own window so a sweep never drops a bucket that is still inside it.
const buckets = new Map<string, { times: number[]; windowMs: number }>();
const SWEEP_THRESHOLD = 10000;
const SWEEP_INTERVAL_MS = 60 * 1000;
// Hard cap on tracked keys: beyond it the least recently used buckets are evicted first.
const MAX_BUCKETS = 50000;
let lastSweepAt = 0;

export function allowRateLimited(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (buckets.get(key)?.times || []).filter((time) => now - time < windowMs);
  // Re-insert so Map order is least-recently-used first.
  buckets.delete(key);
  if (recent.length >= maxRequests) {
    buckets.set(key, { times: recent, windowMs });
    return false;
  }
  recent.push(now);
  buckets.set(key, { times: recent, windowMs });
  if (buckets.size > MAX_BUCKETS) {
    for (const oldestKey of buckets.keys()) {
      if (buckets.size <= MAX_BUCKETS) break;
      buckets.delete(oldestKey);
    }
  }
  // O(n) sweep, run at most once per interval instead of on every call.
  if (buckets.size > SWEEP_THRESHOLD && now - lastSweepAt >= SWEEP_INTERVAL_MS) {
    lastSweepAt = now;
    for (const [entryKey, bucket] of buckets) {
      if (bucket.times.every((time) => now - time >= bucket.windowMs)) buckets.delete(entryKey);
    }
  }
  return true;
}

export const FLAG_SUBMISSION_MAX_PER_MINUTE = 10;

export function allowFlagSubmission(scope: string, userId: number): boolean {
  return allowRateLimited(`flag:${scope}:${userId}`, FLAG_SUBMISSION_MAX_PER_MINUTE, 60 * 1000);
}

// Test helper: clears all buckets.
export function resetRateLimits(): void {
  buckets.clear();
  lastSweepAt = 0;
}
