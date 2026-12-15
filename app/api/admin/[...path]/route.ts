import { adminApi } from "@/src/server/admin/router";

export const runtime = "nodejs";
// AI article generation can take longer than the default.
export const maxDuration = 60;

const route = async (req: Request, { params }: { params: Promise<{ path: string[] }> }) =>
  adminApi(req, (await params).path);

export { route as GET, route as POST, route as PUT, route as PATCH, route as DELETE };
