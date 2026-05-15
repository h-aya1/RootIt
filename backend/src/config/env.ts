// Load .env into process.env before anything else reads it.
// This must be the first import in the entire entry chain.
import "dotenv/config";

import { z } from "zod";

// Zod parses process.env at startup. If any required variable is absent or
// wrong type, the error is thrown before any request can be handled — this
// makes misconfiguration immediately obvious instead of failing silently at
// runtime when a specific code path is first hit.
const envSchema = z.object({
  DATABASE_URL: z.string().url("DATABASE_URL must be a valid postgres URL"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 chars"),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32, "JWT_REFRESH_SECRET must be at least 32 chars"),
  // AES-256 key must be exactly 32 bytes (64 hex chars)
  ENCRYPTION_KEY: z
    .string()
    .length(64, "ENCRYPTION_KEY must be exactly 64 hex characters (32 bytes)"),
  JWT_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("30d"),
  WEB_APP_ORIGIN: z.string().url("WEB_APP_ORIGIN must be a valid URL"),
  EXTENSION_ID: z.string().min(1, "EXTENSION_ID is required"),
  PORT: z.coerce.number().default(8080),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("❌  Invalid environment variables:\n");
  for (const issue of parsed.error.issues) {
    console.error(`  ${issue.path.join(".")}: ${issue.message}`);
  }
  console.error("\nCheck your .env file against .env.example");
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;
