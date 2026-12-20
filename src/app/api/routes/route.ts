import { mode as validMode, point } from "@/lib/journal";
import { NextRequest, NextResponse } from "next/server";
import { getDirections, getLoopRoute, RoutingError } from "@/lib/ors";
import type { RoutePlanRequest } from "@/types/route";
import { clientKey, rateLimited } from "@/lib/rate-limit";

// Each loop plan can make up to 7 ORS calls, so cap plans per client to keep
// one visitor from exhausting the shared key (~40 ORS calls/min on free tier).
const PLANS_PER_MINUTE = 10;

export async function POST(req: NextRequest) {
  let body: RoutePlanRequest & { variant?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (
    !body ||
    !validMode.safeParse(body.mode).success ||
    !point.safeParse(body.start).success ||
    !["distance", "time", "location"].includes(body.method) ||
    (body.method === "location" &&
      !point.safeParse(body.destination).success) ||
    (body.method === "distance" &&
      !(
        Number.isFinite(body.targetDistanceKm) &&
        body.targetDistanceKm! >= 0.5 &&
        body.targetDistanceKm! <= 100
      )) ||
    (body.method === "time" &&
      !(
        Number.isFinite(body.targetDurationMin) &&
        body.targetDurationMin! >= 6 &&
        body.targetDurationMin! <= 330
      )) ||
    (body.variant !== undefined &&
      !(
        Number.isSafeInteger(body.variant) &&
        body.variant >= 0 &&
        body.variant <= 1_000_000
      ))
  )
    return NextResponse.json(
      { error: "Check your route inputs." },
      { status: 400 },
    );
  const { mode, method, start } = body;

  const wait = rateLimited(clientKey(req, "routes"), PLANS_PER_MINUTE);
  if (wait)
    return NextResponse.json(
      { error: `You're planning very quickly. Try again in ${wait} s.` },
      { status: 429, headers: { "Retry-After": String(wait) } },
    );

  try {
    if (method === "location") {
      const result = await getDirections(mode, start, body.destination!);
      return NextResponse.json(result);
    }

    // Loops: the planner tries several candidate loops and returns the one
    // closest to the requested distance (or duration, for "time").
    const result = await getLoopRoute(
      mode,
      start,
      method === "distance"
        ? { kind: "distance", km: body.targetDistanceKm! }
        : { kind: "duration", min: body.targetDurationMin! },
      body.variant ?? 0,
    );
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof RoutingError) {
      console.error("[api/routes]", err.message);
      return NextResponse.json(
        { error: err.userMessage },
        { status: err.status },
      );
    }
    console.error("[api/routes] unexpected error", err);
    return NextResponse.json(
      { error: "No route found. Try a different start or a shorter distance." },
      { status: 502 },
    );
  }
}
