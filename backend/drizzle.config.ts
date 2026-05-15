import { defineConfig } from "drizzle-kit";
import { config } from "dotenv";

// Drizzle needs the DATABASE_URL at schema generation / migration time.
// We load it here so drizzle-kit CLI can pick it up without a running server.
config({ path: ".env" });

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required for drizzle-kit");
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
  verbose: true,
  strict: true,
});
