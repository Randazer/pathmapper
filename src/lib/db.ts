import { Pool } from "pg";

// Next.js can re-import this module on every hot reload in dev, which would
// normally create a new connection pool each time and exhaust your database's
// connection limit. Stashing the pool on `globalThis` avoids that.
declare global {
  // eslint-disable-next-line no-var
  var _pgPool: Pool | undefined;
}

function createPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Add it to .env.local (see .env.example)."
    );
  }
  return new Pool({
    connectionString,
    // Most managed Postgres providers (Vercel Postgres, Supabase, Neon)
    // require SSL for external connections.
    ssl: { rejectUnauthorized: false },
  });
}

export const pool = globalThis._pgPool ?? createPool();

if (process.env.NODE_ENV !== "production") {
  globalThis._pgPool = pool;
}

/**
 * Run a parameterized SQL query. Always use parameters ($1, $2, ...)
 * instead of string-interpolating values — that's what prevents SQL
 * injection.
 */
export async function query<T = unknown>(
  text: string,
  params?: unknown[]
): Promise<T[]> {
  const result = await pool.query(text, params);
  return result.rows as T[];
}
