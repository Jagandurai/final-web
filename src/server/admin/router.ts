import { revalidatePath } from "next/cache";
import { isValidObjectId } from "mongoose";
import { requireStaff } from "@/src/server/auth/guards";
import { connectDB } from "@/src/server/db/mongodb";
import { ApiError } from "@/src/server/http/errors";
import { assertSameOrigin, readBody } from "@/src/server/http/request";
import { handle, json } from "@/src/server/http/respond";
import { Activity } from "@/src/server/models";
import { AllowedUser } from "@/src/server/models/AllowedUser";
import * as albums from "@/src/server/services/album.service";
import { aiStatus } from "@/src/server/services/groq";
import * as categories from "@/src/server/services/category.service";
import { signUpload, uploadFolder } from "@/src/server/services/cloudinary";
import * as collections from "@/src/server/services/collection.service";
import * as enquiries from "@/src/server/services/enquiry.service";
import { retryEmails } from "@/src/server/services/assistant-flow.service";
import * as images from "@/src/server/services/image-admin.service";
import { assist } from "@/src/server/services/assistant.service";
import { ensureQuestion } from "@/src/server/services/dimension.service";
import { aiMetadataStatus, applyMetadata, suggestMetadata } from "@/src/server/services/metadata.service";
import { catalogHistory, redoCatalogChange, undoCatalogChange } from "@/src/server/services/catalog-history.service";
import { lastChange, lastUndone, redoChange, undoChange } from "@/src/server/services/organise.service";
import { createSuggestions, readiness } from "@/src/server/services/readiness.service";
import { readSettings, saveSettings } from "@/src/server/services/settings.service";
import { analytics, dailyViews, dashboard } from "@/src/server/services/stats.service";
import { rateLimit } from "@/src/server/http/rateLimit";
import * as blog from "@/src/server/services/blog.service";
import * as blogAi from "@/src/server/services/blog-ai.service";

type Context = {
  id: string;
  body: Record<string, unknown>;
  query: URLSearchParams;
  email: string;
  role: "admin" | "editor";
};
type Handler = (context: Context) => unknown;
/** `true` marks a route that only the `admin` role may use. */
type Route = [method: string, path: string, run: Handler, adminOnly?: boolean];

async function saveUser(id: string | null, body: Record<string, unknown>, self: string) {
  await connectDB();
  const existing = id ? await AllowedUser.findById(id) : null;
  if (id && !existing) throw new ApiError(404, "Account not found");
  const user = existing ?? new AllowedUser({ email: String(body.email ?? "").trim().toLowerCase() });
  if ("name" in body) user.name = String(body.name).slice(0, 80);
  if ("role" in body) user.role = body.role === "admin" ? "admin" : "editor";
  if ("isActive" in body) user.isActive = Boolean(body.isActive);
  if (user.email === self && (user.role !== "admin" || !user.isActive)) {
    throw new ApiError(400, "You cannot remove your own administrator access");
  }
  try {
    await user.save();
  } catch (error) {
    if ((error as { code?: number }).code === 11000) throw new ApiError(409, "That account already exists");
    if ((error as Error).name === "ValidationError") throw new ApiError(400, "Enter a valid email address");
    throw error;
  }
  return user;
}

/** A category or tag that answers a new kind of question brings its question with it. */
async function mapped<T extends { dimension?: string | null } | null>(saved: Promise<T>) {
  const item = await saved;
  await ensureQuestion(item?.dimension ?? "");
  return item;
}

/** AI calls cost money and time: a per-person limit keeps a stuck button from running up the bill. */
const ai = (email: string, run: () => unknown) => {
  rateLimit(`blogai:${email}`, 30, 10 * 60_000);
  return run();
};

const ACTIVITY_PAGE = 20;
const ACTIVITY_DAYS = 90;

/** One page of the activity log, newest first. Entries older than three months are deleted. */
async function listActivity(page: number) {
  await connectDB();
  await Activity.deleteMany({ at: { $lt: new Date(Date.now() - ACTIVITY_DAYS * 86400000) } });
  const total = await Activity.countDocuments();
  const pages = Math.max(1, Math.ceil(total / ACTIVITY_PAGE));
  const current = Math.min(Math.max(1, page), pages);
  const items = await Activity.find().sort({ at: -1 }).skip((current - 1) * ACTIVITY_PAGE).limit(ACTIVITY_PAGE);
  return { items, total, pages, page: current };
}

const routes: Route[] = [
  ["GET", "me", ({ email, role }) => ({ email, role })],
  ["GET", "dashboard", () => dashboard()],
  ["GET", "dashboard/views", ({ query }) => dailyViews(query.get("from"), query.get("to"))],
  ["GET", "analytics", ({ query }) => analytics(query.get("from"), query.get("to"))],

  ["GET", "categories", () => categories.adminCategories()],
  ["POST", "categories", ({ body }) => mapped(categories.saveCategory(null, body))],
  ["PUT", "categories/order", ({ body }) => categories.reorderCategories(body.ids)],
  ["PATCH", "categories/:id", ({ id, body }) => mapped(categories.saveCategory(id, body))],
  ["DELETE", "categories/:id", ({ id, query }) => categories.deleteCategory(id, query.get("moveTo") || undefined)],

  ["GET", "tags", () => categories.listTags()],
  ["POST", "tags", ({ body }) => mapped(categories.saveTag(null, body.name, body.dimension, body.category ?? ""))],
  ["PATCH", "tags/:id", ({ id, body }) => mapped(categories.saveTag(id, body.name, body.dimension, body.category))],
  ["DELETE", "tags/:id", ({ id }) => categories.deleteTag(id)],
  ["GET", "catalog/history", () => catalogHistory()],
  ["POST", "catalog/undo/:id", ({ id }) => undoCatalogChange(id)],
  ["POST", "catalog/redo/:id", ({ id }) => redoCatalogChange(id)],

  ["GET", "images", ({ query }) => images.listAdminImages(query)],
  ["POST", "images", ({ body, email }) => images.registerImage(body, email)],
  ["POST", "images/sign", ({ body }) => signUpload(body.name)],
  ["POST", "images/duplicates", ({ body }) => images.duplicateHashes(body.hashes)],
  ["GET", "images/metadata/status", () => aiMetadataStatus()],
  ["POST", "images/metadata/suggest", ({ body }) => suggestMetadata(body)],
  ["POST", "images/metadata/apply", ({ body, email }) => applyMetadata(body, email)],
  ["POST", "images/bulk", ({ body, role, email }) => images.bulkImages(body, role, email)],
  ["GET", "images/undo", () => lastChange()],
  ["POST", "images/undo/:id", ({ id }) => undoChange(id)],
  ["GET", "images/redo", () => lastUndone()],
  ["POST", "images/redo/:id", ({ id }) => redoChange(id)],
  ["PUT", "images/order", ({ body }) => images.reorderImages(body.ids)],
  ["GET", "images/:id", ({ id }) => images.getAdminImage(id)],
  ["PATCH", "images/:id", ({ id, body }) => images.updateImage(id, body)],

  ["GET", "albums", () => albums.listAlbums()],
  ["POST", "albums", ({ body }) => albums.saveAlbum(null, body)],
  ["PATCH", "albums/:id", ({ id, body }) => albums.saveAlbum(id, body)],
  ["DELETE", "albums/:id", ({ id }) => albums.deleteAlbum(id)],

  ["GET", "transformations", () => albums.listTransformations()],
  ["POST", "transformations", ({ body }) => albums.saveTransformation(null, body)],
  ["PUT", "transformations/order", ({ body }) => albums.reorderTransformations(body.ids)],
  ["PATCH", "transformations/:id", ({ id, body }) => albums.saveTransformation(id, body)],
  ["DELETE", "transformations/:id", ({ id }) => albums.deleteTransformation(id)],

  ["GET", "assistant/status", () => aiStatus()],
  ["GET", "assistant/readiness", () => readiness()],
  ["POST", "assistant/suggestions", ({ body }) => createSuggestions(body), true],
  ["POST", "assistant/preview", ({ body }) => assist(only(body, ["message", "answers", "skipped", "eventDate", "showResults"]), body.assistant ?? {}), true],
  ["PATCH", "settings/assistant", ({ body }) => saveSettings(only(body, ["assistant"])), true],
  ["PATCH", "settings/availability", ({ body }) => saveSettings(only(body, ["availability"]))],

  ["GET", "collections", ({ query }) => collections.listCollections(query.get("kind"))],
  ["POST", "collections", ({ body }) => collections.saveCollection(null, body)],
  ["PATCH", "collections/:id", ({ id, body }) => collections.saveCollection(id, body)],
  ["DELETE", "collections/:id", ({ id }) => collections.deleteCollection(id)],

  ["GET", "enquiries", async ({ query }) => {
    const list = await enquiries.listEnquiries(query);
    // Opening the appointments screen also retries any owner email that failed.
    retryEmails().catch((error) => console.error("Email retry failed:", error));
    return list;
  }],
  ["PATCH", "enquiries/:id", ({ id, body }) => enquiries.updateEnquiry(id, body)],
  ["DELETE", "enquiries/:id", ({ id }) => enquiries.deleteEnquiry(id)],

  ["GET", "settings", async () => ({ settings: await readSettings(), uploadFolder: uploadFolder() })],
  // Business details, gallery preferences and messages are administrator settings.
  ["PATCH", "settings/site", ({ body }) => saveSettings(only(body, ["business", "gallery", "messages"])), true],
  ["PATCH", "settings/content", ({ body }) => saveSettings(only(body, ["content", "policies"]))],
  ["PATCH", "settings/seo", ({ body }) => saveSettings(only(body, ["seo"]))],

  ["GET", "blog/settings", () => blog.readBlogSettings()],
  ["PATCH", "blog/settings", ({ body }) => blog.saveBlogSettings(body)],
  ["GET", "blog/context", () => blogAi.blogContext()],
  ["GET", "blog/posts", ({ query }) => blog.listPosts(query)],
  ["POST", "blog/posts", ({ body, email }) => blog.savePost(null, body, email)],
  ["GET", "blog/posts/:id", ({ id }) => blog.getPost(id)],
  ["PATCH", "blog/posts/:id", ({ id, body, email }) => blog.savePost(id, body, email)],
  ["DELETE", "blog/posts/:id", ({ id }) => blog.deletePost(id)],
  ["POST", "blog/posts/:id/duplicate", ({ id, email }) => blog.duplicatePost(id, email)],
  ["POST", "blog/posts/:id/status", ({ id, body }) => blog.setStatus(id, body)],
  ["POST", "blog/ai/generate", ({ body, email }) => ai(email, () => blogAi.generateBlog(body))],
  ["POST", "blog/ai/rewrite", ({ body, email }) => ai(email, () => blogAi.rewriteText(body))],
  ["POST", "blog/ai/image-prompt", ({ body, email }) => ai(email, () => blogAi.imagePrompt(body))],
  ["POST", "blog/ai/seo", ({ body, email }) => ai(email, () => blogAi.seoSuggest(body))],
  ["POST", "blog/ai/gbp", ({ body, email }) => ai(email, () => blogAi.gbpPost(body))],
  ["POST", "blog/sanitize", ({ body }) => ({ html: blog.cleanArticle(body.html) })],
  ["POST", "blog/assets/discard", ({ body }) => blog.discardAssets(body.publicIds)],

  ["GET", "users", () => connectDB().then(() => AllowedUser.find().sort({ email: 1 })), true],
  ["POST", "users", ({ body, email }) => saveUser(null, body, email), true],
  ["PATCH", "users/:id", ({ id, body, email }) => saveUser(id, body, email), true],
  ["GET", "activity", ({ query }) => listActivity(Number(query.get("page")) || 1), true],
];

function only(body: Record<string, unknown>, keys: string[]) {
  return Object.fromEntries(Object.entries(body).filter(([key]) => keys.includes(key)));
}

/** Requests that change nothing worth recording or re-rendering. */
const QUIET = ["images/sign", "images/duplicates", "images/metadata/suggest", "blog/ai/generate", "blog/ai/rewrite", "blog/ai/image-prompt", "blog/ai/seo", "blog/ai/gbp", "blog/sanitize", "blog/assets/discard"];

export function adminApi(req: Request, segments: string[]) {
  return handle("Request failed", async () => {
    const write = req.method !== "GET";
    if (write) assertSameOrigin(req);
    const staff = await requireStaff(req);

    let id = "";
    const route = routes.find(([method, pattern]) => {
      const parts = pattern.split("/");
      if (method !== req.method || parts.length !== segments.length) return false;
      return parts.every((part, i) => {
        if (part !== ":id") return part === segments[i];
        id = segments[i];
        return isValidObjectId(id);
      });
    });
    if (!route) throw new ApiError(404, "Route not found");
    const [, pattern, run, adminOnly] = route;
    if (adminOnly && staff.role !== "admin") throw new ApiError(403, "Administrator access required");

    const data = await run({
      id,
      body: write && req.method !== "DELETE" ? await readBody(req) : {},
      query: new URL(req.url).searchParams,
      email: staff.email,
      role: staff.role,
    });

    if (write && !QUIET.includes(pattern)) {
      await Activity.create({ email: staff.email, action: `${req.method} ${segments.join("/")}` });
      try {
        revalidatePath("/", "layout"); // public pages pick the change up without a redeploy
      } catch {
        // Outside a Next.js request (tests) there is no cache to clear.
      }
    }
    return json({ success: true, data: data ?? null });
  });
}
