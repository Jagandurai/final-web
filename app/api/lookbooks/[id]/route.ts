import { requireUser } from "@/src/server/auth/guards";
import { rateLimit } from "@/src/server/http/rateLimit";
import { assertSameOrigin, readBody } from "@/src/server/http/request";
import { handle, json } from "@/src/server/http/respond";
import { deleteMine, updateMine } from "@/src/server/services/personal-lookbook.service";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export function PATCH(req: Request, { params }: Context) {
  return handle("Could not update the Lookbook", async () => {
    assertSameOrigin(req);
    const email = requireUser(req);
    rateLimit(`lookbook:${email}`, 120, 60_000);
    return json({ success: true, data: await updateMine(email, (await params).id, await readBody(req)) });
  });
}

export function DELETE(req: Request, { params }: Context) {
  return handle("Could not delete the Lookbook", async () => {
    assertSameOrigin(req);
    const email = requireUser(req);
    rateLimit(`lookbook:${email}`, 60, 60_000);
    await deleteMine(email, (await params).id);
    return json({ success: true });
  });
}
