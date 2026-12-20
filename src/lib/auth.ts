import Google from "next-auth/providers/google";
import type { NextAuthOptions } from "next-auth";
export const enabled = Boolean(
  process.env.GOOGLE_CLIENT_ID &&
  process.env.GOOGLE_CLIENT_SECRET &&
  process.env.NEXTAUTH_SECRET &&
  process.env.DATABASE_URL,
);
export const auth: NextAuthOptions = {
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    }),
  ],
  callbacks: {
    async session({ session, token }) {
      return { ...session, subject: token.sub };
    },
  },
};
