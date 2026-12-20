"use client";
import { useEffect, useId, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import type { Coordinates as Point } from "@/types/route";

interface Place {
  name: string;
  area: string;
  lat: number;
  lng: number;
}

// Shared across fields and re-renders so each point is looked up only once.
const addressCache = new Map<string, Place | null>();
const cacheKey = (p: Point) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
const MAX_AUTO_RETRIES = 3;

/**
 * Shows a point as a street address and lets the user search for an address
 * instead. Typing shows suggestions near `near`; choosing one calls `onPick`.
 * Focusing the field calls `onActivate` (so map taps then move this point).
 * Typed text that hasn't been resolved to a place yet is reported through
 * `onPendingChange(true)`, then `(false, true)` once picked or `(false, false)`
 * if nothing matched, so the form can wait instead of planning from the old
 * point. It's called synchronously from the event, before React re-renders.
 */
export default function PlaceField({
  value,
  near,
  active,
  placeholder,
  onActivate,
  onPick,
  onPendingChange,
}: {
  value?: Point;
  near: Point;
  active?: boolean;
  placeholder: string;
  onActivate?: () => void;
  onPick: (p: Point) => void;
  onPendingChange?: (pending: boolean, resolved?: boolean) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false); // typed since focusing
  const [text, setText] = useState("");
  const [highlight, setHighlight] = useState(-1);
  const [notice, setNotice] = useState("");
  // Typed text should become the first match once results arrive.
  const [committing, setCommitting] = useState(false);
  const commitWanted = useRef(false);
  const chose = useRef(false);
  // Latest async answers. What's shown is derived from these + the cache, so
  // effects only set state from async callbacks.
  const [resolved, setResolved] = useState<{
    key: string;
    place: Place | null;
    failed: number; // consecutive failed lookups (0 = real answer)
  }>();
  const [results, setResults] = useState<{
    q: string;
    places: Place[];
    problem: string;
  }>();

  // ---- point -> address -------------------------------------------------
  const key = value ? cacheKey(value) : undefined;
  const mine = resolved?.key === key ? resolved : undefined;
  const place: Place | null | undefined = !key
    ? undefined
    : addressCache.has(key)
      ? addressCache.get(key)
      : mine && !mine.failed
        ? mine.place
        : undefined;
  const failed = place === undefined ? (mine?.failed ?? 0) : 0;
  const looking = !!key && place === undefined && !failed;

  useEffect(() => {
    if (!value || !key || addressCache.has(key)) return;
    if (failed >= MAX_AUTO_RETRIES) return; // wait for focus to retry
    const ctrl = new AbortController();
    const t = setTimeout(
      async () => {
        try {
          const r = await fetch(
            `/api/geocode?lat=${value.lat}&lng=${value.lng}`,
            { signal: ctrl.signal },
          );
          const d: { place?: Place | null } = await r.json();
          if (!r.ok) throw new Error(String(r.status));
          addressCache.set(key, d.place ?? null);
          setResolved({ key, place: d.place ?? null, failed: 0 });
        } catch {
          // Rate limit / outage: don't cache, back off and try again.
          if (!ctrl.signal.aborted)
            setResolved({ key, place: null, failed: failed + 1 });
        }
      },
      failed ? 4000 * failed : 250, // 250 ms debounces rapid map taps
    );
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [value, key, failed]);

  // ---- typed text -> suggestions ------------------------------------------
  const q = text.trim();
  const searchOn = dirty && q.length >= 3 && (editing || committing);
  const fresh = results?.q === q ? results : undefined;
  const open = editing && dirty && q.length >= 3;
  const options = open && fresh ? fresh.places : [];
  const searching = searchOn && !fresh;

  useEffect(() => {
    if (!searchOn) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      let places: Place[] = [];
      let problem = "";
      try {
        const r = await fetch(
          `/api/geocode?q=${encodeURIComponent(q)}&lat=${near.lat}&lng=${near.lng}`,
          { signal: ctrl.signal },
        );
        const d: { places?: Place[]; error?: string } = await r.json();
        places = r.ok ? (d.places ?? []) : [];
        problem = r.ok ? "" : (d.error ?? "Address search unavailable");
      } catch {
        if (ctrl.signal.aborted) return;
        problem = "Address search unavailable";
      }
      setResults({ q, places, problem });
      setHighlight(-1);
      if (commitWanted.current) {
        // Enter / blur happened before results arrived: finish it now.
        if (places[0]) choose(places[0]);
        else stopCommit(problem || `No address matched "${q}"`);
      }
    }, 300);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
    // `near` only biases results; don't re-search just because it moved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, searchOn]);

  function choose(p: Place) {
    const wasPending = commitWanted.current;
    const k = cacheKey(p);
    addressCache.set(k, p);
    setResolved({ key: k, place: p, failed: 0 });
    chose.current = true;
    commitWanted.current = false;
    setCommitting(false);
    setEditing(false);
    setDirty(false);
    setNotice("");
    onPick({ lat: p.lat, lng: p.lng });
    if (wasPending) onPendingChange?.(false, true);
  }

  function stopCommit(message: string) {
    if (commitWanted.current) onPendingChange?.(false, false);
    commitWanted.current = false;
    setCommitting(false);
    setEditing(false);
    setDirty(false);
    setNotice(message);
  }

  /** Resolve what the user typed: pick the best match now, or when it arrives. */
  function commitTyped() {
    if (!dirty || q.length < 3) {
      setEditing(false);
      setDirty(false);
      return;
    }
    if (fresh) {
      if (fresh.places[0]) choose(fresh.places[highlight >= 0 ? highlight : 0]);
      else stopCommit(fresh.problem || `No address matched "${q}"`);
      return;
    }
    if (!commitWanted.current) onPendingChange?.(true);
    commitWanted.current = true;
    setCommitting(true);
    setEditing(false);
  }

  // ---- what to show ---------------------------------------------------------
  const display = !value
    ? ""
    : place
      ? place.name
      : looking
        ? "Finding address…"
        : "Pinned location";
  const sub = committing
    ? `Finding "${q}"…`
    : notice
      ? notice
      : !value
        ? ""
        : place
          ? place.area
          : looking
            ? ""
            : failed
              ? "Address unavailable right now"
              : "No street address here";

  return (
    <div className={`place${active ? " active" : ""}`}>
      <MapPin size={16} aria-hidden="true" className="place-icon" />
      <input
        ref={input}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={
          open && highlight >= 0 && highlight < options.length
            ? `${id}-opt-${highlight}`
            : undefined
        }
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        value={editing || committing ? text : display}
        onFocus={(e) => {
          onActivate?.();
          chose.current = false;
          if (commitWanted.current) onPendingChange?.(false, false);
          commitWanted.current = false;
          setCommitting(false);
          setEditing(true);
          setDirty(false);
          setNotice("");
          setText(place ? place.name : "");
          if (failed) setResolved(undefined); // forget the failure -> look up again now
          const el = e.currentTarget;
          requestAnimationFrame(() => el.select());
        }}
        onBlur={() => {
          if (chose.current) return; // a suggestion was just picked
          commitTyped();
        }}
        onChange={(e) => {
          setText(e.target.value);
          setEditing(true);
          setDirty(true);
          setHighlight(-1);
          setNotice("");
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return; // IME
          if (e.key === "ArrowDown" && options.length) {
            e.preventDefault();
            setHighlight((h) => (h + 1) % options.length);
          } else if (e.key === "ArrowUp" && options.length) {
            e.preventDefault();
            setHighlight((h) => (h <= 0 ? options.length - 1 : h - 1));
          } else if (e.key === "Enter") {
            // Never submit the plan form from the address box.
            e.preventDefault();
            if (!dirty) return;
            commitTyped();
            e.currentTarget.blur();
          } else if (e.key === "Escape" && editing) {
            // Close the list and restore the address, keeping focus here.
            e.preventDefault();
            setEditing(false);
            setDirty(false);
          }
        }}
      />
      {!editing && sub && <span className="place-sub">{sub}</span>}
      {open && (
        <ul id={`${id}-list`} role="listbox" className="place-list">
          {options.map((o, i) => (
            <li
              key={`${o.lat},${o.lng},${i}`}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={i === highlight}
              onMouseDown={(e) => e.preventDefault()} // keep focus until click
              onClick={() => {
                choose(o);
                input.current?.blur();
              }}
            >
              <b>{o.name}</b>
              {o.area && <span>{o.area}</span>}
            </li>
          ))}
          {!options.length && (
            <li
              className="place-empty"
              role="option"
              aria-disabled="true"
              aria-selected="false"
            >
              {searching
                ? "Searching…"
                : fresh?.problem || "No matching addresses"}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
