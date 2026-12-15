import { ApiError } from "./errors";

const hits = new Map<string, { count: number; resetAt: number }>();

/** Best-effort, per server instance. Use a shared store if abuse becomes a problem. */
export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  }
  const entry = hits.get(key);
  if (!entry || entry.resetAt <= now) {
    hits.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  if (++entry.count > limit) {
    throw new ApiError(429, "Too many requests. Please try again later.");
  }
}
