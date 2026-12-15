import { requireUser } from "@/src/server/auth/guards";
import { rateLimit } from "@/src/server/http/rateLimit";
import { assertSameOrigin } from "@/src/server/http/request";
import { handle, json } from "@/src/server/http/respond";
import { duplicateMine } from "@/src/server/services/personal-lookbook.service";

export const runtime = "nodejs";

export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Could not duplicate the Lookbook", async () => {
    assertSameOrigin(req);
    const email = requireUser(req);
    rateLimit(`lookbook:${email}`, 30, 60_000);
    return json({ success: true, data: await duplicateMine(email, (await params).id) }, 201);
  });
}
