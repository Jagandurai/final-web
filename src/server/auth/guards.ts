import { connectDB } from "@/src/server/db/mongodb";
import { ApiError } from "@/src/server/http/errors";
import { findActiveUser } from "@/src/server/services/auth.service";
import { sessionAge, sessionEmail, sessionToken } from "./session";

/** Admin actions need a sign-in no older than this; the customer session lasts longer. */
export const ADMIN_SESSION_SECONDS = 7 * 24 * 60 * 60;

/** Any signed-in Google user (used for favourites). */
export function requireUser(req: Request): string {
  const email = sessionEmail(req);
  if (!email) throw new ApiError(401, "Authentication required");
  return email;
}

/** Active AllowedUser (admin or editor) for a session token. Role is re-read every time. */
export async function staffFromToken(token: string | undefined) {
  const age = sessionAge(token);
  if (age === null || age.seconds > ADMIN_SESSION_SECONDS) return { status: 401 as const };
  await connectDB();
  const user = await findActiveUser(age.email);
  if (!user) return { status: 403 as const };
  return { status: 200 as const, email: age.email, role: user.role as "admin" | "editor" };
}

export async function requireStaff(req: Request) {
  const staff = await staffFromToken(sessionToken(req));
  if (staff.status === 401) throw new ApiError(401, "Please sign in again");
  if (staff.status === 403) throw new ApiError(403, "This account has no admin access");
  return staff;
}
