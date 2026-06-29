"use client";

import { usePushSubscription } from "@/lib/usePushSubscription";

export default function WaterReminderToggle() {
  const { state, isSubscribing, subscribe } = usePushSubscription();

  if (state === "unsupported") {
    return (
      <p className="text-xs text-gray-500 px-4">
        Push notifications aren&apos;t supported in this browser. On iOS,
        add this site to your Home Screen first (Share → Add to Home
        Screen), then try again from there.
      </p>
    );
  }

  if (state === "granted") {
    return (
      <p className="text-xs text-emerald-600 px-4">
        💧 Water reminders are on for this device.
      </p>
    );
  }

  return (
    <div className="px-4">
      <button
        onClick={subscribe}
        disabled={isSubscribing}
        className="text-sm rounded-md border border-gray-300 px-3 py-1.5 hover:bg-gray-50 disabled:opacity-50"
      >
        {isSubscribing ? "Requesting permission…" : "Enable water reminders"}
      </button>
      {state === "denied" && (
        <p className="text-xs text-red-600 mt-1">
          Notifications were blocked. You&apos;ll need to re-enable them in
          your browser&apos;s site settings.
        </p>
      )}
    </div>
  );
}
