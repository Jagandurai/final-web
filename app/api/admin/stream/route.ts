import { requireStaff } from "@/src/server/auth/guards";
import { connectDB } from "@/src/server/db/mongodb";
import { Enquiry } from "@/src/server/models";
import { enquiryBus } from "@/src/server/services/enquiry-events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Live updates for the admin panel: the number of new enquiries, pushed whenever it may have changed. */
export async function GET(req: Request) {
  try {
    await requireStaff(req);
  } catch {
    return new Response("Unauthorized", { status: 401 });
  }
  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      const push = async (event: string) => {
        if (closed) return;
        try {
          await connectDB();
          const fresh = await Enquiry.countDocuments({ status: "new" });
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify({ new: fresh })}\n\n`));
        } catch {
          // The next event or heartbeat tries again.
        }
      };
      const onChange = () => void push("enquiry");
      enquiryBus.on("change", onChange);
      const beat = setInterval(() => !closed && controller.enqueue(encoder.encode(": keep-alive\n\n")), 25_000);
      cleanup = () => {
        closed = true;
        clearInterval(beat);
        enquiryBus.off("change", onChange);
      };
      req.signal.addEventListener("abort", () => { cleanup(); try { controller.close(); } catch {} });
      void push("count");
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" } });
}
