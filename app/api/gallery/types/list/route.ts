import { handle, json } from "@/src/server/http/respond";
import { listTypes } from "@/src/server/services/gallery.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  return handle("Could not fetch types", async () =>
    json({ success: true, data: await listTypes() }),
  );
}
