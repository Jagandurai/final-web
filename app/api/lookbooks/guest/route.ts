import { rateLimit } from "@/src/server/http/rateLimit";
import { assertSameOrigin, clientIp, readBody } from "@/src/server/http/request";
import { handle, json } from "@/src/server/http/respond";
import { publishGuest, revokeGuest } from "@/src/server/services/personal-lookbook.service";

export const runtime = "nodejs";

/** A guest's public copy: created on first share, refreshed with { id, secret }. No account needed. */
export function POST(req: Request) {
  return handle("Could not create the link", async () => {
    assertSameOrigin(req);
    rateLimit(`lookbook-guest:${clientIp(req)}`, 30, 10 * 60_000);
    return json({ success: true, data: await publishGuest(await readBody(req)) }, 201);
  });
}

export function DELETE(req: Request) {
  return handle("Could not turn off the link", async () => {
    assertSameOrigin(req);
    rateLimit(`lookbook-guest:${clientIp(req)}`, 30, 10 * 60_000);
    const { id, secret } = await readBody(req);
    await revokeGuest(id, secret);
    return json({ success: true });
  });
}
