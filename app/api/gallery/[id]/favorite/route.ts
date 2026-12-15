import { requireUser } from "@/src/server/auth/guards";
import { assertSameOrigin } from "@/src/server/http/request";
import { rateLimit } from "@/src/server/http/rateLimit";
import { handle, json } from "@/src/server/http/respond";
import { addFavorite, removeFavorite } from "@/src/server/services/favorite.service";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export function POST(req: Request, { params }: Context) {
  return handle("Failed to add favourite", async () => {
    assertSameOrigin(req);
    const email = requireUser(req);
    rateLimit(`favorite:${email}`, 60, 60_000);
    const { id } = await params;
    await addFavorite(email, id);
    return json({ success: true, message: "Image added to favourites", data: { imageId: id } }, 201);
  });
}

export function DELETE(req: Request, { params }: Context) {
  return handle("Failed to remove favourite", async () => {
    assertSameOrigin(req);
    const email = requireUser(req);
    rateLimit(`favorite:${email}`, 60, 60_000);
    const { id } = await params;
    await removeFavorite(email, id);
    return json({ success: true, message: "Image removed from favourites", data: { imageId: id } });
  });
}
