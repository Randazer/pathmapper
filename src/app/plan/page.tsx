"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import RoutePlannerForm from "@/components/RoutePlannerForm";
import WaterReminderToggle from "@/components/WaterReminderToggle";
import PaceRecommendationPanel from "@/components/PaceRecommendationPanel";
import type { RoutePlanRequest, RoutePlanResult } from "@/types/route";

// Loaded dynamically with ssr:false because Leaflet needs the browser's
// `window` object, which doesn't exist during Next.js's server-side render.
const RouteMap = dynamic(() => import("@/components/RouteMap"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center h-full text-gray-400">
      Loading map…
    </div>
  ),
});

export default function PlanPage() {
  const [route, setRoute] = useState<RoutePlanResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handlePlan(req: RoutePlanRequest) {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/routes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(req),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to plan route");
      }
      setRoute(data as RoutePlanResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="grid grid-cols-1 md:grid-cols-[360px_1fr] h-screen">
      <aside className="border-r border-gray-200 overflow-y-auto">
        <h1 className="text-lg font-semibold px-4 pt-4">Plan a route</h1>
        <RoutePlannerForm onSubmit={handlePlan} isLoading={isLoading} />
        <div className="pb-2">
          <WaterReminderToggle />
        </div>

        {error && (
          <p className="px-4 text-sm text-red-600">{error}</p>
        )}

        {route && (
          <>
            <div className="px-4 pb-4 text-sm space-y-1">
              <p>
                <strong>Distance:</strong> {route.distanceKm.toFixed(2)} km
              </p>
              <p>
                <strong>Est. duration:</strong>{" "}
                {Math.round(route.estimatedDurationMin)} min
              </p>
              <p>
                <strong>Elevation gain:</strong> {Math.round(route.elevationGainM)} m
              </p>
            </div>
            <PaceRecommendationPanel
              mode={route.mode}
              distanceKm={route.distanceKm}
              elevationGainM={route.elevationGainM}
            />
          </>
        )}
      </aside>

      <div className="h-full">
        <RouteMap route={route} />
      </div>
    </main>
  );
}
