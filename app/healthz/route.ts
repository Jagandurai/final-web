import { json } from "@/src/server/http/respond";

export const dynamic = "force-dynamic";

export function GET() {
  return json({ ok: true, timestamp: new Date().toISOString(), environment: process.env.NODE_ENV });
}
