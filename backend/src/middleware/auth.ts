import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { verifyAccessToken } from "../config/jwt.js";

// We attach userId to the Hono context so downstream handlers don't need to
// re-parse the token. The type augmentation lives here to keep it co-located.
declare module "hono" {
  interface ContextVariableMap {
    userId: string;
  }
}

export const requireAuth = createMiddleware(async (c, next) => {
  const authHeader = c.req.header("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    throw new HTTPException(401, { message: "Missing or malformed Authorization header" });
  }

  const token = authHeader.slice(7);
  try {
    const payload = verifyAccessToken(token);
    c.set("userId", payload.sub);
    await next();
  } catch {
    throw new HTTPException(401, { message: "Invalid or expired access token" });
  }
});
