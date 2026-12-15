import { rateLimit } from "@/src/server/http/rateLimit";
import { assertSameOrigin, clientIp, readBody } from "@/src/server/http/request";
import { handle, json } from "@/src/server/http/respond";
import { sendBookingEmail } from "@/src/server/services/email.service";

export const runtime = "nodejs";

export function POST(req: Request) {
  return handle("Something went wrong while sending booking email", async () => {
    assertSameOrigin(req);
    rateLimit(`booking:${clientIp(req)}`, 5, 10 * 60_000);
    const data = await sendBookingEmail(await readBody(req));
    return json({ success: true, message: "Booking email sent successfully", data });
  });
}
