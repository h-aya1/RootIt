import jwt from "jsonwebtoken";
import { env } from "./env.js";

export type AccessTokenPayload = {
  sub: string; // userId
  type: "access";
};

export type RefreshTokenPayload = {
  sub: string;
  type: "refresh";
};

export function signAccessToken(userId: string): string {
  // Cast to `never` then to the expected union type to satisfy the strict
  // jsonwebtoken types — the runtime accepts any ms-compatible string fine.
  return jwt.sign({ sub: userId, type: "access" } satisfies AccessTokenPayload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as unknown as number,
  });
}

export function signRefreshToken(userId: string): string {
  return jwt.sign(
    { sub: userId, type: "refresh" } satisfies RefreshTokenPayload,
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRES_IN as unknown as number }
  );
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, env.JWT_SECRET) as AccessTokenPayload;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  return jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshTokenPayload;
}

// Parse the expiry from a JWT string without re-verifying (used to set DB expiresAt).
export function getTokenExpiry(token: string): Date {
  const decoded = jwt.decode(token) as { exp?: number } | null;
  if (!decoded?.exp) throw new Error("Token has no expiry");
  return new Date(decoded.exp * 1000);
}
