import { NextResponse } from "next/server";
import { ApiError } from "./errors";

export const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Runs a handler body. ApiErrors become `{ success:false, error }`; anything else
 * is logged and answered with the route's generic message (no internals leaked).
 */
export async function handle(fallback: string, run: () => Promise<Response>) {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ApiError) {
      return json({ success: false, error: error.message }, error.status);
    }
    console.error(`${fallback}:`, error);
    return json({ success: false, error: fallback }, 500);
  }
}
