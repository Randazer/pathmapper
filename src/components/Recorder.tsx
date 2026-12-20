"use client";
import { useEffect, useState, useRef } from "react";
import type { Coordinates as Point } from "@/types/route";
import { kmBetween } from "@/lib/journal";
export default function Recorder({
  track,
  setTrack,
  log,
  busy,
  active,
}: {
  active: (on: boolean) => void;
  track: Point[];
  setTrack: (points: Point[]) => void;
  log: (km: number, min: number, date: string) => Promise<boolean>;
  busy: boolean;
}) {
  const [running, setRunning] = useState(false),
    [seconds, setSeconds] = useState(0),
    [error, setError] = useState("");
  const start = useRef(0),
    base = useRef(0),
    path = useRef<Point[]>([]),
    last = useRef<GeolocationPosition | null>(null);
  const [distance, measure] = useState(0);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(
      () =>
        setSeconds(
          base.current + Math.floor((Date.now() - start.current) / 1000),
        ),
      500,
    );
    const watch = navigator.geolocation.watchPosition(
      (p) => {
        if (p.coords.accuracy > 40) {
          setError("Waiting for a more accurate GPS fix…");
          return;
        }
        setError("");
        const pt = { lat: p.coords.latitude, lng: p.coords.longitude };
        const prev = last.current;
        if (prev) {
          const meters = 1000 * kmBetween(pt, path.current.at(-1)!);
          if (
            meters < Math.max(5, p.coords.accuracy / 2) ||
            meters > (25 * (p.timestamp - prev.timestamp)) / 1000
          )
            return;
          measure((d) => d + meters / 1000);
        }
        path.current = [...path.current, pt];
        last.current = p;
        setTrack(path.current);
      },
      (e) => {
        setError(e.message);
        if (e.code === 1) setRunning(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
    return () => {
      clearInterval(timer);
      navigator.geolocation.clearWatch(watch);
    };
  }, [running, setTrack]);
  function reset() {
    active(false);
    measure(0);
    setRunning(false);
    setTrack([]);
    path.current = [];
    last.current = null;
    setSeconds(0);
    setError("");
  }
  return (
    <section className="blockbox">
      <h2>GPS recording</h2>
      <p>
        Keep this page visible and the screen awake. Only totals go into
        history.
      </p>
      <strong>
        {distance.toFixed(2)} km · {Math.floor(seconds / 60)}:
        {String(seconds % 60).padStart(2, "0")}
      </strong>
      <div className="row">
        <button
          disabled={busy}
          onClick={() => {
            if (!navigator.geolocation)
              return setError(
                "GPS unavailable. Use HTTPS and allow location access.",
              );
            if (running)
              setSeconds(
                Math.max(
                  1,
                  base.current +
                    Math.floor((Date.now() - start.current) / 1000),
                ),
              );
            if (!running) {
              start.current = Date.now();
              base.current = seconds;
              last.current = null;
            }
            active(true);
            setRunning(!running);
          }}
        >
          {running ? "Pause" : seconds ? "Resume" : "Start GPS"}
        </button>
        {!running && (track.length > 0 || seconds > 0 || error) && (
          <>
            <button
              disabled={busy || !distance || !seconds}
              onClick={async () => {
                if (await log(distance, seconds / 60, new Date().toISOString()))
                  reset();
              }}
            >
              Save activity
            </button>
            <button disabled={busy} onClick={reset}>
              Discard
            </button>
          </>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
