import { rateLimit } from "@/src/server/http/rateLimit";
import { assertSameOrigin, clientIp, readBody } from "@/src/server/http/request";
import { handle, json } from "@/src/server/http/respond";
import { converse } from "@/src/server/services/assistant-chat.service";

export const runtime = "nodejs";

export function POST(req: Request) {
  return handle("The assistant is unavailable just now", async () => {
    assertSameOrigin(req);
    const body = await readBody(req);
    rateLimit(`assistant-chat:${clientIp(req)}`, 120, 10 * 60_000);
    // Only typed text can reach the AI service, so it has the tighter limit; tapped cards never do.
    if (!body.plan) rateLimit(`assistant-text:${clientIp(req)}`, 20, 10 * 60_000);
    return json({ success: true, data: await converse(body) });
  });
}
