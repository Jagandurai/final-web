import { rateLimit } from "@/src/server/http/rateLimit";
import { assertSameOrigin, clientIp, readBody } from "@/src/server/http/request";
import { handle, json } from "@/src/server/http/respond";
import { createShare } from "@/src/server/services/collection.service";

export const runtime = "nodejs";

/** Turns a visitor's selection into one link. No account needed. */
export function POST(req: Request) {
  return handle("Could not create the link", async () => {
    assertSameOrigin(req);
    rateLimit(`share:${clientIp(req)}`, 30, 10 * 60_000);
    const { imageIds } = await readBody(req);
    return json({ success: true, data: { token: await createShare(imageIds) } }, 201);
  });
}
