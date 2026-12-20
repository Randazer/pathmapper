import type { NextRequest } from "next/server";

// Small in-memory sliding-window limiter, so one client can't drain the
// shared ORS quota (a single loop plan can use up to 7 ORS calls).
// It is per server instance: on serverless hosts with many instances, also
// apply your host's rate limiting to public API routes (see README).

const hits = new Map<string, number[]>();

export function clientKey(req: NextRequest, bucket: string): string {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "local";
  return `${bucket}:${ip}`;
}

/** Returns seconds to wait if `key` exceeded `limit` calls per `windowMs`, else 0. */
export function rateLimited(
  key: string,
  limit: number,
  windowMs = 60_000,
): number {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000));
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) {
    // Drop idle clients so the map can't grow without bound.
    for (const [k, v] of hits)
      if (!v.length || now - v[v.length - 1] >= windowMs) hits.delete(k);
  }
  return 0;
}
