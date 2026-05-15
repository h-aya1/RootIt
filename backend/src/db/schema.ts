import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  jsonb,
} from "drizzle-orm/pg-core";

// ---------------------------------------------------------------------------
// users
// ---------------------------------------------------------------------------
// aiProvider and encryptedApiKey are set during onboarding, not at signup.
// encryptedApiKey is AES-256-GCM encrypted before storage — never the raw key.
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").unique().notNull(),
  passwordHash: text("password_hash").notNull(),
  aiProvider: text("ai_provider").$type<"groq" | "openai" | "anthropic">(),
  encryptedApiKey: text("encrypted_api_key"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// diagnoses
// ---------------------------------------------------------------------------
// userId is nullable — unauthenticated extension users can still run diagnoses,
// their results just aren't persisted to an account (anonymous session).
// consoleErrors and networkRequests are stored as JSONB so we can query them
// later without a fixed schema, which lets us evolve the capture format freely.
export const diagnoses = pgTable("diagnoses", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  consoleErrors: jsonb("console_errors").$type<string[]>().notNull(),
  networkRequests: jsonb("network_requests")
    .$type<NetworkRequestRecord[]>()
    .notNull(),
  expected: text("expected").notNull(),
  actual: text("actual").notNull(),
  codeSnippet: text("code_snippet"),
  ruleMatched: text("rule_matched"),
  aiUsed: boolean("ai_used").default(false).notNull(),
  category: text("category").notNull(),
  whereTo: text("where_to").notNull(),
  suggestedQuestion: text("suggested_question").notNull(),
  shareableSlug: text("shareable_slug").unique(),
  isPublic: boolean("is_public").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// refreshTokens
// ---------------------------------------------------------------------------
// We store refresh tokens in the DB so we can invalidate them on logout
// (opaque tokens — the DB row is the source of truth, not the token itself).
export const refreshTokens = pgTable("refresh_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  token: text("token").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// Shared types — used by the schema above and exported for service layer use
// ---------------------------------------------------------------------------
export type NetworkRequestRecord = {
  method: string;
  url: string;
  status: number | null;   // null if request never completed
  duration: number | null; // ms, null if still pending
  timestamp: number;       // unix ms
};

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Diagnosis = typeof diagnoses.$inferSelect;
export type NewDiagnosis = typeof diagnoses.$inferInsert;
export type RefreshToken = typeof refreshTokens.$inferSelect;
