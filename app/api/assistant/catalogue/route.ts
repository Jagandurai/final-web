import { handle, json } from "@/src/server/http/respond";
import { catalogue, slotsFor } from "@/src/server/services/assistant-flow.service";
import { connectDB } from "@/src/server/db/mongodb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** ?date=yyyy-mm-dd returns the free times of that day instead. */
export function GET(req: Request) {
  return handle("The assistant is unavailable just now", async () => {
    await connectDB();
    const date = new URL(req.url).searchParams.get("date");
    return json({ success: true, data: date ? await slotsFor(date) : await catalogue() });
  });
}
