// Small in-memory sliding-window limiter, shared by flag submissions (`flag:`)
// and password reset requests (`reset:`). On Netlify each function instance keeps its own
// map, so this slows down brute force but is not a global guarantee.
// Each bucket keeps its own window so a sweep never drops a bucket that is still inside it.
// Every key namespace (the prefix before the first ':', e.g. `reset`, `flag`, `profile`) has its
// own map, cap and sweep, so flooding one namespace can never evict another namespace's buckets.
type Bucket = { times: number[]; windowMs: number };
const namespaces = new Map<string, { buckets: Map<string, Bucket>; lastSweepAt: number }>();
const SWEEP_THRESHOLD = 10000;
const SWEEP_INTERVAL_MS = 60 * 1000;
// Hard cap on tracked keys per namespace: beyond it the least recently used buckets are evicted first.
const MAX_BUCKETS = 50000;

function namespaceFor(key: string) {
  const name = key.includes(':') ? key.slice(0, key.indexOf(':')) : key;
  let namespace = namespaces.get(name);
  if (!namespace) {
    namespace = { buckets: new Map(), lastSweepAt: 0 };
    namespaces.set(name, namespace);
  }
  return namespace;
}

export function allowRateLimited(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const namespace = namespaceFor(key);
  const buckets = namespace.buckets;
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
  if (buckets.size > SWEEP_THRESHOLD && now - namespace.lastSweepAt >= SWEEP_INTERVAL_MS) {
    namespace.lastSweepAt = now;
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
  namespaces.clear();
}
