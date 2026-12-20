import NextAuth from "next-auth";
import { auth, enabled } from "@/lib/auth";
const handler = enabled
  ? NextAuth(auth)
  : () => Response.json({ error: "Sign-in is disabled" }, { status: 503 });
export { handler as GET, handler as POST };
