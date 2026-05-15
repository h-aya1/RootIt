import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { eq, and, gt } from "drizzle-orm";
import bcrypt from "bcrypt";
import { db, users, refreshTokens } from "../db/index.js";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  getTokenExpiry,
} from "../config/jwt.js";

const auth = new Hono();

const BCRYPT_ROUNDS = 12; // ~300ms on modern hardware — good cost/security tradeoff

// ---------------------------------------------------------------------------
// POST /auth/register
// ---------------------------------------------------------------------------
auth.post(
  "/register",
  zValidator(
    "json",
    z.object({
      email: z.string().email(),
      password: z.string().min(8, "Password must be at least 8 characters"),
    })
  ),
  async (c) => {
    const { email, password } = c.req.valid("json");

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);

    if (existing.length > 0) {
      return c.json({ error: "Email already in use" }, 409);
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const [user] = await db
      .insert(users)
      .values({ email: email.toLowerCase(), passwordHash })
      .returning({ id: users.id, email: users.email, createdAt: users.createdAt });

    const accessToken = signAccessToken(user.id);
    const refreshToken = signRefreshToken(user.id);

    await db.insert(refreshTokens).values({
      userId: user.id,
      token: refreshToken,
      expiresAt: getTokenExpiry(refreshToken),
    });

    return c.json({ user, accessToken, refreshToken }, 201);
  }
);

// ---------------------------------------------------------------------------
// POST /auth/login
// ---------------------------------------------------------------------------
auth.post(
  "/login",
  zValidator(
    "json",
    z.object({
      email: z.string().email(),
      password: z.string().min(1),
    })
  ),
  async (c) => {
    const { email, password } = c.req.valid("json");

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);

    // Run bcrypt even on missing user to prevent timing-based user enumeration.
    const passwordMatch = user
      ? await bcrypt.compare(password, user.passwordHash)
      : await bcrypt.compare(password, "$2b$12$invalidhashfortimingnormalization");

    if (!user || !passwordMatch) {
      return c.json({ error: "Invalid email or password" }, 401);
    }

    const accessToken = signAccessToken(user.id);
    const refreshToken = signRefreshToken(user.id);

    await db.insert(refreshTokens).values({
      userId: user.id,
      token: refreshToken,
      expiresAt: getTokenExpiry(refreshToken),
    });

    return c.json({
      user: { id: user.id, email: user.email, aiProvider: user.aiProvider },
      accessToken,
      refreshToken,
    });
  }
);

// ---------------------------------------------------------------------------
// POST /auth/refresh
// ---------------------------------------------------------------------------
auth.post(
  "/refresh",
  zValidator("json", z.object({ refreshToken: z.string().min(1) })),
  async (c) => {
    const { refreshToken } = c.req.valid("json");

    let payload;
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      return c.json({ error: "Invalid or expired refresh token" }, 401);
    }

    // Check the token is in our DB (not revoked)
    const [stored] = await db
      .select()
      .from(refreshTokens)
      .where(
        and(
          eq(refreshTokens.token, refreshToken),
          eq(refreshTokens.userId, payload.sub),
          gt(refreshTokens.expiresAt, new Date())
        )
      )
      .limit(1);

    if (!stored) {
      return c.json({ error: "Refresh token revoked or not found" }, 401);
    }

    // Rotate: delete old token, issue new pair
    await db.delete(refreshTokens).where(eq(refreshTokens.id, stored.id));

    const newAccessToken = signAccessToken(payload.sub);
    const newRefreshToken = signRefreshToken(payload.sub);

    await db.insert(refreshTokens).values({
      userId: payload.sub,
      token: newRefreshToken,
      expiresAt: getTokenExpiry(newRefreshToken),
    });

    return c.json({ accessToken: newAccessToken, refreshToken: newRefreshToken });
  }
);

// ---------------------------------------------------------------------------
// POST /auth/logout
// ---------------------------------------------------------------------------
auth.post(
  "/logout",
  zValidator("json", z.object({ refreshToken: z.string().min(1) })),
  async (c) => {
    const { refreshToken } = c.req.valid("json");
    // Delete the specific token — idempotent, no error if already gone
    await db.delete(refreshTokens).where(eq(refreshTokens.token, refreshToken));
    return c.json({ ok: true });
  }
);

export default auth;
