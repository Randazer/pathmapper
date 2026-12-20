import { query } from "@/lib/db";
import { z } from "zod";
const sub = z.object({
  endpoint: z.string().max(2048).url(),
  keys: z.object({
    p256dh: z.string().regex(/^[\w-]{87}$/),
    auth: z.string().regex(/^[\w-]{22}$/),
  }),
});
async function handle(req: Request) {
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const parsed = sub.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const { endpoint, keys } = parsed.data;
  const u = new URL(endpoint);
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.port ||
    !/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)?push\.apple\.com|([a-z0-9-]+\.)?notify\.windows\.com)$/.test(
      u.hostname,
    )
  )
    return new Response(null, { status: 400 });
  const params = [endpoint, keys.p256dh, keys.auth];
  try {
    if (req.method === "DELETE")
      await query(
        "DELETE FROM push_subscriptions WHERE endpoint=$1 AND p256dh_key=$2 AND auth_key=$3",
        params,
      );
    else {
      if (
        !process.env.CRON_SECRET ||
        !process.env.VAPID_PRIVATE_KEY ||
        !process.env.VAPID_PUBLIC_KEY ||
        !process.env.VAPID_CONTACT
      )
        return new Response(null, { status: 503 });
      const rows = await query(
        `INSERT INTO push_subscriptions(endpoint,p256dh_key,auth_key,next_due,expires_at)
 VALUES ($1,$2,$3,now()+interval '30 min',now()+interval '125 min')
 ON CONFLICT(endpoint) DO UPDATE SET next_due=excluded.next_due,expires_at=excluded.expires_at
 WHERE push_subscriptions.auth_key=$3 AND push_subscriptions.p256dh_key=$2 RETURNING id`,
        params,
      );
      if (!rows.length) return new Response(null, { status: 409 });
    }
    return Response.json({ ok: true });
  } catch {
    return new Response(null, { status: 503 });
  }
}
export { handle as POST, handle as DELETE };
