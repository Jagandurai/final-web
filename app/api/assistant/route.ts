import { rateLimit } from "@/src/server/http/rateLimit";
import { assertSameOrigin, clientIp, readBody } from "@/src/server/http/request";
import { handle, json } from "@/src/server/http/respond";
import { assist } from "@/src/server/services/assistant.service";

export const runtime = "nodejs";

export function POST(req: Request) {
  return handle("The assistant is unavailable just now", async () => {
    assertSameOrigin(req);
    const body = await readBody(req);
    rateLimit(`assistant:${clientIp(req)}`, 80, 10 * 60_000);
    // Typed messages may reach the AI service, so they have a tighter limit.
    if (body.message) rateLimit(`assistant-text:${clientIp(req)}`, 12, 10 * 60_000);
    return json({ success: true, data: await assist(body) });
  });
}
