import { requireUser } from "@/src/server/auth/guards";
import { handle, json } from "@/src/server/http/respond";
import { listFavoriteIds } from "@/src/server/services/favorite.service";

export const runtime = "nodejs";

export function GET(req: Request) {
  return handle("Could not fetch favorites", async () =>
    json({ success: true, data: await listFavoriteIds(requireUser(req)) }),
  );
}
