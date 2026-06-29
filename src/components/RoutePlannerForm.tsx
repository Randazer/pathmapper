"use client";

import { useState } from "react";
import type {
  ActivityMode,
  Coordinates,
  PlanningMethod,
  RoutePlanRequest,
} from "@/types/route";

interface RoutePlannerFormProps {
  onSubmit: (req: RoutePlanRequest) => void;
  isLoading: boolean;
}

export default function RoutePlannerForm({
  onSubmit,
  isLoading,
}: RoutePlannerFormProps) {
  const [mode, setMode] = useState<ActivityMode>("run");
  const [method, setMethod] = useState<PlanningMethod>("distance");
  const [distanceKm, setDistanceKm] = useState(5);
  const [durationMin, setDurationMin] = useState(30);
  const [start, setStart] = useState<Coordinates>({ lat: 51.0447, lng: -114.0719 });
  const [destination, setDestination] = useState<Coordinates>({
    lat: 51.05,
    lng: -114.08,
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const req: RoutePlanRequest = {
      mode,
      method,
      start,
      roundTrip: method !== "location",
      ...(method === "distance" && { targetDistanceKm: distanceKm }),
      ...(method === "time" && { targetDurationMin: durationMin }),
      ...(method === "location" && { destination }),
    };

    onSubmit(req);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-4">
      {/* Activity mode toggle */}
      <div>
        <label className="block text-sm font-medium mb-1">Activity</label>
        <div className="flex gap-2">
          {(["walk", "run", "cycle"] as ActivityMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-3 py-1.5 rounded-md text-sm capitalize border ${
                mode === m
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white text-gray-700 border-gray-300"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Planning method toggle */}
      <div>
        <label className="block text-sm font-medium mb-1">Plan by</label>
        <div className="flex gap-2">
          {(["distance", "time", "location"] as PlanningMethod[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMethod(m)}
              className={`px-3 py-1.5 rounded-md text-sm capitalize border ${
                method === m
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : "bg-white text-gray-700 border-gray-300"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Conditional inputs based on planning method */}
      {method === "distance" && (
        <label className="text-sm">
          Target distance (km)
          <input
            type="number"
            min={0.5}
            step={0.5}
            value={distanceKm}
            onChange={(e) => setDistanceKm(Number(e.target.value))}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-1.5"
          />
        </label>
      )}

      {method === "time" && (
        <label className="text-sm">
          Target duration (minutes)
          <input
            type="number"
            min={5}
            step={5}
            value={durationMin}
            onChange={(e) => setDurationMin(Number(e.target.value))}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-1.5"
          />
        </label>
      )}

      {method === "location" && (
        <div className="grid grid-cols-2 gap-2 text-sm">
          <label>
            Destination lat
            <input
              type="number"
              step="0.0001"
              value={destination.lat}
              onChange={(e) =>
                setDestination((d) => ({ ...d, lat: Number(e.target.value) }))
              }
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-1.5"
            />
          </label>
          <label>
            Destination lng
            <input
              type="number"
              step="0.0001"
              value={destination.lng}
              onChange={(e) =>
                setDestination((d) => ({ ...d, lng: Number(e.target.value) }))
              }
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-1.5"
            />
          </label>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 text-sm">
        <label>
          Start lat
          <input
            type="number"
            step="0.0001"
            value={start.lat}
            onChange={(e) => setStart((s) => ({ ...s, lat: Number(e.target.value) }))}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-1.5"
          />
        </label>
        <label>
          Start lng
          <input
            type="number"
            step="0.0001"
            value={start.lng}
            onChange={(e) => setStart((s) => ({ ...s, lng: Number(e.target.value) }))}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-1.5"
          />
        </label>
      </div>

      <button
        type="submit"
        disabled={isLoading}
        className="mt-2 rounded-md bg-blue-600 text-white py-2 font-medium disabled:opacity-50"
      >
        {isLoading ? "Planning..." : "Plan route"}
      </button>
    </form>
  );
}
