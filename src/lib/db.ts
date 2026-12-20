import { Pool } from "pg";
const globals = globalThis as typeof globalThis & { pathPool?: Pool };
export async function query<T = unknown>(
  sql: string,
  args: unknown[] = [],
): Promise<T[]> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw Error("PostgreSQL is not configured");
  const pool = (globals.pathPool ??= new Pool({
    connectionString,
    max: 4,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
  }));
  return (await pool.query(sql, args)).rows;
}
