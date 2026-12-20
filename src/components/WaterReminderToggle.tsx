"use client";

import { useState } from "react";
export default function Water() {
  const [note, set] = useState(""),
    [busy, wait] = useState(false);
  async function toggle(on: boolean) {
    wait(true);
    try {
      const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!key || !("PushManager" in window) || !("Notification" in window))
        throw Error("Push is unavailable on this device or deployment.");
      if (on && (await Notification.requestPermission()) !== "granted")
        throw Error("Allow notifications in your browser first.");
      await navigator.serviceWorker.register("/sw.js");
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (on
          ? await reg.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: key,
            })
          : null);
      if (sub) {
        const res = await fetch("/api/push/subscribe", {
          method: on ? "POST" : "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(sub),
        });
        if (!res.ok)
          throw Error("Reminder service unavailable. Check scheduler setup.");
        if (!on) await sub.unsubscribe();
      }
      set(on ? "Scheduled for the next two hours." : "Reminders stopped.");
    } catch (e) {
      set(e instanceof Error ? e.message : "Could not update reminders");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="blockbox">
      <h2>Water reminders</h2>
      <p>Every 30 minutes for two hours on this device.</p>
      <div className="row">
        <button disabled={busy} onClick={() => toggle(true)}>
          Enable
        </button>
        <button disabled={busy} onClick={() => toggle(false)}>
          Stop
        </button>
      </div>
      <p role="status">{note}</p>
    </section>
  );
}
