import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/server/services/cloudinary", () => ({
  verifyUpload: vi.fn(),
  signUpload: vi.fn(),
  uploadFolder: () => "nonprod/gallery",
  destroyAsset: vi.fn(),
}));

import * as adminRoute from "@/app/api/admin/[...path]/route";
import * as assistantRoute from "@/app/api/assistant/route";
import * as availabilityRoute from "@/app/api/availability/route";
import { createSessionToken } from "@/src/server/auth/session";
import { AllowedUser } from "@/src/server/models/AllowedUser";
import { Image } from "@/src/server/models/Image";
import { Album, Category, DayLoad, Enquiry, Setting, Stat, Tag, Transformation } from "@/src/server/models";
import { openAlbum, publicTransformations } from "@/src/server/services/album.service";
import { checkDate } from "@/src/server/services/availability.service";
import { listImages } from "@/src/server/services/gallery.service";
import { listAdminImages } from "@/src/server/services/image-admin.service";
import { readiness } from "@/src/server/services/readiness.service";
import { buildEnquiry } from "@/src/lib/enquiry";

let server: MongoMemoryServer;
const ADMIN = "admin@example.com";

beforeAll(async () => {
  server = await MongoMemoryServer.create();
  process.env.MONGO_URI = server.getUri("phase3");
  process.env.SESSION_SECRET = "integration-test-secret-integration-123456";
});
afterAll(async () => {
  await mongoose.disconnect();
  await server.stop();
});

let looks: string[];
let wedding: string;
let visitor = 0;

beforeEach(async () => {
  const { connectDB } = await import("@/src/server/db/mongodb");
  await connectDB();
  for (const model of [Album, Category, DayLoad, Enquiry, Setting, Stat, Tag, Transformation, Image, AllowedUser]) {
    await (model as typeof Category).deleteMany({});
  }
  await DayLoad.init();
  await AllowedUser.create({ email: ADMIN, role: "admin" });
  const category = (name: string, dimension: string, order: number) =>
    Category.create({ name, slug: name.toLowerCase().replaceAll(" ", "-"), dimension, order, published: true, enabled: true });
  const [makeup, hair, w, reception] = [
    await category("Makeup", "service", 0),
    await category("Hairstyle", "service", 1),
    await category("Wedding", "occasion", 2),
    await category("Reception", "occasion", 3),
  ];
  wedding = String(w._id);
  await category("Unused", "occasion", 4);
  await Tag.create({ name: "Traditional", slug: "traditional", dimension: "style" });
  await Tag.create({ name: "Modern", slug: "modern", dimension: "style" });
  const add = (n: number, categories: mongoose.Types.ObjectId[], tags: string[], published = true) =>
    Image.create({ image_url: `https://res.cloudinary.com/x/image/upload/v1/gallery/p${n}.jpg`, public_id: `gallery/p${n}`, type: "other", categories, tags, published });
  looks = [
    (await add(1, [makeup._id, w._id], ["traditional"])).id,
    (await add(2, [makeup._id, w._id], ["modern"])).id,
    (await add(3, [makeup._id, reception._id], ["modern"])).id,
    (await add(4, [hair._id, w._id], [])).id,
    (await add(5, [hair._id, w._id], [], false)).id,
  ];
  vi.stubEnv("GROQ_API_KEY", "");
  vi.stubEnv("GROQ_MODEL", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function ask(body: object) {
  const res = await assistantRoute.POST(
    new Request("http://site.test/api/assistant", {
      method: "POST",
      headers: { host: "site.test", "content-type": "application/json", "x-forwarded-for": `10.0.0.${++visitor}` },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, data: (await res.json()).data };
}
const values = (data: { question: { options: { value: string }[] } }) => data.question.options.map((o) => o.value).sort();

async function admin(method: "POST" | "PATCH" | "PUT", path: string, body: object, as: string | null = ADMIN) {
  const res = await adminRoute[method](
    new Request(`http://site.test/api/admin/${path}`, {
      method,
      headers: { host: "site.test", "content-type": "application/json", ...(as && { cookie: `ll_session=${createSessionToken(as)}` }) },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ path: path.split("/") }) },
  );
  return { status: res.status, body: await res.json() };
}

describe("guided assistant", () => {
  it("asks one question at a time with only options that have published photographs", async () => {
    const first = await ask({});
    expect(first.data.question.dimension).toBe("service");
    expect(values(first.data)).toEqual(["hairstyle", "makeup"]);
    const second = await ask({ answers: { service: ["makeup"] } });
    expect(second.data.question.dimension).toBe("occasion");
    expect(values(second.data)).toEqual(["reception", "wedding"]);
    // Only one occasion has hairstyle photographs and none has a style, so both are skipped.
    const hair = await ask({ answers: { service: ["hairstyle"] } });
    expect(hair.data.question).toBeNull();
    expect(hair.data.results).toMatchObject({ exact: true, total: 1, url: "/gallery?service=hairstyle", ids: [looks[3]] });
  });

  it("returns exact matches with a shareable gallery link, and labels related ones", async () => {
    const exact = await ask({ answers: { service: ["makeup"], occasion: ["wedding"], style: ["traditional"] } });
    expect(exact.data.results).toMatchObject({ exact: true, ids: [looks[0]] });
    const query = new URLSearchParams(exact.data.results.url.split("?")[1]);
    expect((await listImages(query)).data.map((i) => String(i.id))).toEqual([looks[0]]);

    const related = await ask({ answers: { service: ["hairstyle"], style: ["modern"] } });
    expect(related.data.results.exact).toBe(false);
    expect(related.data.results.message).toContain("No exact match");
    expect(related.data.results.ids).toEqual([looks[3]]);
  });

  it("picks up new published categories and ignores made-up values", async () => {
    const engagement = await Category.create({ name: "Engagement", slug: "engagement", dimension: "occasion", published: true, enabled: true });
    await Image.updateOne({ _id: looks[1] }, { $addToSet: { categories: engagement._id } });
    const reply = await ask({ answers: { service: ["makeup"], nonsense: ["x"], occasion: ["invented"] } });
    expect(values(reply.data)).toContain("engagement");
    expect(reply.data.answers).toEqual({ service: ["makeup"] });
  });

  it("understands typed text without AI", async () => {
    const reply = await ask({ message: "I want traditional wedding makeup" });
    expect(reply.data.answers).toEqual({ service: ["makeup"], occasion: ["wedding"], style: ["traditional"] });
    expect(reply.data.results.ids).toEqual([looks[0]]);
    expect((await ask({ message: "x".repeat(301) })).status).toBe(400);
  });

  it("uses validated Groq output, keeps contact details private, and falls back on failure", async () => {
    vi.stubEnv("GROQ_API_KEY", "test-key");
    vi.stubEnv("GROQ_MODEL", "test-model");
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({ choices: [{ message: { content: JSON.stringify({ intent: "find_looks", preferences: { occasion: ["reception"], service: ["spa"], $where: ["1"] }, eventDate: "soon" }) } }] }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const reply = await ask({ message: "function looks please, call 9876543210 or a@b.com" });
    expect(reply.data.answers).toEqual({ occasion: ["reception"] });
    expect(reply.data.eventDate).toBe("");
    const sent = String(fetchMock.mock.calls[0][1].body);
    expect(sent).not.toContain("9876543210");
    expect(sent).not.toContain("a@b.com");
    expect(JSON.stringify(reply.data)).not.toContain("test-key");

    fetchMock.mockReset().mockResolvedValue(new Response("limit", { status: 429 }));
    expect((await ask({ message: "bridal wedding" })).data.answers).toEqual({ occasion: ["wedding"] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fetchMock.mockReset().mockResolvedValue(Response.json({ choices: [{ message: { content: "not json" } }] }));
    expect((await ask({ message: "wedding" })).data.answers).toEqual({ occasion: ["wedding"] });
  });

  it("does not call AI for quick replies", async () => {
    vi.stubEnv("GROQ_API_KEY", "test-key");
    vi.stubEnv("GROQ_MODEL", "test-model");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await ask({ answers: { service: ["makeup"] } });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("availability", () => {
  const DATE = "2030-03-04"; // a Monday
  const enable = (extra: object = {}) => admin("PATCH", "settings/availability", { availability: { enabled: true, capacity: 1, ...extra } });
  const enquiry = (name: string, eventDate = DATE) => Enquiry.create({ kind: "booking", name, phone: "9999999999", eventDate, status: "new" });
  const confirm = (id: string) => admin("PATCH", `enquiries/${id}`, { status: "confirmed" });

  it("never lets simultaneous confirmations exceed capacity", async () => {
    await enable();
    const [a, b, c] = [await enquiry("A"), await enquiry("B"), await enquiry("C")];
    const results = await Promise.all([confirm(a.id), confirm(b.id), confirm(c.id)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    expect(await Enquiry.countDocuments({ status: "confirmed" })).toBe(1);
    expect((await checkDate(DATE))?.status).toBe("full");
    // Cancelling frees the place again.
    const winner = await Enquiry.findOne({ status: "confirmed" });
    await admin("PATCH", `enquiries/${winner!.id}`, { status: "cancelled" });
    expect((await checkDate(DATE))?.status).toBe("available");
  });

  it("reports blocked dates and publishes no customer details", async () => {
    await enable({ blocked: [{ from: DATE, to: "2030-03-06", note: "holiday" }] });
    await enquiry("Private Person", "2030-03-10");
    const res = await availabilityRoute.GET(new Request("http://site.test/api/availability?month=2030-03"));
    const text = await res.text();
    expect(text).not.toContain("Private");
    expect(text).not.toContain("9999999999");
    expect(text).not.toContain("holiday");
    const days = JSON.parse(text).data.days as { date: string; status: string }[];
    expect(days.find((d) => d.date === "2030-03-05")?.status).toBe("blocked");
    expect(days.find((d) => d.date === "2030-03-10")?.status).toBe("available");
    const reply = await ask({ message: "is 2030-03-05 available?" });
    expect(reply.data.notes.join()).toContain("currently unavailable");
  });

  it("promises nothing until the owner switches it on", async () => {
    expect(await checkDate(DATE)).toBeNull();
    expect((await ask({ message: "is 2030-03-05 available?" })).data.notes.join()).toContain("Please contact");
  });
});

describe("albums and before/after", () => {
  it("shows only published albums and their visible photographs", async () => {
    const made = await admin("POST", "albums", { name: "Bridal Story", imageIds: [looks[4], looks[1], looks[0]], coverId: looks[4] });
    expect(made.status).toBe(200);
    expect(await openAlbum("bridal-story")).toBeNull();
    const id = made.body.data._id ?? made.body.data.id;
    await admin("PATCH", `albums/${id}`, { published: true });
    const album = await openAlbum("bridal-story");
    expect(album?.images.map((i) => i.id)).toEqual([looks[1], looks[0]]);
    expect(album?.cover).toContain("p2.jpg");
    const reply = await ask({ answers: { occasion: ["wedding"] } });
    expect((reply.data.results?.albums ?? []).length + (reply.data.question ? 1 : 0)).toBe(1);
  });

  it("applies conditions to their own branch only, and previews unsaved settings", async () => {
    const question = (dimension: string, extra = {}) => ({ dimension, text: "", optional: true, multiple: true, enabled: true, showIfDimension: "", showIfValue: "", options: [], ...extra });
    const questions = [question("service"), question("style", { showIfDimension: "service", showIfValue: "makeup", options: [{ value: "modern", label: "Contemporary", hidden: false }] })];

    const draft = await admin("POST", "assistant/preview", { assistant: { questions }, answers: { service: ["makeup"] } });
    expect(draft.body.data.question).toMatchObject({ dimension: "style", options: [{ value: "modern", label: "Contemporary" }, { value: "traditional", label: "Traditional" }] });
    expect(await Stat.countDocuments()).toBe(0);
    expect((await admin("POST", "assistant/preview", { assistant: {} }, null)).status).toBe(401);

    await admin("PATCH", "settings/assistant", { assistant: { questions } });
    const hairOnly = await ask({ answers: { service: ["hairstyle"], style: ["modern"] } });
    expect(hairOnly.data.answers).toEqual({ service: ["hairstyle"] });
    const both = await ask({ answers: { service: ["makeup", "hairstyle"], style: ["modern"] } });
    expect(both.data.results.ids.sort()).toEqual([looks[1], looks[2], looks[3]].sort());
    const gallery = await listImages(new URLSearchParams(both.data.results.url.split("?")[1]));
    expect(gallery.data.map((i) => String(i.id)).sort()).toEqual(both.data.results.ids.sort());
    expect((await ask({ showResults: true })).data.results.total).toBe(4);
  });

  it("requires consent before publishing a comparison", async () => {
    const body = { beforeId: looks[0], afterId: looks[1], categories: [wedding], published: true };
    expect((await admin("POST", "transformations", body)).status).toBe(400);
    expect((await admin("POST", "transformations", { ...body, consent: true })).status).toBe(200);
    expect(await publicTransformations()).toHaveLength(1);
    await Image.updateOne({ _id: looks[0] }, { published: false });
    expect(await publicTransformations()).toHaveLength(0);
  });

  it("rejects anonymous administration", async () => {
    for (const path of ["albums", "transformations"]) expect((await admin("POST", path, { name: "x" }, null)).status).toBe(401);
    expect((await admin("PATCH", "settings/assistant", { assistant: { enabled: false } }, null)).status).toBe(401);
    expect((await admin("PATCH", "settings/availability", { availability: { enabled: true } }, null)).status).toBe(401);
  });
});

describe("WhatsApp message", () => {
  it("includes only what was provided", () => {
    const template = "Hello\nDate: {date}\nLink:\n{collectionUrl}";
    expect(buildEnquiry(template, {})).toBe("Hello\nLink:");
    const text = buildEnquiry(template, { collectionUrl: "https://x/c/1", count: 2 }, { name: "Asha" });
    expect(text).toContain("https://x/c/1");
    expect(text).toContain("Name: Asha");
    expect(text).toContain("Selected photos: 2");
    expect(text).not.toContain("Date");
  });
});

describe("bulk organisation", () => {
  it("adds without removing, undoes only its own change, and filters what is incomplete", async () => {
    await Tag.create({ name: "Bold", slug: "bold", dimension: "style" });
    const ids = [looks[0], looks[3]];
    const done = await admin("POST", "images/bulk", { ids, action: "organise", addTags: ["bold", "traditional"] });
    expect(done.body.data.changed).toBe(2);
    expect((await Image.findById(looks[0]).lean())!.tags).toEqual(["traditional", "bold"]);
    await Image.updateOne({ _id: looks[3] }, { $addToSet: { tags: "modern" } }); // a later edit
    expect((await admin("POST", `images/undo/${done.body.data.undoId}`, {})).status).toBe(200);
    expect((await Image.findById(looks[0]).lean())!.tags).toEqual(["traditional"]);
    expect((await Image.findById(looks[3]).lean())!.tags).toEqual(["modern"]);
    expect((await admin("POST", `images/undo/${done.body.data.undoId}`, {})).status).toBe(404);

    const list = async (query: string) => (await listAdminImages(new URLSearchParams(query))).images!.map((i) => String(i.id));
    expect(await list("tag=none")).toEqual([looks[4]]);
    expect(await list("missing=style")).toEqual([looks[4]]);
    expect(await list("missing=occasion")).toEqual([]);
    await Image.updateOne({ _id: looks[3] }, { tags: [] });
    expect((await list("missing=style")).sort()).toEqual([looks[3], looks[4]].sort());
    expect((await list("tag=none")).sort()).toEqual([looks[3], looks[4]].sort());
  });

  it("creates only approved suggestions, adds their question and reports readiness", async () => {
    await admin("PATCH", "settings/assistant", { assistant: { questions: [{ dimension: "service", enabled: true }] } });
    const made = await admin("POST", "assistant/suggestions", { dimension: "technique", names: ["HD", "Matte"], onlyFor: "makeup" });
    expect(made.body.data.created).toBe(2);
    expect((await Tag.find({ dimension: "technique" }).lean()).map((t) => t.slug).sort()).toEqual(["hd", "matte"]);
    const report = (await readiness()).dimensions.find((d) => d.dimension === "technique")!;
    expect(report).toMatchObject({ ready: false, missing: 3, condition: "service: makeup" });
  });
});

describe("rule-based understanding", () => {
  it("forgives spelling, knows synonyms and reports what it cannot match", async () => {
    const reply = await ask({ message: "shaadi makup please, airbrsh" });
    expect(reply.data.answers).toEqual({ service: ["makeup"], occasion: ["wedding"] });
    expect(reply.data.notes.join()).toContain("“airbrush”");
  });
});
