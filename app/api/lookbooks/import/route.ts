import { requireUser } from "@/src/server/auth/guards";
import { rateLimit } from "@/src/server/http/rateLimit";
import { assertSameOrigin, readBody } from "@/src/server/http/request";
import { handle, json } from "@/src/server/http/respond";
import { importLocal } from "@/src/server/services/personal-lookbook.service";

export const runtime = "nodejs";

/** Merges Lookbooks saved in this browser into the account after sign-in. Safe to repeat. */
export function POST(req: Request) {
  return handle("Could not merge your Lookbooks", async () => {
    assertSameOrigin(req);
    const email = requireUser(req);
    rateLimit(`lookbook-import:${email}`, 10, 60_000);
    const { books } = await readBody(req);
    return json({ success: true, data: await importLocal(email, books) });
  });
}
