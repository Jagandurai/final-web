import { requireUser } from "@/src/server/auth/guards";
import { rateLimit } from "@/src/server/http/rateLimit";
import { assertSameOrigin, readBody } from "@/src/server/http/request";
import { handle, json } from "@/src/server/http/respond";
import { createMine, listMine } from "@/src/server/services/personal-lookbook.service";

export const runtime = "nodejs";

/** A signed-in customer's own Lookbooks. Guests keep theirs in the browser. */
export function GET(req: Request) {
  return handle("Could not load your Lookbooks", async () => json({ success: true, data: await listMine(requireUser(req)) }));
}

export function POST(req: Request) {
  return handle("Could not create the Lookbook", async () => {
    assertSameOrigin(req);
    const email = requireUser(req);
    rateLimit(`lookbook:${email}`, 60, 60_000);
    return json({ success: true, data: await createMine(email, await readBody(req)) }, 201);
  });
}
