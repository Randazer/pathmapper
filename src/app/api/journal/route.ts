import { getServerSession } from "next-auth";
import { auth, enabled } from "@/lib/auth";
import { query } from "@/lib/db";
import { journal, empty } from "@/lib/journal";
import { z } from "zod";
async function subject() {
  if (!enabled) return;
  const session = (await getServerSession(auth)) as { subject?: string } | null;
  return session?.subject;
}
const fail = (error: string, status: number) =>
  Response.json({ error }, { status });
export async function GET() {
  const id = await subject();
  if (!id) return Response.json({ enabled, guest: true });
  try {
    const [row] = await query<{ content: unknown; revision: number }>(
      "SELECT content, revision FROM pm_journal WHERE subject=$1",
      [id],
    );
    return Response.json(
      {
        guest: false,
        subject: id,
        content: row?.content ?? empty,
        revision: row?.revision ?? 0,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return fail("Account unavailable. Check the database and schema.", 503);
  }
}
export async function PUT(req: Request) {
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    req.headers.get("origin") !==
      new URL(process.env.NEXTAUTH_URL || req.url).origin
  )
    return fail("Invalid origin", 403);
  const id = await subject();
  if (!id) return fail("Sign in again.", 401);
  const raw = await req.text();
  if (new TextEncoder().encode(raw).length > 3000000)
    return fail("Storage full. Remove an older route.", 413);
  const parsed = z
    .object({
      subject: z.literal(id),
      revision: z.number().int().nonnegative(),
      content: journal,
    })
    .safeParse(
      await Promise.resolve()
        .then(() => JSON.parse(raw))
        .catch(() => null),
    );
  if (!parsed.success)
    return fail("Check your entries or remove older records.", 400);
  const { revision, content } = parsed.data;
  try {
    const [row] = await query<{ revision: number }>(
      revision === 0
        ? "INSERT INTO pm_journal(subject,content,revision) VALUES ($1,$2,1) ON CONFLICT DO NOTHING RETURNING revision"
        : "UPDATE pm_journal SET content=$2,revision=revision+1,updated_at=now() WHERE subject=$1 AND revision=$3 RETURNING revision",
      revision === 0 ? [id, content] : [id, content, revision],
    );
    return row
      ? Response.json(row)
      : fail("History changed elsewhere. Reload before editing.", 409);
  } catch {
    return fail("Could not save. Try again.", 503);
  }
}
