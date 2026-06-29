import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";

interface PushSubscriptionJSON {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export async function POST(req: NextRequest) {
  const body: PushSubscriptionJSON = await req.json();

  if (!body.endpoint || !body.keys?.p256dh || !body.keys?.auth) {
    return NextResponse.json({ error: "Invalid subscription payload" }, { status: 400 });
  }

  // NOTE: this currently saves the subscription without a user_id.
  // Once auth (e.g. NextAuth/Clerk) is wired in, pull the real user id
  // from the session here instead of leaving it null.
  await query(
    `INSERT INTO push_subscriptions (endpoint, p256dh_key, auth_key)
     VALUES ($1, $2, $3)
     ON CONFLICT (endpoint) DO NOTHING`,
    [body.endpoint, body.keys.p256dh, body.keys.auth]
  );

  return NextResponse.json({ ok: true });
}
