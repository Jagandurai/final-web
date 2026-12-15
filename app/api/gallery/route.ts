import { NextResponse } from "next/server";
import { handle, json } from "@/src/server/http/respond";
import { listImages, matchingIds } from "@/src/server/services/gallery.service";

export const runtime = "nodejs";

export function GET(req: Request) {
  return handle("Could not fetch images", async () => {
    const query = new URL(req.url).searchParams;
    if (query.get("idsOnly") === "1") return json({ success: true, data: await matchingIds(query) });
    const body = { success: true, ...(await listImages(query)) };
    // Public listings may be shared by the CDN for a short time. Anything tied to one visitor (favourites by id) stays uncached.
    if (query.has("ids")) return json(body);
    return NextResponse.json(body, { headers: { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=120" } });
  });
}
