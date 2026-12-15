import { createHmac, timingSafeEqual } from "node:crypto";
import { requireEnv } from "@/src/server/env";

export const SESSION_COOKIE = "ll_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30;

function sign(payload: string) {
  const secret = requireEnv("SESSION_SECRET");
  if (secret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createSessionToken(email: string, maxAgeSeconds = SESSION_MAX_AGE) {
  const exp = Math.floor(Date.now() / 1000) + maxAgeSeconds;
  const payload = Buffer.from(JSON.stringify({ email, exp })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token: string | undefined): string | null {
  const [payload, signature, extra] = (token ?? "").split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const { email, exp } = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (typeof email !== "string" || !(exp > Date.now() / 1000)) return null;
    return email;
  } catch {
    return null;
  }
}

export function sessionToken(req: Request): string | undefined {
  return (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`))?.[1];
}

export const sessionEmail = (req: Request) => verifySessionToken(sessionToken(req));

/** Email and seconds since sign-in for a valid token. */
export function sessionAge(token: string | undefined) {
  const email = verifySessionToken(token);
  if (!email) return null;
  const { exp } = JSON.parse(Buffer.from(token!.split(".")[0], "base64url").toString());
  return { email, seconds: SESSION_MAX_AGE - (exp - Math.floor(Date.now() / 1000)) };
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SESSION_MAX_AGE,
};
