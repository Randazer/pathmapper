import { NextRequest, NextResponse } from "next/server";
import { getDirections, getRoundTripRoute } from "@/lib/ors";
import type { RoutePlanRequest } from "@/types/route";

// Average speeds used to convert a target *time* into a target *distance*,
// since the routing engine itself plans by distance, not duration.
// These are rough defaults — once the ML pace model exists, swap these
// out for a personalized estimate.
const DEFAULT_SPEED_KMH: Record<RoutePlanRequest["mode"], number> = {
  walk: 5,
  run: 9,
  cycle: 18,
};

export async function POST(req: NextRequest) {
  let body: RoutePlanRequest;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { mode, method, start } = body;

  if (!mode || !method || !start) {
    return NextResponse.json(
      { error: "mode, method, and start are required" },
      { status: 400 }
    );
  }

  try {
    if (method === "location") {
      if (!body.destination) {
        return NextResponse.json(
          { error: "destination is required when method is 'location'" },
          { status: 400 }
        );
      }
      const result = await getDirections(mode, start, body.destination);
      return NextResponse.json(result);
    }

    if (method === "distance") {
      if (!body.targetDistanceKm) {
        return NextResponse.json(
          { error: "targetDistanceKm is required when method is 'distance'" },
          { status: 400 }
        );
      }
      const result = await getRoundTripRoute(mode, start, body.targetDistanceKm);
      return NextResponse.json(result);
    }

    if (method === "time") {
      if (!body.targetDurationMin) {
        return NextResponse.json(
          { error: "targetDurationMin is required when method is 'time'" },
          { status: 400 }
        );
      }
      // Convert target time -> target distance using a rough speed estimate.
      const speedKmh = DEFAULT_SPEED_KMH[mode];
      const targetDistanceKm = (body.targetDurationMin / 60) * speedKmh;
      const result = await getRoundTripRoute(mode, start, targetDistanceKm);
      return NextResponse.json(result);
    }

    return NextResponse.json({ error: "Unknown planning method" }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
