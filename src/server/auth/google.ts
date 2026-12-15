import { requireEnv } from "@/src/server/env";
import { ApiError } from "@/src/server/http/errors";

/** Verifies with Google that the access token was issued to OUR client for a verified email. */
export async function verifyGoogleAccessToken(accessToken: string): Promise<string> {
  const clientId = requireEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID");
  const res = await fetch("https://oauth2.googleapis.com/tokeninfo", {
    method: "POST",
    body: new URLSearchParams({ access_token: accessToken }),
    cache: "no-store",
  });
  const info = res.ok ? await res.json() : null;
  if (!info || info.aud !== clientId || String(info.email_verified) !== "true" || !info.email) {
    throw new ApiError(401, "Google sign-in could not be verified");
  }
  return String(info.email).trim().toLowerCase();
}
