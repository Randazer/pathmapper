"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { signIn, signOut } from "next-auth/react";
import {
  Mountain,
  Route,
  Bookmark,
  Activity,
  UserRound,
  Footprints,
  Bike,
  PersonStanding,
  LocateFixed,
  Undo2,
  Trash2,
  ArrowRight,
} from "lucide-react";
import Pace from "@/components/PaceRecommendationPanel";
import Water from "@/components/WaterReminderToggle";
import Recorder from "@/components/Recorder";
import PlaceField from "@/components/PlaceField";
import {
  empty,
  journal,
  kmBetween,
  type Journal,
  type Saved,
} from "@/lib/journal";
import type {
  Coordinates as Point,
  ActivityMode,
  RoutePlanResult,
} from "@/types/route";
const MapView = dynamic(() => import("@/components/RouteMap"), { ssr: false });
const home = { lat: 53.534, lng: -113.507 };
const tabs = ["Plan", "Saved", "History", "Profile"];
const sports = { walk: Footprints, run: PersonStanding, cycle: Bike };
const methods = ["Distance", "Time", "Destination", "Draw"];
const key = "pathmapper.journal.v1";
export default function Planner() {
  const [recording, active] = useState(false),
    [subject, identify] = useState("");
  const [tab, go] = useState(0),
    [mode, sport] = useState<ActivityMode>("run"),
    [method, choose] = useState(0);
  const [start, setStart] = useState(home),
    [end, setEnd] = useState<Point>(),
    [target, aim] = useState(0);
  const [draw, plot] = useState<Point[]>([]),
    [focus, zoom] = useState<Point[]>([]),
    [track, setTrack] = useState<Point[]>([]);
  const [route, show] = useState<Saved>(),
    [title, name] = useState(""),
    [busy, wait] = useState(false),
    [msg, say] = useState("");
  // Bumped on every plan so "Plan route" again gives a different loop.
  const attempt = useRef(0);
  // An address field is still turning typed text into a place.
  const [startPending, setStartPending] = useState(false),
    [endPending, setEndPending] = useState(false);
  // Read synchronously at submit time (state may not have re-rendered yet).
  const pending = useRef({ start: false, end: false });
  // "Plan route" pressed while an address was resolving: run it once resolved.
  const queued = useRef<FormData | null>(null);
  const [replan, setReplan] = useState(0);
  const [data, set] = useState<Journal>(empty),
    [revision, rev] = useState(-1),
    [enabled, auth] = useState(false),
    [ready, init] = useState(false);
  useEffect(() => {
    fetch("/api/journal", { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw Error(d.error);
        if (d.guest) {
          auth(d.enabled);
          set(
            journal.parse(
              JSON.parse(localStorage.getItem(key) || "null") ?? empty,
            ),
          );
        } else {
          set(journal.parse(d.content));
          rev(d.revision);
          identify(d.subject);
        }
        init(true);
      })
      .catch(() => say("History unavailable. Reload before saving."));
    if ("serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  async function save(next: Journal) {
    wait(true);
    try {
      const safe = journal.safeParse(next);
      if (!safe.success)
        throw Error(
          "Check your values. Storage holds 100 routes and 1,000 activities.",
        );
      if (revision < 0) localStorage.setItem(key, JSON.stringify(safe.data));
      else {
        const r = await fetch("/api/journal", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subject, revision, content: safe.data }),
        });
        const d = await r.json();
        if (!r.ok) throw Error(d.error);
        rev(d.revision);
      }
      set(safe.data);
      say("Saved");
      return true;
    } catch (e) {
      say(e instanceof Error ? e.message : "Save failed");
      return false;
    } finally {
      wait(false);
    }
  }
  function reset() {
    queued.current = null;
    show(undefined);
    say("");
    name("");
    aim(0);
    plot([]);
    setEnd(undefined);
  }
  function pick(p: Point) {
    if (busy || tab !== 0 || route) return;
    if (method === 3) plot([...draw, p]);
    else if (method === 2 && target) setEnd(p);
    else {
      setStart(p);
      aim(1);
    }
  }
  function locate() {
    if (!navigator.geolocation)
      return say("Location unavailable. Select a point on the map.");
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        const p = { lat: c.latitude, lng: c.longitude };
        setStart(p);
        zoom([p]);
        aim(1);
        say("");
      },
      () => say("Location unavailable. Select your start on the map."),
      { timeout: 10000 },
    );
  }
  const length = draw.reduce(
    (s, p, i) => (i ? s + kmBetween(draw[i - 1], p) : 0),
    0,
  );
  async function plan(form: FormData) {
    wait(true);
    say("");
    try {
      const value = Number(form.get("goal"));
      let points = draw,
        km = length,
        minutes = (km * 60) / { walk: 5, run: 9, cycle: 18 }[mode],
        climb = 0;
      if (method !== 3) {
        const r = await fetch("/api/routes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode,
            start,
            method: ["distance", "time", "location"][method],
            targetDistanceKm: value,
            targetDurationMin: value,
            destination: end,
            variant: attempt.current++,
          }),
        });
        const d: RoutePlanResult & { error?: string } = await r.json();
        if (!r.ok) throw Error(d.error);
        points = d.waypoints;
        km = d.distanceKm;
        minutes = d.estimatedDurationMin;
        climb = d.elevationGainM;
      }
      const label =
        mode[0].toUpperCase() + mode.slice(1) + " · " + km.toFixed(2) + " km";
      show({
        id: crypto.randomUUID(),
        name: label,
        mode,
        km,
        minutes,
        climb,
        points,
        date: new Date().toISOString(),
        manual: method === 3,
      });
      name(label);
      zoom(points);
    } catch (e) {
      say(e instanceof Error ? e.message : "Routing unavailable");
    } finally {
      wait(false);
    }
  }
  function pendingChanged(
    which: "start" | "end",
    isPending: boolean,
    ok?: boolean,
  ) {
    pending.current[which] = isPending;
    (which === "start" ? setStartPending : setEndPending)(isPending);
    if (isPending) return;
    if (ok === false)
      queued.current = null; // nothing matched: don't plan
    else if (queued.current && !pending.current.start && !pending.current.end)
      setReplan((n) => n + 1); // plan after the new point has rendered
  }
  useEffect(() => {
    const form = queued.current;
    if (!replan || !form) return;
    queued.current = null;
    const t = setTimeout(() => plan(form), 0);
    return () => clearTimeout(t);
    // `plan` is recreated each render; this effect runs after the new
    // start/end have rendered, so the latest `plan` sees them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replan]);
  const locked = busy || !ready;
  const points =
    route?.points ??
    (method === 3 ? draw : method === 2 && end ? [start, end] : [start]);
  const hint = route
    ? route.name
    : method === 3
      ? "Tap the map to add points"
      : method === 2 && target
        ? "Tap to set destination"
        : "Tap to move start";
  async function log(km: number, minutes: number, date: string, gps = true) {
    return save({
      ...data,
      logs: [
        {
          id: crypto.randomUUID(),
          name: title.trim() || mode,
          mode,
          km,
          minutes,
          date,
          gps,
        },
        ...data.logs,
      ],
    });
  }
  return (
    <main className="planner">
      <header>
        <Link href="/">
          <Mountain size={27} />
          PathMapper
        </Link>
        <nav>
          {[Route, Bookmark, Activity, UserRound].map((Icon, i) => (
            <button
              disabled={recording && i !== 0}
              key={i}
              aria-pressed={tab === i}
              onClick={() => {
                go(i);
                say("");
              }}
            >
              <Icon size={17} />
              {tabs[i]}
            </button>
          ))}
        </nav>
      </header>
      <div className="workspace">
        <div className="canvas">
          <MapView
            {...{ points, track, focus, pick: route ? () => {} : pick }}
          />
          <button
            className="hint"
            title="Fit map"
            onClick={() => zoom([...points, ...track])}
          >
            <LocateFixed size={17} />
            {tab === 0 ? hint : "Fit map"}
          </button>
        </div>
        <aside>
          <small>
            {revision < 0 ? "On this device" : "Synced account"} / {tabs[tab]}
          </small>
          <h1>
            {
              [
                route ? "Your route" : "Plan a route",
                "Saved routes",
                "Activity history",
                "Your profile",
              ][tab]
            }
          </h1>
          {msg && (
            <button className="notice" role="status" onClick={() => say("")}>
              {msg} ×
            </button>
          )}
          <div hidden={tab !== 0}>
            {!route ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = new FormData(e.currentTarget);
                  if (pending.current.start || pending.current.end)
                    queued.current = form; // wait for the typed address
                  else plan(form);
                }}
              >
                <fieldset disabled={busy}>
                  <legend>Activity</legend>
                  <div className="row sports">
                    {(Object.keys(sports) as ActivityMode[]).map((m) => {
                      const Icon = sports[m];
                      return (
                        <button
                          type="button"
                          key={m}
                          aria-pressed={mode === m}
                          onClick={() => sport(m)}
                        >
                          <Icon />
                          {m}
                        </button>
                      );
                    })}
                  </div>
                  <legend>Plan by</legend>
                  <div className="row methods">
                    {methods.map((m, i) => (
                      <button
                        type="button"
                        key={m}
                        aria-pressed={method === i}
                        onClick={() => {
                          reset();
                          choose(i);
                        }}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  {method < 2 && (
                    <label>
                      Target {method ? "time (min)" : "distance (km)"}
                      <input
                        key={method}
                        required
                        type="number"
                        name="goal"
                        defaultValue={method ? 30 : 5}
                        min={method ? 6 : 0.5}
                        max={method ? 330 : 100}
                        step={method ? 1 : 0.1}
                      />
                    </label>
                  )}
                  {method !== 3 ? (
                    <>
                      <legend>Start point</legend>
                      <div className="row">
                        <PlaceField
                          value={start}
                          near={start}
                          active={method === 2 && !target}
                          placeholder="Search an address or place"
                          onActivate={() => {
                            aim(0);
                            zoom([start]);
                          }}
                          onPick={(p) => {
                            setStart(p);
                            zoom([p]);
                            aim(1);
                          }}
                          onPendingChange={(v, ok) =>
                            pendingChanged("start", v, ok)
                          }
                        />
                        <button type="button" onClick={locate}>
                          <LocateFixed size={16} /> Locate me
                        </button>
                      </div>
                      {method === 2 && (
                        <>
                          <legend>Destination</legend>
                          <div className="row">
                            <PlaceField
                              value={end}
                              near={end ?? start}
                              active={!!target}
                              placeholder="Search an address, or tap the map"
                              onActivate={() => aim(1)}
                              onPick={(p) => {
                                setEnd(p);
                                zoom([start, p]);
                              }}
                              onPendingChange={(v, ok) =>
                                pendingChanged("end", v, ok)
                              }
                            />
                          </div>
                        </>
                      )}
                      <p>
                        {method === 2
                          ? "Type an address, or select a field and tap the map."
                          : "Returns to your start. The actual distance and time may vary."}
                      </p>
                    </>
                  ) : (
                    <>
                      <p>
                        Connect points with straight lines. No road snapping or
                        elevation data.
                      </p>
                      <div className="row">
                        <b>{length.toFixed(2)} km</b>
                        <button
                          type="button"
                          onClick={() => plot(draw.slice(0, -1))}
                        >
                          <Undo2 size={16} /> Undo
                        </button>
                        <button
                          type="button"
                          disabled={draw.length < 2}
                          onClick={() => plot([...draw, draw[0]])}
                        >
                          Close loop
                        </button>
                      </div>
                    </>
                  )}
                  <button
                    className="primary"
                    disabled={
                      (method === 2 && !end) || (method === 3 && !length)
                    }
                  >
                    {(method !== 3 && startPending) ||
                    (method === 2 && endPending)
                      ? "Finding address…"
                      : busy
                        ? method < 2
                          ? "Finding the best route…"
                          : "Working…"
                        : method === 3
                          ? "Finish drawing"
                          : "Plan route"}
                    <ArrowRight size={18} />
                  </button>
                </fieldset>
              </form>
            ) : (
              <>
                <div className="metrics">
                  <b>
                    {route.km.toFixed(2)}
                    <small>km</small>
                  </b>
                  <b>
                    {Math.round(route.minutes)}
                    <small>est. min</small>
                  </b>
                  <b>
                    {route.manual ? "—" : Math.round(route.climb)}
                    <small>gain (m)</small>
                  </b>
                </div>
                <label>
                  Route name
                  <input
                    maxLength={60}
                    value={title}
                    onChange={(e) => name(e.target.value)}
                  />
                </label>
                <div className="row">
                  <button disabled={busy || recording} onClick={reset}>
                    New route
                  </button>
                  <button
                    className="accent"
                    disabled={locked || !title.trim()}
                    onClick={() =>
                      save({
                        ...data,
                        routes: [
                          { ...route, name: title.trim() },
                          ...data.routes.filter((r) => r.id !== route.id),
                        ],
                      })
                    }
                  >
                    <Bookmark size={16} /> Save route
                  </button>
                </div>
                <Recorder
                  active={active}
                  track={track}
                  setTrack={setTrack}
                  log={log}
                  busy={locked}
                />
                <details>
                  <summary>Log a completed activity</summary>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      if (
                        await log(
                          Number(f.get("km")),
                          Number(f.get("minutes")),
                          new Date().toISOString(),
                          false,
                        )
                      )
                        go(2);
                    }}
                  >
                    <label>
                      Actual distance (km)
                      <input
                        type="number"
                        required
                        name="km"
                        min=".001"
                        step="any"
                        defaultValue={route.km.toFixed(3)}
                      />
                    </label>
                    <label>
                      Actual time (min)
                      <input
                        type="number"
                        required
                        name="minutes"
                        min=".01"
                        step="any"
                        defaultValue={Math.max(1, Math.round(route.minutes))}
                      />
                    </label>
                    <button disabled={locked || recording}>Log activity</button>
                  </form>
                </details>
                <Pace
                  key={route.id + data.weight}
                  initialWeight={data.weight}
                  mode={mode}
                  distanceKm={route.km}
                  elevationGainM={route.climb}
                />
              </>
            )}
          </div>
          {(tab === 1 || tab === 2) && (
            <>
              {tab === 2 && (
                <p>
                  {data.logs.length}{" "}
                  {data.logs.length === 1 ? "session" : "sessions"} ·{" "}
                  {data.logs.reduce((s, x) => s + x.km, 0).toFixed(2)} km total
                </p>
              )}
              {!(tab === 1 ? data.routes : data.logs).length && (
                <p>
                  {tab === 1
                    ? "Save a planned route to reopen it here."
                    : "Record with GPS or enter your actual distance and time from a route."}
                </p>
              )}
              {(tab === 1 ? data.routes : data.logs).map((x) => (
                <section key={x.id} className="blockbox">
                  <small>
                    {x.mode} / {new Date(x.date).toLocaleDateString()}
                    {"gps" in x && (x.gps ? " / GPS" : " / Manual")}
                  </small>
                  <h2>{x.name}</h2>
                  <p>
                    {x.km.toFixed(2)} km · {Math.round(x.minutes)} min ·{" "}
                    {(x.minutes / x.km).toFixed(2)} min/km
                  </p>
                  <div className="row">
                    {"points" in x && (
                      <button
                        disabled={busy}
                        onClick={() => {
                          show(x);
                          sport(x.mode);
                          name(x.name);
                          setStart(x.points[0]);
                          zoom(x.points);
                          go(0);
                          say("");
                        }}
                      >
                        Open route
                      </button>
                    )}
                    <button
                      aria-label={"Delete " + x.name}
                      disabled={locked}
                      onClick={() => {
                        if (confirm("Delete " + x.name + "?"))
                          save({
                            ...data,
                            routes: data.routes.filter((r) => r.id !== x.id),
                            logs: data.logs.filter((r) => r.id !== x.id),
                          });
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </section>
              ))}
            </>
          )}
          {tab === 3 && ready && (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  save({
                    ...data,
                    name: String(f.get("name")),
                    weight: Number(f.get("weight")),
                  });
                }}
              >
                <label>
                  Display name
                  <input name="name" maxLength={40} defaultValue={data.name} />
                </label>
                <label>
                  Weight for estimates (kg)
                  <input
                    name="weight"
                    required
                    type="number"
                    min={20}
                    max={400}
                    step=".1"
                    defaultValue={data.weight}
                  />
                </label>
                <button className="primary" disabled={locked}>
                  Save profile
                </button>
              </form>
              <p>
                {revision < 0
                  ? "Guest data stays in this browser and is separate from your account."
                  : "Your routes and activity totals sync to your account."}
              </p>
              {revision >= 0 ? (
                <button onClick={() => signOut()}>Sign out</button>
              ) : (
                enabled && (
                  <button onClick={() => signIn("google")}>
                    Sign in with Google
                  </button>
                )
              )}
              <Water />
            </>
          )}
        </aside>
      </div>
    </main>
  );
}
