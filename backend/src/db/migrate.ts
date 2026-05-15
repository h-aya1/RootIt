// Run with: npx tsx src/db/migrate.ts
// This applies pending migrations to the database.
// Use this instead of drizzle-kit push in production — push is for dev only.

import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import "../config/env.js"; // Validates env vars first
import { env } from "../config/env.js";

const pool = new Pool({ connectionString: env.DATABASE_URL });
const db = drizzle(pool);

console.log("Running migrations…");
await migrate(db, { migrationsFolder: "./drizzle" });
console.log("Done.");
await pool.end();
