import { verifyGoogleAccessToken } from "@/src/server/auth/google";
import { createSessionToken, SESSION_COOKIE, sessionCookieOptions } from "@/src/server/auth/session";
import { ApiError } from "@/src/server/http/errors";
import { rateLimit } from "@/src/server/http/rateLimit";
import { assertSameOrigin, clientIp, readBody } from "@/src/server/http/request";
import { handle, json } from "@/src/server/http/respond";
import { findActiveUser } from "@/src/server/services/auth.service";

export const runtime = "nodejs";

/** Exchanges a Google access token for an httpOnly session cookie. */
export function POST(req: Request) {
  return handle("Sign-in failed", async () => {
    assertSameOrigin(req);
    rateLimit(`login:${clientIp(req)}`, 20, 10 * 60_000);
    const { accessToken } = await readBody(req);
    if (typeof accessToken !== "string" || !accessToken) {
      throw new ApiError(400, "Access token required");
    }
    const email = await verifyGoogleAccessToken(accessToken);
    const user = await findActiveUser(email);
    // `isAllowed` mirrors the old post-login check (editors also see the admin tools).
    const res = json({ success: true, data: { email, isAllowed: Boolean(user) } });
    res.cookies.set(SESSION_COOKIE, createSessionToken(email), sessionCookieOptions);
    return res;
  });
}
