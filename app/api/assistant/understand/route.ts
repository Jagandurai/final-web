import { rateLimit } from "@/src/server/http/rateLimit";
import { assertSameOrigin, clientIp, readBody } from "@/src/server/http/request";
import { handle, json } from "@/src/server/http/respond";
import { understand } from "@/src/server/services/assistant-flow.service";

export const runtime = "nodejs";

export function POST(req: Request) {
  return handle("The assistant is unavailable just now", async () => {
    assertSameOrigin(req);
    const body = await readBody(req);
    rateLimit(`assistant-understand:${clientIp(req)}`, 20, 10 * 60_000);
    return json({ success: true, data: await understand(String(body.message ?? "")) });
  });
}
