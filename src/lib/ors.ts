import type {
  ActivityMode,
  Coordinates,
  RoutePlanResult,
  Waypoint,
} from "@/types/route";
import { kmBetween } from "@/lib/journal";

// OpenRouteService profile names differ from our app's mode names.
// "foot-walking" covers walk/run (the distinction for us is pace, not path).
const ORS_PROFILE: Record<ActivityMode, string> = {
  walk: "foot-walking",
  run: "foot-walking",
  cycle: "cycling-regular",
};

// api.openrouteservice.org was retired on 2026-11-24 (it now answers 410 Gone).
// The same API keys work on the unified HeiGIT host below. Both URLs can be
// overridden from .env.local if HeiGIT moves them again.
const ORS_BASE_URL = (
  process.env.ORS_BASE_URL || "https://api.heigit.org/openrouteservice/v2"
).replace(/\/+$/, "");
const GEOCODE_BASE_URL = (
  process.env.ORS_GEOCODE_URL || "https://api.heigit.org/pelias/v1"
).replace(/\/+$/, "");

// Running pace used for durations (ORS has no running profile). 150 m/min = 9 km/h.
const RUN_METERS_PER_MIN = 150;

// Rough cruising speeds, only used for the *first guess* at loop length when
// planning by time. The calibration loop below corrects for the real result.
const FIRST_GUESS_KMH: Record<ActivityMode, number> = {
  walk: 5,
  run: 9,
  cycle: 17,
};

// ORS round trips are approximate: asking for 2 km can return anything from
// ~1.9 km to ~4.6 km depending on the random seed. We generate several
// candidate loops, re-aim the requested length from what came back, and keep
// the closest. Worst case 3 + 2 + 2 = 7 ORS calls per plan.
const LOOP_TOLERANCE = Math.log(1.06); // accept a loop within ~±6% of the target
const LOOP_BATCHES = [3, 2, 2];
const MIN_LOOP_KM = 0.2;
const MIN_USEFUL_LOOP_KM = 0.15;
const MAX_LOOP_KM = 100;

/** An error with a message that is safe and helpful to show the user. */
export class RoutingError extends Error {
  constructor(
    readonly userMessage: string,
    readonly status: number,
    /** true when trying again with different inputs (e.g. another seed) may succeed */
    readonly retryable: boolean,
    detail?: string,
  ) {
    super(detail ?? userMessage);
    this.name = "RoutingError";
  }
}

interface OrsDirectionsResponse {
  features: Array<{
    geometry: GeoJSON.LineString;
    properties: {
      summary?: { distance?: number; duration?: number };
      ascent?: number;
    };
  }>;
}

type Service = "routing" | "geocode";

function apiKey(service: Service): string {
  const key = process.env.ORS_API_KEY?.trim();
  if (!key) {
    throw new RoutingError(
      service === "routing"
        ? "Automatic routing needs ORS_API_KEY in .env.local. Choose Draw to plot a route manually."
        : "Address search needs ORS_API_KEY in .env.local.",
      503,
      false,
      "ORS_API_KEY is not set. Get a free key at openrouteservice.org",
    );
  }
  return key;
}

/** Fetch from an ORS/HeiGIT endpoint and turn every failure into a RoutingError. */
async function orsFetch(
  service: Service,
  url: string,
  init: RequestInit = {},
): Promise<unknown> {
  const key = apiKey(service);
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(15000),
      headers: {
        Authorization: key,
        Accept: "application/json, application/geo+json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
      cache: "no-store",
    });
  } catch (err) {
    throw new RoutingError(
      `Couldn't reach the ${service === "routing" ? "routing" : "address"} service. Check your internet connection and try again.`,
      504,
      false,
      `ORS network error: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const text = await res.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }
  if (res.ok && json !== undefined) return json;
  throw service === "routing"
    ? toRoutingError(res.status, json, text)
    : toGeocodeError(res.status, json, text);
}

function toGeocodeError(
  status: number,
  json: unknown,
  text: string,
): RoutingError {
  // Pelias reports problems as { geocoding: { errors: [...] } }; the HeiGIT
  // gateway (auth, quota) uses { error: "..." }.
  const j = json as
    { error?: unknown; geocoding?: { errors?: unknown[] } } | undefined;
  const detail = `Geocode ${status}: ${
    j?.geocoding?.errors?.join("; ") ??
    (typeof j?.error === "string" ? j.error : text.slice(0, 200))
  }`;
  const [message, out, retry] =
    status === 401 || status === 403
      ? [
          "Address search was refused. Check ORS_API_KEY in .env.local.",
          502,
          false,
        ]
      : status === 429
        ? ["Address lookup limit reached. Try again in a minute.", 429, false]
        : status === 404 || status === 410
          ? [
              "The address service has moved. Set ORS_GEOCODE_URL in .env.local.",
              502,
              false,
            ]
          : status >= 500
            ? [
                "The address service is having trouble. Try again shortly.",
                502,
                true,
              ]
            : ["Address lookup failed for that text.", 422, false];
  return new RoutingError(
    message as string,
    out as number,
    retry as boolean,
    detail,
  );
}

function toRoutingError(
  status: number,
  json: unknown,
  text: string,
): RoutingError {
  const err = (json as { error?: unknown } | undefined)?.error;
  const code =
    typeof err === "object" && err
      ? (err as { code?: number }).code
      : undefined;
  const message =
    typeof err === "string"
      ? err
      : typeof err === "object" && err
        ? String((err as { message?: string }).message ?? "")
        : text.slice(0, 200);
  const detail = `ORS ${status}${code ? ` code ${code}` : ""}: ${message}`;

  if (code === 2010) {
    // "Could not find routable point ... coordinate 1" -> which point was bad
    const which = /(?:coordinate|point) (\d+)/.exec(message)?.[1];
    const what = which === "1" ? "destination" : "start";
    return new RoutingError(
      `No street or path found near that ${what}. Move it onto a road or trail and try again.`,
      422,
      false,
      detail,
    );
  }
  if (code === 2004)
    return new RoutingError(
      "That route is longer than the routing service allows. Try a shorter distance or time.",
      422,
      false,
      detail,
    );
  if (code === 2009)
    return new RoutingError(
      "No route found for this activity here. Try a different start or a shorter distance.",
      422,
      true,
      detail,
    );
  if (status === 401 || status === 403)
    return new RoutingError(
      "The routing service rejected your ORS_API_KEY. Check the key in .env.local, then restart npm run dev.",
      502,
      false,
      detail,
    );
  if (status === 429)
    return new RoutingError(
      "Routing limit reached for your ORS key. Wait a minute and try again.",
      429,
      false,
      detail,
    );
  if (status === 404 || status === 410)
    return new RoutingError(
      "The routing service address has changed. Set ORS_BASE_URL in .env.local (see README).",
      502,
      false,
      detail,
    );
  if (status >= 500)
    return new RoutingError(
      "The routing service is having trouble right now. Try again shortly.",
      502,
      true,
      detail,
    );
  if (status === 400)
    // Malformed request / bad parameter: another seed won't fix it.
    return new RoutingError(
      "The routing service couldn't plan with these inputs. Try a different start or distance.",
      422,
      false,
      detail,
    );
  return new RoutingError(
    "No route found. Try a different start or a shorter distance.",
    422,
    true,
    detail,
  );
}

async function requestDirections(
  mode: ActivityMode,
  body: object,
): Promise<RoutePlanResult> {
  const url = `${ORS_BASE_URL}/directions/${ORS_PROFILE[mode]}/geojson`;
  const data = (await orsFetch("routing", url, {
    method: "POST",
    body: JSON.stringify({ ...body, elevation: true }),
  })) as OrsDirectionsResponse;
  return parseOrsResponse(mode, data);
}

/**
 * Request a point-to-point route between two coordinates.
 */
export function getDirections(
  mode: ActivityMode,
  start: Coordinates,
  end: Coordinates,
): Promise<RoutePlanResult> {
  return requestDirections(mode, {
    coordinates: [
      [start.lng, start.lat],
      [end.lng, end.lat],
    ],
  });
}

export type LoopGoal =
  { kind: "distance"; km: number } | { kind: "duration"; min: number };

/**
 * Plan a loop that starts and ends at `start` and matches the goal distance or
 * duration as closely as possible. `variant` changes the random seeds, so
 * planning again with the same inputs gives a different loop.
 */
export async function getLoopRoute(
  mode: ActivityMode,
  start: Coordinates,
  goal: LoopGoal,
  variant = 0,
): Promise<RoutePlanResult> {
  const target = goal.kind === "distance" ? goal.km : goal.min;
  const measure = (r: RoutePlanResult) =>
    goal.kind === "distance" ? r.distanceKm : r.estimatedDurationMin;
  // Score by ratio, not difference: a 0.05 km stub for a 0.5 km goal (10x
  // short) must lose to a 1.2 km loop (2.4x long).
  const miss = (r: RoutePlanResult) => {
    const got = measure(r);
    return got > 0 ? Math.abs(Math.log(got / target)) : Infinity;
  };

  let lengthKm =
    goal.kind === "distance"
      ? goal.km
      : (goal.min / 60) * FIRST_GUESS_KMH[mode];
  let seed = ((Math.abs(Math.trunc(variant)) % 1000) * 101) % 100000;
  const tried: Array<{ route: RoutePlanResult; askedKm: number }> = [];
  let best: RoutePlanResult | undefined;
  let lastError: RoutingError | undefined;

  for (const batch of LOOP_BATCHES) {
    const askedKm = Math.min(MAX_LOOP_KM, Math.max(MIN_LOOP_KM, lengthKm));
    const results = await Promise.allSettled(
      Array.from({ length: batch }, () =>
        requestDirections(mode, {
          coordinates: [[start.lng, start.lat]],
          options: {
            round_trip: {
              length: Math.round(askedKm * 1000), // ORS wants meters
              points: 3, // shape points defining the loop
              seed: seed++,
            },
          },
        }),
      ),
    );

    let fatal: RoutingError | undefined;
    for (const r of results) {
      if (r.status === "fulfilled") {
        // ORS occasionally returns a degenerate "loop" of a few metres.
        if (
          !(r.value.distanceKm >= MIN_USEFUL_LOOP_KM) ||
          !Number.isFinite(measure(r.value))
        )
          continue;
        tried.push({ route: r.value, askedKm });
        if (!best || miss(r.value) < miss(best)) best = r.value;
        continue;
      }
      const e =
        r.reason instanceof RoutingError
          ? r.reason
          : new RoutingError(
              "No route found. Try a different start or a shorter distance.",
              502,
              true,
              String(r.reason),
            );
      if (e.retryable) lastError = e;
      else fatal ??= e;
    }

    // Bad key, unreachable service, start off the map, rate limit... another
    // seed won't help. Return the best loop so far if we have one (e.g. the
    // per-minute limit hit mid-search), otherwise report the problem.
    if (fatal) {
      if (best) break;
      throw fatal;
    }
    if (best && miss(best) <= LOOP_TOLERANCE) break;
    if (!tried.length) continue; // every candidate failed; try fresh seeds

    // How much distance/time ORS actually produces per requested km here,
    // then aim the next batch so that ratio lands on the target.
    const ratios = tried
      .map((t) => measure(t.route) / t.askedKm)
      .sort((a, b) => a - b);
    const median = ratios[ratios.length >> 1];
    if (median > 0) lengthKm = target / median;
  }

  if (!best) {
    throw (
      lastError ??
      new RoutingError(
        "No route found. Try a different start or a shorter distance.",
        422,
        true,
      )
    );
  }
  return best;
}

function parseOrsResponse(
  mode: ActivityMode,
  data: OrsDirectionsResponse,
): RoutePlanResult {
  const feature = data?.features?.[0];
  if (!feature) {
    throw new RoutingError(
      "No route found. Try a different start or a shorter distance.",
      422,
      true,
      "OpenRouteService returned no route for these inputs.",
    );
  }

  const waypoints: Waypoint[] = feature.geometry.coordinates.map(
    (coord, i) => ({
      lng: coord[0],
      lat: coord[1],
      sequence: i,
    }),
  );

  // ORS omits zero-valued fields, e.g. a 0 m route has `summary: {}`.
  const summary = feature.properties.summary ?? {};
  const distance = Number.isFinite(summary.distance) ? summary.distance! : 0;
  const duration = Number.isFinite(summary.duration) ? summary.duration! : 0;
  return {
    mode,
    distanceKm: distance / 1000,
    estimatedDurationMin:
      mode === "run" ? distance / RUN_METERS_PER_MIN : duration / 60,
    elevationGainM: feature.properties.ascent ?? 0,
    waypoints,
    geometry: feature.geometry,
  };
}

// ---------------------------------------------------------------------------
// Geocoding (addresses <-> coordinates), via HeiGIT's Pelias service.
// ---------------------------------------------------------------------------

export interface Place {
  /** Main line, e.g. "10800 97 Avenue NW" or "Rogers Place" */
  name: string;
  /** Context line, e.g. "Downtown, Edmonton, AB" */
  area: string;
  lat: number;
  lng: number;
}

interface PeliasFeature {
  geometry: { coordinates: [number, number] };
  properties: {
    name?: string;
    label?: string;
    layer?: string;
    housenumber?: string;
    street?: string;
    neighbourhood?: string;
    locality?: string;
    region_a?: string;
    region?: string;
    country?: string;
    distance?: number; // km, reverse only
  };
}

function toPlace(f: PeliasFeature): Place {
  const p = f.properties;
  const name =
    p.layer === "address" && p.housenumber && p.street
      ? `${p.housenumber} ${p.street}`
      : p.name || p.street || p.label || "Unnamed place";
  const area = [p.neighbourhood, p.locality, p.region_a || p.region]
    .filter((x, i, all) => x && x !== name && all.indexOf(x) === i)
    .join(", ");
  return {
    name,
    area: area || p.country || "",
    lat: f.geometry.coordinates[1],
    lng: f.geometry.coordinates[0],
  };
}

/** The nearest street address (or street / landmark) to a point. */
export async function reverseGeocode(p: Coordinates): Promise<Place | null> {
  const qs = new URLSearchParams({
    "point.lat": String(p.lat),
    "point.lon": String(p.lng),
    size: "10",
  });
  const data = (await orsFetch(
    "geocode",
    `${GEOCODE_BASE_URL}/reverse?${qs}`,
  )) as {
    features?: PeliasFeature[];
  };
  const features = data.features ?? [];
  const near = (f: PeliasFeature, km: number) =>
    (f.properties.distance ?? Infinity) <= km;
  // Prefer a real house address close by, then a landmark you're standing at,
  // then the street name, then whatever is nearest.
  const pick =
    features.find((f) => f.properties.layer === "address" && near(f, 0.08)) ??
    features.find((f) => f.properties.layer === "venue" && near(f, 0.03)) ??
    features.find((f) => f.properties.layer === "street" && near(f, 0.2)) ??
    features[0];
  if (!pick) return null;
  // Keep the user's exact point: the label describes it, it shouldn't move it.
  return { ...toPlace(pick), lat: p.lat, lng: p.lng };
}

/** Address / place suggestions for what the user is typing, biased to `near`. */
export async function searchPlaces(
  text: string,
  near: Coordinates,
): Promise<Place[]> {
  const qs = new URLSearchParams({
    text,
    "focus.point.lat": String(near.lat),
    "focus.point.lon": String(near.lng),
    size: "15",
  });
  const data = (await orsFetch(
    "geocode",
    `${GEOCODE_BASE_URL}/autocomplete?${qs}`,
  )) as {
    features?: PeliasFeature[];
  };
  const places = (data.features ?? []).map(toPlace);
  // focus.point only *biases* Pelias, so "rogers pl" also returns places in
  // other provinces. Show only nearby matches when there are any; otherwise
  // fall back to everything so searching another city still works.
  const nearby = places.filter((p) => kmBetween(near, p) <= NEARBY_SEARCH_KM);
  return (nearby.length ? nearby : places).slice(0, 6);
}

const NEARBY_SEARCH_KM = 150;
