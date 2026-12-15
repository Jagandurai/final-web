import { requireUser } from "@/src/server/auth/guards";
import { rateLimit } from "@/src/server/http/rateLimit";
import { assertSameOrigin, readBody } from "@/src/server/http/request";
import { handle, json } from "@/src/server/http/respond";
import { applyMembership } from "@/src/server/services/personal-lookbook.service";

export const runtime = "nodejs";

/** { imageIds, add: [lookbookId], remove: [lookbookId] } — only the named Lookbooks change. */
export function POST(req: Request) {
  return handle("Could not update your Lookbooks", async () => {
    assertSameOrigin(req);
    const email = requireUser(req);
    rateLimit(`lookbook:${email}`, 120, 60_000);
    return json({ success: true, data: await applyMembership(email, await readBody(req)) });
  });
}
