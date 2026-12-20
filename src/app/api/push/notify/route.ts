import webpush from "web-push";
import { query } from "@/lib/db";
export async function GET(req: Request) {
  const { CRON_SECRET, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_CONTACT } =
    process.env;
  if (
    !CRON_SECRET ||
    req.headers.get("authorization") !== "Bearer " + CRON_SECRET
  )
    return new Response(null, { status: 401 });
  if (!VAPID_CONTACT || !VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY)
    return new Response(null, { status: 503 });
  webpush.setVapidDetails(VAPID_CONTACT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  await query("DELETE FROM push_subscriptions WHERE expires_at<=now()");
  const due = await query<{
    id: string;
    endpoint: string;
    p256dh_key: string;
    auth_key: string;
  }>(`UPDATE push_subscriptions SET next_due=next_due+interval '30 min' * (1+floor(extract(epoch from (now()-next_due))/1800))
WHERE id IN (SELECT id FROM push_subscriptions WHERE next_due<=now() AND expires_at>now() ORDER BY next_due LIMIT 100 FOR UPDATE SKIP LOCKED)
RETURNING id,endpoint,p256dh_key,auth_key`);
  const results = await Promise.allSettled(
    due.map(async (s) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: s.endpoint,
            keys: { auth: s.auth_key, p256dh: s.p256dh_key },
          },
          JSON.stringify({
            title: "PathMapper",
            body: "Time for a water break?",
          }),
          { TTL: 300, timeout: 8000 },
        );
      } catch (e) {
        if (
          e instanceof webpush.WebPushError &&
          [404, 410].includes(e.statusCode)
        )
          await query("DELETE FROM push_subscriptions WHERE id=$1", [s.id]);
        throw e;
      }
    }),
  );
  return Response.json({
    due: due.length,
    sent: results.filter((x) => x.status === "fulfilled").length,
  });
}
