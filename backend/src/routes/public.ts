import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { db, diagnoses } from "../db/index.js";

const publicRouter = new Hono();

// ---------------------------------------------------------------------------
// GET /public/:slug — shared diagnosis, no auth required
// ---------------------------------------------------------------------------
publicRouter.get("/:slug", async (c) => {
  const { slug } = c.req.param();

  const [result] = await db
    .select({
      id: diagnoses.id,
      category: diagnoses.category,
      whereTo: diagnoses.whereTo,
      suggestedQuestion: diagnoses.suggestedQuestion,
      expected: diagnoses.expected,
      actual: diagnoses.actual,
      codeSnippet: diagnoses.codeSnippet,
      consoleErrors: diagnoses.consoleErrors,
      networkRequests: diagnoses.networkRequests,
      ruleMatched: diagnoses.ruleMatched,
      aiUsed: diagnoses.aiUsed,
      shareableSlug: diagnoses.shareableSlug,
      createdAt: diagnoses.createdAt,
      // userId deliberately excluded from public view
    })
    .from(diagnoses)
    .where(eq(diagnoses.shareableSlug, slug))
    .limit(1);

  if (!result || !result.shareableSlug) {
    return c.json({ error: "Diagnosis not found or not shared" }, 404);
  }

  return c.json(result);
});

export default publicRouter;
