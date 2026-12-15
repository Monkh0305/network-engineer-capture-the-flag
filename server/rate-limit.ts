// Small in-memory sliding-window limiter (same approach as the password reset
// limiter in server/api.ts). On Netlify each function instance keeps its own
// map, so this slows down brute force but is not a global guarantee.
const buckets = new Map<string, number[]>();

export function allowRateLimited(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (buckets.get(key) || []).filter((time) => now - time < windowMs);
  if (recent.length >= maxRequests) {
    buckets.set(key, recent);
    return false;
  }
  recent.push(now);
  buckets.set(key, recent);
  if (buckets.size > 10000) {
    for (const [entryKey, times] of buckets) {
      if (times.every((time) => now - time >= windowMs)) buckets.delete(entryKey);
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
}
