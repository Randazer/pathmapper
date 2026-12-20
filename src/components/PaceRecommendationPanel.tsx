"use client";

import { useState } from "react";
import type {
  ActivityMode,
  PaceRecommendation,
  PaceRequest,
} from "@/types/route";

interface PaceRecommendationPanelProps {
  initialWeight: number;
  mode: ActivityMode;
  distanceKm: number;
  elevationGainM: number;
}

export default function PaceRecommendationPanel({
  initialWeight,
  mode,
  distanceKm,
  elevationGainM,
}: PaceRecommendationPanelProps) {
  const [showBiometrics, setShowBiometrics] = useState(false);
  const [showPedometer, setShowPedometer] = useState(false);
  const [weightKg, setWeightKg] = useState(initialWeight);
  const [age, setAge] = useState(28);
  const [heightCm, setHeightCm] = useState(175);
  const [gender, setGender] = useState<"male" | "female">("male");
  const [heartRateBpm, setHeartRateBpm] = useState(140);
  const [steps, setSteps] = useState(8000);
  const [moderateSteps, setModerateSteps] = useState(3000);
  const [moderateMinutes, setModerateMinutes] = useState(25);

  const [result, setResult] = useState<PaceRecommendation | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function getRecommendation(extra: "none" | "biometrics" | "pedometer") {
    setIsLoading(true);
    setError(null);
    try {
      const req: PaceRequest = {
        mode,
        weightKg,
        distanceKm,
        elevationGainM,
        ...(extra === "biometrics" && {
          gender,
          age,
          heightCm,
          heartRateBpm,
        }),
        ...(extra === "pedometer" && {
          steps,
          moderateSteps,
          moderateMinutes,
        }),
      };
      const res = await fetch("/api/pace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(req),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.error ?? "Failed to get recommendation");
      setResult(data as PaceRecommendation);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="px-4 pb-4 border-t border-gray-200 pt-3 text-sm">
      <h2 className="font-medium mb-2">Pace &amp; calorie estimate</h2>

      <label className="block mb-2">
        Your weight (kg)
        <input
          type="number"
          value={weightKg}
          onChange={(e) => setWeightKg(Number(e.target.value))}
          className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-1.5"
        />
      </label>

      <button
        onClick={() => getRecommendation("none")}
        disabled={isLoading}
        className="text-sm rounded-md border border-gray-300 px-3 py-1.5 hover:bg-gray-50 disabled:opacity-50 mr-2"
      >
        Quick estimate
      </button>

      <button
        onClick={() => setShowBiometrics((s) => !s)}
        className="text-sm text-blue-600 hover:underline mr-3"
      >
        {showBiometrics ? "Hide" : "Personalize with my stats"}
      </button>

      {mode === "walk" && (
        <button
          onClick={() => setShowPedometer((s) => !s)}
          className="text-sm text-emerald-600 hover:underline"
        >
          {showPedometer ? "Hide" : "Use my pedometer history"}
        </button>
      )}

      {showBiometrics && (
        <div className="mt-3 space-y-2 border-t border-gray-100 pt-3">
          <p className="text-xs text-gray-500">
            Adding these lets us use a trained ML model (instead of a generic
            table) for a more accurate calorie estimate.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <label>
              Age
              <input
                type="number"
                value={age}
                onChange={(e) => setAge(Number(e.target.value))}
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-1.5"
              />
            </label>
            <label>
              Height (cm)
              <input
                type="number"
                value={heightCm}
                onChange={(e) => setHeightCm(Number(e.target.value))}
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-1.5"
              />
            </label>
          </div>
          <label className="block">
            Gender
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value as "male" | "female")}
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-1.5"
            >
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </label>
          <label className="block">
            Avg. heart rate during activity (bpm)
            <input
              type="number"
              value={heartRateBpm}
              onChange={(e) => setHeartRateBpm(Number(e.target.value))}
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-1.5"
            />
            <span className="text-xs text-gray-400">
              Don&apos;t know it? A rough rule of thumb: easy pace ≈ 120-140,
              moderate ≈ 140-160, hard ≈ 160+.
            </span>
          </label>
          <button
            onClick={() => getRecommendation("biometrics")}
            disabled={isLoading}
            className="w-full rounded-md bg-blue-600 text-white py-1.5 disabled:opacity-50"
          >
            {isLoading ? "Calculating…" : "Get personalized estimate"}
          </button>
        </div>
      )}

      {showPedometer && (
        <div className="mt-3 space-y-2 border-t border-gray-100 pt-3">
          <p className="text-xs text-gray-500">
            Enter today&apos;s pedometer numbers and we&apos;ll use a model
            trained on your own walking history instead of a generic table.
          </p>
          <label className="block">
            Total steps today
            <input
              type="number"
              value={steps}
              onChange={(e) => setSteps(Number(e.target.value))}
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-1.5"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label>
              Moderate-intensity steps
              <input
                type="number"
                value={moderateSteps}
                onChange={(e) => setModerateSteps(Number(e.target.value))}
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-1.5"
              />
            </label>
            <label>
              Moderate-intensity minutes
              <input
                type="number"
                value={moderateMinutes}
                onChange={(e) => setModerateMinutes(Number(e.target.value))}
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-1.5"
              />
            </label>
          </div>
          <button
            onClick={() => getRecommendation("pedometer")}
            disabled={isLoading}
            className="w-full rounded-md bg-emerald-600 text-white py-1.5 disabled:opacity-50"
          >
            {isLoading ? "Calculating…" : "Get personalized estimate"}
          </button>
        </div>
      )}

      {error && <p className="text-red-600 mt-2 text-xs">{error}</p>}

      {result && (
        <div className="mt-3 rounded-md bg-gray-50 p-3 space-y-1">
          <p>
            <strong>Recommended pace:</strong>{" "}
            {result.recommendedPaceMinPerKm.toFixed(1)} min/km
          </p>
          <p>
            <strong>Estimated calories:</strong>{" "}
            {Math.round(result.estimatedCaloriesBurned)} kcal
          </p>
          <p className="text-xs text-gray-500">{result.reasoning}</p>
          <p className="text-xs text-gray-400">
            Model:{" "}
            {result.modelUsed === "trained_xgboost"
              ? "Trained ML model (general)"
              : result.modelUsed === "trained_walking_personal"
                ? "Single-person walking model"
                : "Formula-based estimate"}
          </p>
        </div>
      )}
    </div>
  );
}
