import { NextRequest, NextResponse } from "next/server";
import webpush from "web-push";
import { query } from "@/lib/db";

interface PushSubRow {
  endpoint: string;
  p256dh_key: string;
  auth_key: string;
}

function configureWebPush() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    throw new Error("VAPID keys are not configured");
  }
  webpush.setVapidDetails("mailto:you@example.com", publicKey, privateKey);
}

/**
 * Sends a notification to every subscribed device. In production, you'd
 * call this from a scheduled job (e.g. Vercel Cron) a set number of
 * minutes after an activity starts, rather than from a manual endpoint —
 * this route is here as the reusable "send" building block either way.
 */
export async function POST(req: NextRequest) {
  let body: { title?: string; message?: string };
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  try {
    configureWebPush();
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "VAPID not configured" },
      { status: 500 }
    );
  }

  const subscriptions = await query<PushSubRow>(
    "SELECT endpoint, p256dh_key, auth_key FROM push_subscriptions"
  );

  const payload = JSON.stringify({
    title: body.title ?? "Hydration check",
    body: body.message ?? "Time for a water break! 💧",
  });

  const results = await Promise.allSettled(
    subscriptions.map((sub) =>
      webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh_key, auth: sub.auth_key },
        },
        payload
      )
    )
  );

  const sent = results.filter((r) => r.status === "fulfilled").length;
  const failed = results.length - sent;

  return NextResponse.json({ sent, failed, total: results.length });
}
