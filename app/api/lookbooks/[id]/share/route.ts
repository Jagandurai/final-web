import { requireUser } from "@/src/server/auth/guards";
import { rateLimit } from "@/src/server/http/rateLimit";
import { assertSameOrigin, readBody } from "@/src/server/http/request";
import { handle, json } from "@/src/server/http/respond";
import { setSharing } from "@/src/server/services/personal-lookbook.service";

export const runtime = "nodejs";

/** Turns the public link on or off ({ enabled }). The link itself never changes. */
export function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Could not change sharing", async () => {
    assertSameOrigin(req);
    const email = requireUser(req);
    rateLimit(`lookbook:${email}`, 60, 60_000);
    const { enabled } = await readBody(req);
    return json({ success: true, data: await setSharing(email, (await params).id, enabled === true) });
  });
}
