import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema.js";
import { env } from "../config/env.js";

// We use a connection pool (not a single client) because Hono handles
// concurrent requests and we don't want to serialize DB work.
const pool = new Pool({
  connectionString: env.DATABASE_URL,
  // Keep a modest pool — Railway free tier has connection limits.
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

export const db = drizzle(pool, { schema });

// Re-export schema so callers can import from one place.
export * from "./schema.js";
