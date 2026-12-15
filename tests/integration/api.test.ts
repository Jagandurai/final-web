import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// No real uploads or emails are ever made.
const cloud = vi.hoisted(() => ({ verify: vi.fn(), destroy: vi.fn() }));
const mail = vi.hoisted(() => vi.fn());
vi.mock("@/src/server/services/cloudinary", () => ({
  verifyUpload: cloud.verify,
  signUpload: () => ({ url: "https://upload.test", fields: {} }),
  uploadFolder: () => "nonprod/gallery",
  destroyAsset: cloud.destroy,
}));
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: mail };
  },
}));

import * as google from "@/app/api/auth/google/route";
import * as logout from "@/app/api/auth/logout/route";
import * as me from "@/app/api/auth/me/route";
import * as booking from "@/app/api/email/booking/route";
import * as contact from "@/app/api/email/contact/route";
import * as favorite from "@/app/api/gallery/[id]/favorite/route";
import * as byId from "@/app/api/gallery/[id]/route";
import * as favorites from "@/app/api/gallery/favorites/route";
import * as gallery from "@/app/api/gallery/route";
import * as types from "@/app/api/gallery/types/list/route";
import * as adminRoute from "@/app/api/admin/[...path]/route";
import * as shareRoute from "@/app/api/share/route";
import * as events from "@/app/api/events/route";
import { Category, Collection, Enquiry, Setting, Stat, Tag } from "@/src/server/models";
import { openCollection } from "@/src/server/services/collection.service";
import { publicCategories } from "@/src/server/services/category.service";
import sitemap from "@/app/sitemap";
import { migrateCategories } from "@/scripts/lib/migrate";
import { createSessionToken } from "@/src/server/auth/session";
import { AllowedUser } from "@/src/server/models/AllowedUser";
import { Favorite } from "@/src/server/models/Favorite";
import { Image } from "@/src/server/models/Image";

let server: MongoMemoryServer;
const ADMIN = "admin@example.com";
const EDITOR = "editor@example.com";
const USER = "user@example.com";

type Options = { method?: string; as?: string; body?: unknown; headers?: Record<string, string> };
function request(path: string, { method = "GET", as, body, headers = {} }: Options = {}) {
  const isForm = body instanceof FormData;
  return new Request(`http://site.test${path}`, {
    method,
    headers: {
      host: "site.test",
      ...(as && { cookie: `ll_session=${createSessionToken(as)}` }),
      ...(body && !isForm ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: body ? (isForm ? body : typeof body === "string" ? body : JSON.stringify(body)) : undefined,
  });
}
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const read = async (res: Response) => ({ status: res.status, body: await res.json(), res });
/** Calls the admin API the way the panel does. */
const admin = async (method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", path: string, body?: unknown, as: string | undefined = ADMIN) => {
  const url = new URL(path, "http://site.test/api/admin/");
  const segments = url.pathname.replace("/api/admin/", "").split("/");
  return read(await adminRoute[method](request(url.pathname + url.search, { method, as, body }), { params: Promise.resolve({ path: segments }) }));
};

beforeAll(async () => {
  server = await MongoMemoryServer.create();
  process.env.MONGO_URI = server.getUri("test");
  process.env.SESSION_SECRET = "integration-test-secret-integration-123456";
  process.env.RESEND_API_KEY = "re_test";
  process.env.EMAIL_TEST_RECIPIENT = "qa@example.com";
  process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID = "my-client";
});

afterAll(async () => {
  await mongoose.disconnect();
  await server.stop();
});

let ids: string[];
beforeEach(async () => {
  const { connectDB } = await import("@/src/server/db/mongodb");
  await connectDB();
  await Promise.all([Image.init(), Favorite.init(), AllowedUser.init(), Category.init(), Tag.init(), Collection.init(), Stat.init()]);
  await Promise.all([Category, Tag, Collection, Enquiry, Setting, Stat].map((m) => (m as typeof Category).deleteMany({})));
  await Promise.all([Image.deleteMany({}), Favorite.deleteMany({}), AllowedUser.deleteMany({})]);
  await AllowedUser.create([
    { email: ADMIN, role: "admin" },
    { email: EDITOR, role: "editor" },
    { email: "gone@example.com", role: "admin", isActive: false },
  ]);
  const images = [];
  for (let i = 0; i < 5; i++) {
    images.push(
      await Image.create({
        image_url: `https://res.cloudinary.com/x/image/upload/v1/gallery/i${i}.jpg`,
        public_id: `gallery/i${i}`,
        type: i < 3 ? "makeup" : "hairstyle",
      }),
    );
  }
  ids = images.map((image) => image.id);
  cloud.verify.mockReset().mockReturnValue({ image_url: "https://res.cloudinary.com/x/image/upload/v1/nonprod/gallery/new.jpg", public_id: "nonprod/gallery/new" });
  cloud.destroy.mockReset().mockResolvedValue({ result: "ok" });
  mail.mockReset().mockResolvedValue({ data: { id: "mail-1" }, error: null });
});

describe("gallery reads", () => {
  it("paginates, filters and sorts", async () => {
    const { body } = await read(await gallery.GET(request("/api/gallery?limit=2&page=2")));
    expect(body.pagination).toEqual({ page: 2, limit: 2, total: 5, pages: 3, hasNextPage: true, hasPrevPage: true });
    expect(body.data[0]).toHaveProperty("id");
    expect(body.data[0]).not.toHaveProperty("_id");
    const filtered = await read(await gallery.GET(request("/api/gallery?type=hairstyle&sort=oldest")));
    expect(filtered.body.data.map((i: { id: string }) => i.id)).toEqual([ids[3], ids[4]]);
  });
  it("is not injectable through the query string", async () => {
    const { status, body } = await read(await gallery.GET(request("/api/gallery?type[$ne]=x")));
    expect(status).toBe(200);
    expect(body.data.length).toBe(5);
  });
  it("lists types and single images", async () => {
    expect((await read(await types.GET())).body.data.sort()).toEqual(["hairstyle", "makeup"]);
    expect((await read(await byId.GET(request("/x"), ctx(ids[0])))).body.data.id).toBe(ids[0]);
    expect((await byId.GET(request("/x"), ctx("bad"))).status).toBe(400);
    expect((await byId.GET(request("/x"), ctx("0".repeat(24)))).status).toBe(404);
  });
});

describe("favourites", () => {
  const add = (as?: string, headers = {}) =>
    favorite.POST(request("/x", { method: "POST", as, headers }), ctx(ids[0]));

  it("requires a signed session; the old email header is ignored", async () => {
    expect((await add(undefined, { "x-user-email": ADMIN })).status).toBe(401);
  });
  it("adds, rejects duplicates, lists per user and removes", async () => {
    expect((await add(USER)).status).toBe(201);
    expect((await add(USER)).status).toBe(409);
    const mine = await read(await favorites.GET(request("/x", { as: USER })));
    expect(mine.body.data).toEqual([ids[0]]);
    expect((await read(await favorites.GET(request("/x", { as: ADMIN })))).body.data).toEqual([]);
    const remove = () => favorite.DELETE(request("/x", { method: "DELETE", as: USER }), ctx(ids[0]));
    expect((await remove()).status).toBe(200);
    expect((await remove()).status).toBe(404);
  });
});

describe("admin authorisation", () => {
  it.each([
    ["anonymous", null, 401],
    ["normal user", USER, 403],
    ["deactivated admin", "gone@example.com", 403],
  ])("blocks %s from reads and writes", async (_n, as, status) => {
    const who = as ?? "";
    const call = (method: "GET" | "POST" | "PATCH", path: string, body?: unknown) =>
      admin(method, path, body, who || undefined);
    const results = as === null
      ? [
          await read(await adminRoute.GET(request("/api/admin/images"), { params: Promise.resolve({ path: ["images"] }) })),
          await read(await adminRoute.POST(request("/api/admin/images/bulk", { method: "POST", body: { ids, action: "delete" } }), { params: Promise.resolve({ path: ["images", "bulk"] }) })),
        ]
      : [await call("GET", "images"), await call("POST", "images/bulk", { ids, action: "delete" })];
    expect(results.map((r) => r.status)).toEqual([status, status]);
    expect(await Image.countDocuments({ deletedAt: null })).toBe(5);
  });

  it("blocks cross-origin writes and stale admin sessions", async () => {
    const context = { params: Promise.resolve({ path: ["tags"] }) };
    const cross = await adminRoute.POST(request("/api/admin/tags", { method: "POST", as: ADMIN, body: { name: "x" }, headers: { origin: "https://evil.test" } }), context);
    expect(cross.status).toBe(403);
    // Signed in eight days ago: the customer cookie is still valid, admin access is not.
    const old = createSessionToken(ADMIN, 22 * 86400);
    const stale = await adminRoute.GET(request("/api/admin/tags", { headers: { cookie: `ll_session=${old}` } }), context);
    expect(stale.status).toBe(401);
    expect(await Tag.countDocuments()).toBe(0);
  });

  it("keeps settings, accounts and permanent deletion for administrators", async () => {
    expect((await admin("PATCH", "settings/site", { business: { name: "X" } }, EDITOR)).status).toBe(403);
    expect((await admin("GET", "users", undefined, EDITOR)).status).toBe(403);
    expect((await admin("POST", "images/bulk", { ids, action: "purge" }, EDITOR)).status).toBe(403);
    const me = await admin("GET", "users");
    const self = me.body.data.find((u: { email: string }) => u.email === ADMIN);
    expect((await admin("PATCH", `users/${self.id}`, { isActive: false })).status).toBe(400);
  });
});

describe("dynamic categories", () => {
  const create = async (body: object) => (await admin("POST", "categories", body)).body.data;

  it("appears publicly once published, and follows renames", async () => {
    const parent = await create({ name: "Makeup", published: true });
    const child = await create({ name: "Baby Shower Makeup", parent: parent.id, published: false });
    expect(child.slug).toBe("baby-shower-makeup");
    await admin("POST", "images/bulk", { ids: ids.slice(0, 2), action: "addCategory", value: child.id });
    expect((await publicCategories(false)).map((c) => c.slug)).toEqual([]);

    await admin("PATCH", `categories/${child.id}`, { published: true });
    expect((await publicCategories(false)).map((c) => [c.slug, c.count])).toEqual([["makeup", 2], ["baby-shower-makeup", 2]]);
    const byParent = await read(await gallery.GET(request("/api/gallery?category=makeup")));
    expect(byParent.body.pagination.total).toBe(2);
    expect((await sitemap()).map((e) => e.url)).toContain("https://www.lovelylooks.in/gallery/baby-shower-makeup");

    await admin("PATCH", `categories/${child.id}`, { slug: "baby-shower" });
    expect((await Category.findById(child.id))!.previousSlugs).toEqual(["baby-shower-makeup"]);
  });

  it("rejects duplicate slugs and circular parents, and never deletes images", async () => {
    const a = await create({ name: "A", published: true });
    const b = await create({ name: "B", parent: a.id, published: true });
    expect((await admin("POST", "categories", { name: "a" })).status).toBe(409);
    expect((await admin("PATCH", `categories/${a.id}`, { parent: b.id })).status).toBe(400);
    await admin("POST", "images/bulk", { ids: [ids[0]], action: "addCategory", value: b.id });
    expect((await admin("DELETE", `categories/${b.id}?moveTo=${a.id}`)).status).toBe(200);
    expect((await Image.findById(ids[0]))!.categories!.map(String)).toEqual([a.id]);
    await admin("DELETE", `categories/${a.id}`);
    expect(await Image.countDocuments()).toBe(5);
  });
});

describe("category migration", () => {
  it("previews without writing, then maps types once", async () => {
    expect(await migrateCategories(false)).toEqual([
      { type: "makeup", images: 3, createsCategory: true },
      { type: "hairstyle", images: 2, createsCategory: true },
    ]);
    expect(await Category.countDocuments()).toBe(0);
    await migrateCategories(true);
    expect((await migrateCategories(true)).map((p) => p.images)).toEqual([0, 0]);
    expect((await publicCategories(false)).map((c) => [c.slug, c.count])).toEqual([["makeup", 3], ["hairstyle", 2]]);
    expect(await Image.countDocuments()).toBe(5);
  });
});

describe("image management", () => {
  it("registers uploads with categories and finds duplicates", async () => {
    const category = (await admin("POST", "categories", { name: "Hairstyle" })).body.data;
    const hash = "a".repeat(64);
    expect((await admin("POST", "images", { upload: {}, hash })).status).toBe(400);
    const saved = await admin("POST", "images", { upload: {}, hash, categories: [category.id] }, EDITOR);
    expect(saved.body.data).toMatchObject({ type: "hairstyle", uploaded_by: EDITOR, published: true });
    expect((await admin("POST", "images/duplicates", { hashes: [hash] })).body.data).toEqual([hash]);
    expect((await admin("POST", "images", { upload: {}, hash, categories: [category.id] })).status).toBe(409);
  });

  it("hides unpublished and deleted images everywhere public, then restores and purges", async () => {
    const token = (await read(await shareRoute.POST(request("/x", { method: "POST", body: { imageIds: ids.slice(0, 3) } })))).body.data.token;
    expect((await openCollection(token))!.images.map((i) => i.id)).toEqual(ids.slice(0, 3));

    await admin("POST", "images/bulk", { ids: [ids[0]], action: "delete" });
    await admin("PATCH", `images/${ids[1]}`, { published: false });
    expect((await openCollection(token))!.images.map((i) => i.id)).toEqual([ids[2]]);
    expect((await byId.GET(request("/x"), ctx(ids[0]))).status).toBe(404);
    expect((await read(await gallery.GET(request("/api/gallery")))).body.pagination.total).toBe(3);
    expect(cloud.destroy).not.toHaveBeenCalled();

    // Purge only touches the recycle bin.
    await admin("POST", "images/bulk", { ids: [ids[0], ids[2]], action: "purge" });
    expect(cloud.destroy.mock.calls).toEqual([["gallery/i0"]]);
    expect(await Image.countDocuments()).toBe(4);
  });

  it("keeps the record when Cloudinary deletion fails", async () => {
    cloud.destroy.mockRejectedValue(new Error("down"));
    await admin("POST", "images/bulk", { ids: [ids[0]], action: "delete" });
    expect((await admin("POST", "images/bulk", { ids: [ids[0]], action: "purge" })).status).toBe(502);
    expect(await Image.countDocuments()).toBe(5);
    expect((await admin("POST", "images/bulk", { ids: [ids[0]], action: "restore" })).status).toBe(200);
    expect((await byId.GET(request("/x"), ctx(ids[0]))).status).toBe(200);
  });
});

describe("collections, settings and events", () => {
  it("reuses a share link and respects expiry without exposing private fields", async () => {
    const post = async () => (await read(await shareRoute.POST(request("/x", { method: "POST", body: { imageIds: [ids[1], ids[0]] } })))).body.data.token;
    expect(await post()).toBe(await post());
    const made = (await admin("POST", "collections", { name: "Bride", customerRef: "secret-ref", imageIds: ids })).body.data;
    expect(JSON.stringify(await openCollection(made.token))).not.toContain("secret-ref");
    await admin("PATCH", `collections/${made.id}`, { expiresAt: "2000-01-01" });
    expect(await openCollection(made.token)).toBeNull();
  });

  it("validates settings and counts only known events", async () => {
    expect((await admin("PATCH", "settings/site", { business: { facebook: "javascript:alert(1)" } })).status).toBe(400);
    expect((await admin("PATCH", "settings/site", { business: { phone: "123", extra: "no" } })).status).toBe(200);
    const stored = (await admin("GET", "settings")).body.data.settings.business;
    expect(stored).toMatchObject({ phone: "123", name: "Lovely Looks" });
    expect(stored).not.toHaveProperty("extra");

    const track = (type: string) => events.POST(request("/x", { method: "POST", body: { type } }));
    expect((await track("gallery_view")).status).toBe(200);
    expect((await track("made_up")).status).toBe(400);
    expect((await admin("GET", "dashboard")).body.data).toMatchObject({ images: 5, views: 1 });
  });
});

describe("sign-in", () => {
  it("issues an httpOnly cookie that /me accepts, and logout clears it", async () => {
    vi.stubGlobal("fetch", async () => ({
      ok: true,
      json: async () => ({ aud: "my-client", email: ADMIN, email_verified: "true" }),
    }));
    const signedIn = await read(
      await google.POST(request("/x", { method: "POST", body: { accessToken: "t" } })),
    );
    vi.unstubAllGlobals();
    expect(signedIn.body.data).toEqual({ email: ADMIN, isAllowed: true });
    const cookie = signedIn.res.headers.get("set-cookie")!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=lax/i);

    const session = await read(await me.GET(request("/x", { headers: { cookie: cookie.split(";")[0] } })));
    expect(session.body.data).toEqual({ email: ADMIN, isAdmin: true, role: "admin" });
    const out = await logout.POST(request("/x", { method: "POST" }));
    expect(out.headers.get("set-cookie")).toMatch(/ll_session=;.*Max-Age=0/i);
    expect((await me.GET(request("/x"))).status).toBe(401);
  });
});

describe("privacy and consistency", () => {
  it("never exposes uploader addresses on public reads", async () => {
    await Image.updateMany({}, { uploaded_by: ADMIN });
    const list = await (await gallery.GET(request("/api/gallery"))).text();
    const one = await (await byId.GET(request("/x"), ctx(ids[0]))).text();
    expect(list + one).not.toContain(ADMIN);
  });
  it("ignores identity claimed in headers and rejects bad cookies", async () => {
    const context = { params: Promise.resolve({ path: ["images"] }) };
    const spoof = await adminRoute.GET(request(`/api/admin/images?email=${ADMIN}`, { headers: { "x-user-email": ADMIN, "x-user-role": "admin" } }), context);
    expect(spoof.status).toBe(401);
    for (const token of [createSessionToken(ADMIN, -5), createSessionToken(ADMIN) + "x"]) {
      const res = await adminRoute.GET(request("/api/admin/images", { headers: { cookie: `ll_session=${token}` } }), context);
      expect(res.status).toBe(401);
    }
  });
  it("removes access as soon as a staff record is deactivated", async () => {
    await AllowedUser.updateOne({ email: ADMIN }, { isActive: false });
    expect((await admin("GET", "images")).status).toBe(403);
  });
  it("rate limits favourite changes per user", async () => {
    let status = 0;
    for (let i = 0; i < 61; i++) {
      status = (await favorite.POST(request("/x", { method: "POST", as: "busy@example.com" }), ctx(ids[0]))).status;
    }
    expect(status).toBe(429);
  });
});

describe("email", () => {
  const post = (route: typeof booking, body: unknown, ip: string) =>
    route.POST(request("/x", { method: "POST", body, headers: { "x-real-ip": ip } }));
  const order = { firstName: "<b>A</b>", phoneNumber: "9999999999", date: "2030-01-01", serviceName: "Makeup" };

  it("validates formats and silently drops bots", async () => {
    expect((await post(booking, { ...order, phoneNumber: "12" }, "a")).status).toBe(400);
    expect((await post(booking, { ...order, date: "soon" }, "b")).status).toBe(400);
    expect((await post(booking, { ...order, website: "http://spam" }, "c")).status).toBe(200);
    expect(mail).not.toHaveBeenCalled();
  });
  it("sends the same submission with the same idempotency key", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2030-01-01T10:01:00Z") });
    await post(booking, order, "d");
    await post(booking, order, "d");
    vi.useRealTimers();
    expect(mail.mock.calls[0][1].idempotencyKey).toBe(mail.mock.calls[1][1].idempotencyKey);
  });
  it("mails the business only in production and nobody without a test recipient", async () => {
    delete process.env.EMAIL_TEST_RECIPIENT;
    expect((await post(booking, order, "e")).status).toBe(200);
    expect(mail).not.toHaveBeenCalled();
    process.env.APP_ENV = "production";
    await post(booking, order, "f");
    expect(mail.mock.calls[0][0].to).toEqual(["lovelylooksv@gmail.com"]);
    process.env.APP_ENV = "test";
    process.env.EMAIL_TEST_RECIPIENT = "qa@example.com";
  });

  it("sends a booking once with escaped content", async () => {
    const { status, body } = await read(await post(booking, order, "1"));
    expect(status).toBe(200);
    expect(body).toEqual({ success: true, message: "Booking email sent successfully", data: { id: "mail-1" } });
    expect(mail).toHaveBeenCalledTimes(1);
    expect(mail.mock.calls[0][0]).toMatchObject({ to: ["qa@example.com"], subject: "New Booking Request - Makeup" });
    expect(mail.mock.calls[0][0].html).not.toContain("<b>");
  });
  it("sends a contact message and reports provider errors", async () => {
    const message = { name: "A", phone: "9999999999", subject: "S", message: "M" };
    expect((await post(contact, message, "2")).status).toBe(200);
    mail.mockResolvedValue({ data: null, error: { message: "quota" } });
    expect((await read(await post(contact, message, "2"))).body).toEqual({ success: false, error: "quota" });
  });
  it("stores one enquiry per submission, with the selected looks", async () => {
    await post(booking, { ...order, looks: [ids[0], "junk"] }, "e1");
    await post(booking, { ...order, looks: [ids[0], "junk"] }, "e1");
    const saved = await Enquiry.find();
    expect(saved).toHaveLength(1);
    expect(saved[0].looks.map(String)).toEqual([ids[0]]);
    expect(mail.mock.calls[0][0].html).toContain(`LL-${ids[0].slice(-6).toUpperCase()}`);
  });
  it("rejects missing fields and bad JSON without sending", async () => {
    expect((await read(await post(booking, {}, "3"))).body.error).toBe("Missing required fields");
    expect((await post(contact, "{oops", "3")).status).toBe(400);
    expect(mail).not.toHaveBeenCalled();
  });
  it("rate limits one address", async () => {
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await post(booking, order, "9")).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
  });
});
