import { NextRequest, NextResponse } from "next/server";
import type { PaceRequest } from "@/types/route";

// The Python service uses snake_case (Python convention); our frontend
// types use camelCase (JS/TS convention). This route is the one place
// that translates between them, so neither side has to compromise its
// own naming style.
function toSnakeCase(req: PaceRequest) {
  return {
    mode: req.mode,
    weight_kg: req.weightKg,
    distance_km: req.distanceKm,
    elevation_gain_m: req.elevationGainM,
    target_duration_min: req.targetDurationMin,
    gender: req.gender,
    age: req.age,
    height_cm: req.heightCm,
    heart_rate_bpm: req.heartRateBpm,
    body_temp_c: req.bodyTempC,
    steps: req.steps,
    moderate_steps: req.moderateSteps,
    moderate_minutes: req.moderateMinutes,
  };
}

interface PythonPaceResponse {
  mode: string;
  recommended_pace_min_per_km: number;
  estimated_calories_burned: number;
  estimated_duration_min: number;
  reasoning: string;
  model_used: string;
}

function toCamelCase(res: PythonPaceResponse) {
  return {
    mode: res.mode,
    recommendedPaceMinPerKm: res.recommended_pace_min_per_km,
    estimatedCaloriesBurned: res.estimated_calories_burned,
    estimatedDurationMin: res.estimated_duration_min,
    reasoning: res.reasoning,
    modelUsed: res.model_used,
  };
}

// This route exists so the frontend only ever talks to your Next.js app,
// not directly to the Python service. That keeps the Python service's URL
// out of client-side code and gives you one place to add auth/caching later.
export async function POST(req: NextRequest) {
  const serviceUrl = process.env.PYTHON_SERVICE_URL;
  const body: PaceRequest = await req.json().catch(() => null);
  if (
    !body ||
    !["walk", "run", "cycle"].includes(body.mode) ||
    !Number.isFinite(body.weightKg) ||
    body.weightKg < 20 ||
    body.weightKg > 400 ||
    !Number.isFinite(body.distanceKm) ||
    body.distanceKm <= 0
  )
    return NextResponse.json(
      { error: "Check weight and distance." },
      { status: 400 },
    );
  function fallback() {
    const speed = { walk: 5, run: 9, cycle: 18 }[body.mode];
    const met = { walk: 3.5, run: 9, cycle: 6.8 }[body.mode];
    const hours = body.distanceKm / speed;
    return NextResponse.json({
      mode: body.mode,
      recommendedPaceMinPerKm: 60 / speed,
      estimatedDurationMin: hours * 60,
      estimatedCaloriesBurned: Math.round(met * body.weightKg * hours),
      reasoning:
        "Rough flat-ground estimate at " +
        speed +
        " km/h. ML service unavailable. Extra inputs excluded.",
      modelUsed: "formula_met_table",
    });
  }
  if (!serviceUrl) return fallback();
  try {
    const res = await fetch(`${serviceUrl}/pace`, {
      method: "POST",
      signal: AbortSignal.timeout(20000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(toSnakeCase(body)),
    });
    const data = await res.json();
    if (!res.ok) {
      return fallback();
    }
    return NextResponse.json(toCamelCase(data as PythonPaceResponse));
  } catch {
    return fallback();
  }
}
