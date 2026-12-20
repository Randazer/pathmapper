import { NextRequest, NextResponse } from "next/server";
import { point } from "@/lib/journal";
import { reverseGeocode, RoutingError, searchPlaces } from "@/lib/ors";
import { clientKey, rateLimited } from "@/lib/rate-limit";

// GET /api/geocode?lat=..&lng=..          -> { place }   nearest address to a point
// GET /api/geocode?q=text&lat=..&lng=..   -> { places }  address suggestions near a point
// Runs on the server so ORS_API_KEY never reaches the browser.

const LOOKUPS_PER_MINUTE = 60;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX = 1000;
const cache = new Map<string, { at: number; body: object }>();

function cached(key: string): object | undefined {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    cache.delete(key);
    return undefined;
  }
  return hit.body;
}
function remember(key: string, body: object) {
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!); // oldest
  cache.set(key, { at: Date.now(), body });
}

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const num = (k: string) => {
    const v = params.get(k);
    return v === null || v.trim() === "" ? NaN : Number(v); // Number(null) is 0
  };
  const near = point.safeParse({ lat: num("lat"), lng: num("lng") });
  if (!near.success)
    return NextResponse.json(
      { error: "lat and lng are required" },
      { status: 400 },
    );

  const q = params.get("q")?.trim();
  if (q !== undefined && (q.length < 2 || q.length > 200))
    return NextResponse.json(
      { error: "Search text must be 2-200 characters" },
      { status: 400 },
    );

  // Searches only use the point as a bias, so ~1 km precision shares cache hits.
  const key = q
    ? `s:${q.toLowerCase()}:${near.data.lat.toFixed(2)},${near.data.lng.toFixed(2)}`
    : `r:${near.data.lat.toFixed(5)},${near.data.lng.toFixed(5)}`;
  const hit = cached(key);
  if (hit) return NextResponse.json(hit);

  const wait = rateLimited(clientKey(req, "geocode"), LOOKUPS_PER_MINUTE);
  if (wait)
    return NextResponse.json(
      { error: "Too many address lookups. Try again in a moment." },
      { status: 429, headers: { "Retry-After": String(wait) } },
    );

  try {
    const body = q
      ? { places: await searchPlaces(q, near.data) }
      : { place: await reverseGeocode(near.data) };
    remember(key, body);
    return NextResponse.json(body);
  } catch (err) {
    const status = err instanceof RoutingError ? err.status : 502;
    const message =
      err instanceof RoutingError
        ? err.userMessage
        : "Address lookup unavailable";
    console.error("[api/geocode]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: message }, { status });
  }
}
