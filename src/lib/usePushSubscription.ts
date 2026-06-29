"use client";

import { useState, useCallback } from "react";

// Converts the VAPID public key from base64url (how it's normally shared)
// into the Uint8Array format the Push API requires.
function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const bytes = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    bytes[i] = rawData.charCodeAt(i);
  }
  return bytes.buffer;
}

export type PushPermissionState = "default" | "granted" | "denied" | "unsupported";

export function usePushSubscription() {
  const [state, setState] = useState<PushPermissionState>(
    typeof window === "undefined"
      ? "default"
      : "Notification" in window
        ? (Notification.permission as PushPermissionState)
        : "unsupported"
  );
  const [isSubscribing, setIsSubscribing] = useState(false);

  const subscribe = useCallback(async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setState("unsupported");
      return;
    }

    setIsSubscribing(true);
    try {
      const permission = await Notification.requestPermission();
      setState(permission as PushPermissionState);
      if (permission !== "granted") return;

      const registration = await navigator.serviceWorker.register("/sw.js");
      const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!vapidPublicKey) {
        throw new Error("NEXT_PUBLIC_VAPID_PUBLIC_KEY is not set");
      }

      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });

      // Send the subscription details to our backend so we can push to
      // this device later (e.g. from a water-reminder scheduler).
      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription.toJSON()),
      });
    } finally {
      setIsSubscribing(false);
    }
  }, []);

  return { state, isSubscribing, subscribe };
}
