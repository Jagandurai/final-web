import { json } from "@/src/server/http/respond";

function notFound(req: Request) {
  const path = new URL(req.url).pathname;
  return json({ success: false, error: "Route not found", path }, 404);
}

export { notFound as GET, notFound as POST, notFound as PUT, notFound as PATCH, notFound as DELETE };
