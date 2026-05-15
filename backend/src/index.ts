// env must be imported first — it validates all env vars and exits if any are
// missing. Nothing else should run before this check.
import "./config/env.js";
import { env } from "./config/env.js";

import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { HTTPException } from "hono/http-exception";

import authRouter from "./routes/auth.js";
import diagnosisRouter from "./routes/diagnosis.js";
import userRouter from "./routes/user.js";
import publicRouter from "./routes/public.js";

const app = new Hono();

// ---------------------------------------------------------------------------
// In-memory rate limiter — 100 requests per minute per IP.
// For production with multiple instances, replace with a Redis-backed approach.
// ---------------------------------------------------------------------------
const rateLimits = new Map<string, { n: number; reset: number }>();

// Prune stale entries every 5 minutes to avoid unbounded memory growth.
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of rateLimits) {
    if (now > entry.reset) rateLimits.delete(ip);
  }
}, 300_000);

// ---------------------------------------------------------------------------
// Global middleware
// ---------------------------------------------------------------------------

// CORS: only allow our web app and the Chrome extension.
// The extension uses chrome-extension://ID as its origin.
app.use(
  "*",
  cors({
    origin: [
      env.WEB_APP_ORIGIN,
      `chrome-extension://${env.EXTENSION_ID}`,
    ],
    allowHeaders: ["Authorization", "Content-Type"],
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
  })
);

app.use("*", logger());

app.use("*", async (c, next) => {
  if (c.req.path === "/health") return next();
  const ip =
    c.req.header("x-forwarded-for")?.split(",")[0].trim() ??
    c.req.header("x-real-ip") ??
    "anon";
  const now = Date.now();
  let entry = rateLimits.get(ip);
  if (!entry || now > entry.reset) {
    rateLimits.set(ip, { n: 1, reset: now + 60_000 });
  } else {
    entry.n++;
    if (entry.n > 100) {
      return c.json({ error: "Too many requests" }, 429);
    }
  }
  return next();
});

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------
app.route("/auth", authRouter);
app.route("/diagnosis", diagnosisRouter);
app.route("/user", userRouter);
app.route("/public", publicRouter);

// Health check — used by Railway to confirm the service is up
app.get("/health", (c) => c.json({ ok: true, ts: Date.now() }));

// ---------------------------------------------------------------------------
// Global error handler — keeps error format consistent and prevents leaking
// internal details in production.
// ---------------------------------------------------------------------------
app.onError((err, c) => {
  if (err instanceof HTTPException) {
    return c.json({ error: err.message }, err.status);
  }

  // Unexpected error — log internally but don't expose details
  console.error("[unhandled]", err);
  return c.json(
    {
      error:
        env.NODE_ENV === "development"
          ? err.message
          : "An unexpected error occurred",
    },
    500
  );
});

app.notFound((c) => c.json({ error: "Route not found" }, 404));

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  console.log(`\n🚀  RootIt backend running on http://localhost:${info.port}`);
  console.log(`   NODE_ENV: ${env.NODE_ENV}`);
  console.log(`   CORS origins: ${env.WEB_APP_ORIGIN}, chrome-extension://${env.EXTENSION_ID}\n`);
});

export default app;
