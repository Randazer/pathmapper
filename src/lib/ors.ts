import type {
  ActivityMode,
  Coordinates,
  RoutePlanResult,
  Waypoint,
} from "@/types/route";

// OpenRouteService profile names differ from our app's mode names.
// "foot-walking" covers walk/run (the distinction for us is pace, not path).
const ORS_PROFILE: Record<ActivityMode, string> = {
  walk: "foot-walking",
  run: "foot-walking",
  cycle: "cycling-regular",
};

const ORS_BASE_URL = "https://api.openrouteservice.org/v2";

interface OrsDirectionsResponse {
  features: Array<{
    geometry: GeoJSON.LineString;
    properties: {
      summary: { distance: number; duration: number };
      ascent?: number;
    };
  }>;
}

/**
 * Request a point-to-point route between two coordinates.
 */
export async function getDirections(
  mode: ActivityMode,
  start: Coordinates,
  end: Coordinates
): Promise<RoutePlanResult> {
  const apiKey = process.env.ORS_API_KEY;
  if (!apiKey) {
    throw new Error("ORS_API_KEY is not set. Get a free key at openrouteservice.org");
  }

  const profile = ORS_PROFILE[mode];
  const url = `${ORS_BASE_URL}/directions/${profile}/geojson`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      coordinates: [
        [start.lng, start.lat],
        [end.lng, end.lat],
      ],
      elevation: true,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenRouteService request failed: ${res.status} ${errText}`);
  }

  const data: OrsDirectionsResponse = await res.json();
  return parseOrsResponse(mode, data);
}

/**
 * Request a round-trip (loop) route starting and ending at the same point,
 * targeting a specific distance. ORS calls this the "round_trip" option.
 */
export async function getRoundTripRoute(
  mode: ActivityMode,
  start: Coordinates,
  targetDistanceKm: number
): Promise<RoutePlanResult> {
  const apiKey = process.env.ORS_API_KEY;
  if (!apiKey) {
    throw new Error("ORS_API_KEY is not set. Get a free key at openrouteservice.org");
  }

  const profile = ORS_PROFILE[mode];
  const url = `${ORS_BASE_URL}/directions/${profile}/geojson`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      coordinates: [[start.lng, start.lat]],
      options: {
        round_trip: {
          length: targetDistanceKm * 1000, // ORS wants meters
          points: 3, // how many "shape points" define the loop; 3-5 is reasonable
        },
      },
      elevation: true,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenRouteService request failed: ${res.status} ${errText}`);
  }

  const data: OrsDirectionsResponse = await res.json();
  return parseOrsResponse(mode, data);
}

function parseOrsResponse(
  mode: ActivityMode,
  data: OrsDirectionsResponse
): RoutePlanResult {
  const feature = data.features[0];
  if (!feature) {
    throw new Error("OpenRouteService returned no route for these inputs.");
  }

  const waypoints: Waypoint[] = feature.geometry.coordinates.map(
    (coord, i) => ({
      lng: coord[0],
      lat: coord[1],
      sequence: i,
    })
  );

  return {
    mode,
    distanceKm: feature.properties.summary.distance / 1000,
    estimatedDurationMin: feature.properties.summary.duration / 60,
    elevationGainM: feature.properties.ascent ?? 0,
    waypoints,
    geometry: feature.geometry,
  };
}
