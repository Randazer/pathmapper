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
  if (!serviceUrl) {
    return NextResponse.json(
      { error: "PYTHON_SERVICE_URL is not configured" },
      { status: 500 }
    );
  }

  let body: PaceRequest;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
    const res = await fetch(`${serviceUrl}/pace`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(toSnakeCase(body)),
    });
    const data = await res.json();
    if (!res.ok) {
      return NextResponse.json(data, { status: res.status });
    }
    return NextResponse.json(toCamelCase(data as PythonPaceResponse));
  } catch {
    return NextResponse.json(
      { error: "Could not reach the pace prediction service" },
      { status: 502 }
    );
  }
}
