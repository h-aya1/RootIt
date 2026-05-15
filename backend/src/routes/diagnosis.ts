import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { eq, desc, and, count, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db, diagnoses, users } from "../db/index.js";
import { diagnose, RULE_NAMES } from "../diagnosis/rules.js";
import { diagnoseWithAI } from "../ai/ai.service.js";
import { decrypt } from "../config/crypto.js";
import { requireAuth } from "../middleware/auth.js";

const diagnosisRouter = new Hono();

// ---------------------------------------------------------------------------
// Zod schemas — validates incoming data at the boundary so the service layer
// can trust that all fields are the correct type.
// ---------------------------------------------------------------------------
const NetworkRequestSchema = z.object({
  method: z.string(),
  url: z.string(),
  status: z.number().nullable(),
  duration: z.number().nullable(),
  timestamp: z.number(),
});

const DiagnoseInputSchema = z.object({
  consoleErrors: z.array(z.string()).max(50),
  networkRequests: z.array(NetworkRequestSchema).max(100),
  expected: z.string().min(1).max(2000),
  actual: z.string().min(1).max(2000),
  codeSnippet: z.string().max(5000).optional(),
  // userId from token (if logged in) — the route handles both auth states.
  // If the Authorization header is present we read userId from context,
  // but this endpoint is also callable unauthenticated (from the extension
  // before the user logs in).
});

// ---------------------------------------------------------------------------
// POST /diagnosis
// ---------------------------------------------------------------------------
// Auth is optional — we attempt to read userId from context but don't require it.
diagnosisRouter.post(
  "/",
  zValidator("json", DiagnoseInputSchema),
  async (c) => {
    const body = c.req.valid("json");

    // Read optional auth — middleware isn't applied here so we try manually.
    let userId: string | null = null;
    const authHeader = c.req.header("Authorization");
    if (authHeader?.startsWith("Bearer ")) {
      try {
        const { verifyAccessToken } = await import("../config/jwt.js");
        const payload = verifyAccessToken(authHeader.slice(7));
        userId = payload.sub;
      } catch {
        // Invalid token — treat as unauthenticated, don't error
      }
    }

    // Step 1: Run rule engine
    const ruleResult = diagnose(
      body.consoleErrors,
      body.networkRequests,
      body.expected,
      body.actual,
      body.codeSnippet
    );

    let finalResult = ruleResult;
    let aiUsed = false;

    // Step 2: If rule engine didn't match or confidence is low, escalate to AI
    if (!ruleResult.matched || ruleResult.confidence === "low") {
      // Only use AI if the user has a provider configured
      if (userId) {
        const [user] = await db
          .select({
            aiProvider: users.aiProvider,
            encryptedApiKey: users.encryptedApiKey,
          })
          .from(users)
          .where(eq(users.id, userId))
          .limit(1);

        if (user?.aiProvider && user.encryptedApiKey) {
          const decryptedKey = decrypt(user.encryptedApiKey);
          const aiResult = await diagnoseWithAI(user.aiProvider, decryptedKey, {
            consoleErrors: body.consoleErrors,
            networkRequests: body.networkRequests,
            expected: body.expected,
            actual: body.actual,
            codeSnippet: body.codeSnippet,
            rulesAttempted: RULE_NAMES,
          });

          if (aiResult.matched) {
            finalResult = aiResult;
            aiUsed = true;
          }
        }
      }
    }

    // Step 3: Persist to DB (even for unauthenticated users if we want history,
    // but here we skip saving if not logged in — nothing to attach it to).
    let savedId: string | null = null;
    if (userId) {
      const [saved] = await db
        .insert(diagnoses)
        .values({
          userId,
          consoleErrors: body.consoleErrors,
          networkRequests: body.networkRequests,
          expected: body.expected,
          actual: body.actual,
          codeSnippet: body.codeSnippet,
          ruleMatched: finalResult.ruleMatched,
          aiUsed,
          category: finalResult.category,
          whereTo: finalResult.whereTo,
          suggestedQuestion: finalResult.suggestedQuestion,
        })
        .returning({ id: diagnoses.id });
      savedId = saved.id;
    }

    return c.json({
      id: savedId,
      aiUsed,
      ...finalResult,
    });
  }
);

// ---------------------------------------------------------------------------
// GET /diagnosis — paginated history for authenticated user
// ---------------------------------------------------------------------------
diagnosisRouter.get("/", requireAuth, async (c) => {
  const userId = c.get("userId");
  const page = Math.max(1, Number(c.req.query("page") ?? "1"));
  const limit = Math.min(50, Math.max(1, Number(c.req.query("limit") ?? "20")));
  const offset = (page - 1) * limit;

  const results = await db
    .select({
      id: diagnoses.id,
      category: diagnoses.category,
      whereTo: diagnoses.whereTo,
      suggestedQuestion: diagnoses.suggestedQuestion,
      aiUsed: diagnoses.aiUsed,
      ruleMatched: diagnoses.ruleMatched,
      isPublic: diagnoses.isPublic,
      shareableSlug: diagnoses.shareableSlug,
      createdAt: diagnoses.createdAt,
    })
    .from(diagnoses)
    .where(eq(diagnoses.userId, userId))
    .orderBy(desc(diagnoses.createdAt))
    .limit(limit)
    .offset(offset);

  return c.json({ diagnoses: results, page, limit });
});

// ---------------------------------------------------------------------------
// GET /diagnosis/stats — aggregate stats for the authenticated user
// Must be defined before /:id so "stats" isn't treated as an id param.
// ---------------------------------------------------------------------------
diagnosisRouter.get("/stats", requireAuth, async (c) => {
  const userId = c.get("userId");

  const [totals] = await db
    .select({
      total: count(),
      aiCount: sql<number>`cast(count(*) filter (where ${diagnoses.aiUsed} = true) as integer)`,
      thisWeek: sql<number>`cast(count(*) filter (where ${diagnoses.createdAt} > now() - interval '7 days') as integer)`,
    })
    .from(diagnoses)
    .where(eq(diagnoses.userId, userId));

  const topCategories = await db
    .select({ category: diagnoses.category, cnt: count() })
    .from(diagnoses)
    .where(eq(diagnoses.userId, userId))
    .groupBy(diagnoses.category)
    .orderBy(sql`count(*) desc`)
    .limit(3);

  const total = totals?.total ?? 0;
  const aiCount = totals?.aiCount ?? 0;

  return c.json({
    total,
    ruleMatchedCount: total - aiCount,
    aiUsedCount: aiCount,
    thisWeek: totals?.thisWeek ?? 0,
    topCategories,
  });
});

// ---------------------------------------------------------------------------
// GET /diagnosis/:id
// ---------------------------------------------------------------------------
diagnosisRouter.get("/:id", requireAuth, async (c) => {
  const userId = c.get("userId");
  const { id } = c.req.param();

  const [result] = await db
    .select()
    .from(diagnoses)
    .where(and(eq(diagnoses.id, id), eq(diagnoses.userId, userId)))
    .limit(1);

  if (!result) return c.json({ error: "Not found" }, 404);
  return c.json(result);
});

// ---------------------------------------------------------------------------
// POST /diagnosis/:id/share
// ---------------------------------------------------------------------------
diagnosisRouter.post("/:id/share", requireAuth, async (c) => {
  const userId = c.get("userId");
  const { id } = c.req.param();

  const [existing] = await db
    .select({ id: diagnoses.id, shareableSlug: diagnoses.shareableSlug })
    .from(diagnoses)
    .where(and(eq(diagnoses.id, id), eq(diagnoses.userId, userId)))
    .limit(1);

  if (!existing) return c.json({ error: "Not found" }, 404);

  // If already shared, return existing slug rather than generating a new one.
  if (existing.shareableSlug) {
    return c.json({ slug: existing.shareableSlug });
  }

  const slug = nanoid(10); // Short, URL-safe, hard to guess
  await db
    .update(diagnoses)
    .set({ shareableSlug: slug, isPublic: true })
    .where(eq(diagnoses.id, id));

  return c.json({ slug });
});

export default diagnosisRouter;
