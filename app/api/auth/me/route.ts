import { sessionEmail } from "@/src/server/auth/session";
import { ApiError } from "@/src/server/http/errors";
import { handle, json } from "@/src/server/http/respond";
import { findActiveUser } from "@/src/server/services/auth.service";

export const runtime = "nodejs";

export function GET(req: Request) {
  return handle("Session validation failed", async () => {
    const email = sessionEmail(req);
    if (!email) throw new ApiError(401, "No session found");
    const user = await findActiveUser(email);
    return json({
      success: true,
      data: { email, isAdmin: user?.role === "admin", role: user ? user.role : null },
    });
  });
}
