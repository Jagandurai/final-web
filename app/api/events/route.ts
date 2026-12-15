import { rateLimit } from "@/src/server/http/rateLimit";
import { assertSameOrigin, clientIp, readBody } from "@/src/server/http/request";
import { handle, json } from "@/src/server/http/respond";
import { recordPublicEvent } from "@/src/server/services/stats.service";

export const runtime = "nodejs";

export function POST(req: Request) {
  return handle("Could not record event", async () => {
    assertSameOrigin(req);
    rateLimit(`event:${clientIp(req)}`, 200, 10 * 60_000);
    const { type, ref } = await readBody(req);
    await recordPublicEvent(type, ref);
    return json({ success: true });
  });
}
