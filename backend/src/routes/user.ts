import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, users } from "../db/index.js";
import { requireAuth } from "../middleware/auth.js";
import { encrypt } from "../config/crypto.js";

const userRouter = new Hono();

// All user routes require auth
userRouter.use("*", requireAuth);

// ---------------------------------------------------------------------------
// GET /user/me — never returns the raw or encrypted API key
// ---------------------------------------------------------------------------
userRouter.get("/me", async (c) => {
  const userId = c.get("userId");

  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      aiProvider: users.aiProvider,
      // encryptedApiKey deliberately excluded
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) return c.json({ error: "User not found" }, 404);
  return c.json(user);
});

// ---------------------------------------------------------------------------
// PATCH /user/provider — update AI provider and re-encrypt new key
// ---------------------------------------------------------------------------
userRouter.patch(
  "/provider",
  zValidator(
    "json",
    z.object({
      aiProvider: z.enum(["groq", "openai", "anthropic"]),
      apiKey: z.string().min(10, "API key looks too short"),
    })
  ),
  async (c) => {
    const userId = c.get("userId");
    const { aiProvider, apiKey } = c.req.valid("json");

    const encryptedApiKey = encrypt(apiKey);

    await db
      .update(users)
      .set({ aiProvider, encryptedApiKey })
      .where(eq(users.id, userId));

    return c.json({ ok: true, aiProvider });
  }
);

// ---------------------------------------------------------------------------
// DELETE /user — hard delete, cascades to diagnoses and refresh tokens
// ---------------------------------------------------------------------------
userRouter.delete(
  "/",
  zValidator("json", z.object({ confirmEmail: z.string().email() })),
  async (c) => {
    const userId = c.get("userId");
    const { confirmEmail } = c.req.valid("json");

    const [user] = await db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) return c.json({ error: "User not found" }, 404);

    // Require the user to type their email as confirmation to prevent
    // accidental deletes from a stray DELETE request.
    if (user.email !== confirmEmail.toLowerCase()) {
      return c.json({ error: "Email confirmation does not match" }, 400);
    }

    await db.delete(users).where(eq(users.id, userId));
    return c.json({ ok: true });
  }
);

export default userRouter;
