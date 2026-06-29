// Core shared types for the app. Keeping these in one place means the
// frontend, API routes, and database layer all agree on what a "Route"
// or "Activity" looks like.

export type ActivityMode = "walk" | "run" | "cycle";

export type PlanningMethod = "distance" | "time" | "location";

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface Waypoint extends Coordinates {
  /** Order along the route, starting at 0 */
  sequence: number;
}

export interface RoutePlanRequest {
  mode: ActivityMode;
  method: PlanningMethod;
  start: Coordinates;
  /** Required when method === "distance" */
  targetDistanceKm?: number;
  /** Required when method === "time" */
  targetDurationMin?: number;
  /** Required when method === "location" */
  destination?: Coordinates;
  /** Loop back to start, vs point-to-point */
  roundTrip?: boolean;
}

export interface RoutePlanResult {
  mode: ActivityMode;
  distanceKm: number;
  estimatedDurationMin: number;
  elevationGainM: number;
  waypoints: Waypoint[];
  /** GeoJSON LineString geometry, ready to hand to a map component */
  geometry: GeoJSON.LineString;
}

export interface PaceRequest {
  mode: ActivityMode;
  weightKg: number;
  distanceKm: number;
  elevationGainM?: number;
  targetDurationMin?: number;
  // Optional biometrics — when all four are provided, the backend uses
  // the trained ML model instead of the formula-based estimate.
  gender?: "male" | "female";
  age?: number;
  heightCm?: number;
  heartRateBpm?: number;
  bodyTempC?: number;
  // Optional, walk-specific — when provided with mode "walk", the
  // backend uses a model trained on personal pedometer history instead.
  steps?: number;
  moderateSteps?: number;
  moderateMinutes?: number;
}

export interface PaceRecommendation {
  mode: ActivityMode;
  recommendedPaceMinPerKm: number;
  estimatedCaloriesBurned: number;
  estimatedDurationMin: number;
  reasoning: string;
  /** "trained_xgboost" if biometrics were supplied, "formula_met_table" otherwise */
  modelUsed: string;
}

export interface Activity {
  id: string;
  userId: string;
  mode: ActivityMode;
  startedAt: string;
  completedAt: string | null;
  distanceKm: number;
  durationMin: number;
  caloriesBurned: number | null;
  route: RoutePlanResult;
}
