import { handle, json } from "@/src/server/http/respond";
import { getImage } from "@/src/server/services/gallery.service";

export const runtime = "nodejs";

export function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Could not fetch image", async () =>
    json({ success: true, data: await getImage((await params).id) }),
  );
}
