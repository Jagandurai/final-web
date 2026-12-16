import { rateLimit } from "@/src/server/http/rateLimit";
import { assertSameOrigin, clientIp, readBody } from "@/src/server/http/request";
import { handle, json } from "@/src/server/http/respond";
import { book } from "@/src/server/services/assistant-flow.service";

export const runtime = "nodejs";

export function POST(req: Request) {
  return handle("Your booking could not be saved. Please try again.", async () => {
    assertSameOrigin(req);
    const body = await readBody(req);
    rateLimit(`assistant-book:${clientIp(req)}`, 6, 10 * 60_000);
    return json({ success: true, data: await book(body) });
  });
}
