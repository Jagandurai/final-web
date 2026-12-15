import { SESSION_COOKIE, sessionCookieOptions } from "@/src/server/auth/session";
import { assertSameOrigin } from "@/src/server/http/request";
import { handle, json } from "@/src/server/http/respond";

export const runtime = "nodejs";

export function POST(req: Request) {
  return handle("Logout failed", async () => {
    assertSameOrigin(req);
    const res = json({ success: true });
    res.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions, maxAge: 0 });
    return res;
  });
}
