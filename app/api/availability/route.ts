import { handle, json } from "@/src/server/http/respond";
import { monthAvailability } from "@/src/server/services/availability.service";

export const runtime = "nodejs";

export function GET(req: Request) {
  return handle("Could not load availability", async () =>
    json({ success: true, data: await monthAvailability(new URL(req.url).searchParams.get("month") ?? "") }),
  );
}
