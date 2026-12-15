import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as chatRoute from "@/app/api/assistant/chat/route";
import { Image } from "@/src/server/models/Image";
import { Category, Setting, Tag } from "@/src/server/models";
import { listImages } from "@/src/server/services/gallery.service";

let server: MongoMemoryServer;
let visitor = 0;
beforeAll(async () => {
  server = await MongoMemoryServer.create();
  process.env.MONGO_URI = server.getUri("chat");
  process.env.SESSION_SECRET = "integration-test-secret-integration-123456";
});
afterAll(async () => {
  await mongoose.disconnect();
  await server.stop();
});

beforeEach(async () => {
  const { connectDB } = await import("@/src/server/db/mongodb");
  await connectDB();
  for (const model of [Category, Tag, Setting, Image]) await (model as typeof Category).deleteMany({});
  const cat = (name: string, dimension: string, order: number, parent?: mongoose.Types.ObjectId, published = true) =>
    Category.create({ name, slug: name.toLowerCase().replaceAll(" ", "-"), dimension, order, parent, published, enabled: true });
  const makeup = await cat("Makeup", "service", 0);
  const hair = await cat("Hairstyle", "service", 1);
  const bridal = await cat("Bridal", "occasion", 2);
  const hd = await cat("HD Makeup", "", 3, makeup._id);
  const air = await cat("Airbrush Makeup", "", 4, makeup._id);
  await cat("Empty Type", "", 5, makeup._id);
  await cat("Hidden", "occasion", 6, undefined, false);
  await Tag.create({ name: "Traditional", slug: "traditional", dimension: "style" });
  const add = (n: number, categories: mongoose.Types.ObjectId[], tags: string[] = []) =>
    Image.create({ image_url: `https://res.cloudinary.com/x/image/upload/v1/gallery/c${n}.jpg`, public_id: `gallery/c${n}`, type: "other", categories, tags, published: true });
  await add(1, [hd._id, bridal._id]);
  await add(2, [hd._id]);
  await add(3, [air._id, bridal._id], ["traditional"]);
  await add(4, [hair._id, bridal._id]);
  vi.stubEnv("GROQ_API_KEY", "");
  vi.stubEnv("GROQ_MODEL", "");
});
afterEach(() => vi.unstubAllEnvs());

async function chat(body: object) {
  const res = await chatRoute.POST(
    new Request("http://site.test/api/assistant/chat", {
      method: "POST",
      headers: { host: "site.test", "content-type": "application/json", "x-forwarded-for": `10.1.0.${++visitor}` },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, data: (await res.json()).data };
}
const gallery = async (query: string) => (await listImages(new URLSearchParams(query))).pagination.total;
const ctx = (query = "", path = "/gallery") => ({ path, query });

describe("assistant conversation", () => {
  it("asks which kind for a broad request, listing only kinds with photographs", async () => {
    const { data } = await chat({ message: "show me makeup photographs", context: ctx("", "/") });
    expect(data.ok).toBe(false);
    expect(data.nav).toBeNull();
    const labels = data.choice.cards.map((c: { label: string }) => c.label);
    expect(labels).toEqual(expect.arrayContaining(["HD Makeup", "Airbrush Makeup", "Show all Makeup"]));
    expect(labels).not.toContain("Empty Type");
  });

  it("applies a chosen card, and the count is the gallery's own", async () => {
    const broad = await chat({ message: "makeup", context: ctx("", "/") });
    const hd = broad.data.choice.cards.find((c: { label: string }) => c.label === "HD Makeup");
    const { data } = await chat({ plan: hd.plan, context: ctx("", "/") });
    expect(data.ok).toBe(true);
    expect(data.nav.path).toBe("/gallery");
    expect(data.count).toBe(await gallery(data.nav.query));
    expect(data.count).toBe(2);
  });

  it("applies a specific request at once, with no clarification", async () => {
    const { data } = await chat({ message: "show HD makeup", context: ctx("", "/") });
    expect(data.ok).toBe(true);
    expect(data.count).toBe(2);
  });

  it("keeps compatible filters on a follow-up and removes only the one named", async () => {
    const first = await chat({ message: "show HD makeup", context: ctx("", "/") });
    const q1 = first.data.nav.query;
    const second = await chat({ message: "only bridal", context: ctx(q1) });
    expect(second.data.selection.occasion).toEqual(["bridal"]);
    expect(second.data.selection.category).toEqual(["hd-makeup"]);
    expect(second.data.count).toBe(1);
    const third = await chat({ message: "remove HD makeup", context: ctx(second.data.nav.query) });
    expect(third.data.selection.category).toBeUndefined();
    expect(third.data.selection.occasion).toEqual(["bridal"]);
    expect(third.data.count).toBe(await gallery(third.data.nav.query));
  });

  it("combines services with OR, so a photograph needs only one of them", async () => {
    const { data } = await chat({ message: "makeup and hairstyle", context: ctx("", "/") });
    expect(data.ok).toBe(true); // two services named: nothing left to ask
    expect(data.count).toBe(await gallery(data.nav.query));
    expect(data.count).toBe(4);
  });

  it("replaces the service and drops kinds that belonged to the old one", async () => {
    const { data } = await chat({ message: "show hairstyle instead", context: ctx("service=makeup&category=hd-makeup&occasion=bridal") });
    expect(data.selection).toEqual({ service: ["hairstyle"], occasion: ["bridal"] });
    expect(data.count).toBe(1);
  });

  it("clears all filters", async () => {
    const { data } = await chat({ message: "show all photographs", context: ctx("service=makeup&occasion=bridal") });
    expect(data.selection).toEqual({});
    expect(data.action).toBe("CLEAR_GALLERY_FILTERS");
    expect(data.count).toBe(4);
  });

  it("never applies unknown, unpublished or invented filters from a plan", async () => {
    const { data } = await chat({ plan: { intent: "filter", add: { occasion: ["hidden", "made-up"], bogus: ["x"] }, broad: false }, context: ctx() });
    expect(data.selection).toEqual({});
    const { data: nav } = await chat({ plan: { intent: "navigate", page: "https://evil.example" }, context: ctx() });
    expect(nav.nav).toBeNull();
    expect(nav.ok).toBe(false);
  });

  it("stays open with real alternatives when nothing matches", async () => {
    const { data } = await chat({ plan: { intent: "filter", add: { service: ["hairstyle"], category: ["airbrush-makeup"] }, broad: false }, context: ctx() });
    expect(data.ok).toBe(false);
    expect(data.count).toBe(0);
    expect(data.choice.cards.every((c: { count: number }) => c.count > 0)).toBe(true);
  });

  it("recognises a newly published category without a code change", async () => {
    const parent = await Category.findOne({ slug: "makeup" });
    const mehndi = await Category.create({ name: "Mehndi", slug: "mehndi", dimension: "service", order: 9, published: true, enabled: true });
    expect((await chat({ message: "show mehndi", context: ctx("", "/") })).data.ok).toBe(false); // no photographs yet
    await Image.create({ image_url: "https://res.cloudinary.com/x/image/upload/v1/gallery/m.jpg", public_id: "gallery/m", type: "other", categories: [mehndi._id], tags: [], published: true });
    const { data } = await chat({ message: "show mehndi", context: ctx("", "/") });
    expect(data.ok).toBe(true);
    expect(data.selection.service).toEqual(["mehndi"]);
    expect(parent).toBeTruthy();
  });

  it("hands navigation and account actions to the page as validated types", async () => {
    expect((await chat({ message: "show my favourites", context: ctx("", "/") })).data.client.type).toBe("favourites");
    expect((await chat({ message: "my lookbooks", context: ctx("", "/") })).data.client.type).toBe("lookbooks");
    const booking = (await chat({ message: "book an appointment", context: ctx("", "/") })).data;
    expect(booking.nav.open).toBe("booking");
    const contact = (await chat({ message: "contact page", context: ctx("", "/") })).data;
    expect(contact.nav.path).toBe("/contact");
  });

  it("does not invent business information", async () => {
    const { data } = await chat({ message: "what are your prices", context: ctx("", "/") });
    expect(data.text).toMatch(/enquiry/i);
    expect(data.text).not.toMatch(/₹|rs\.?\s?\d/i);
  });

  it("rejects unsafe requests", async () => {
    const res = await chatRoute.POST(new Request("http://evil.test/api/assistant/chat", { method: "POST", headers: { host: "site.test", origin: "http://evil.test", "content-type": "application/json" }, body: "{}" }));
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect((await chat({ message: "x".repeat(400), context: ctx() })).status).toBe(400);
  });

  it("reports the live filters and quick actions on opening", async () => {
    const { data } = await chat({ sync: true, context: ctx("service=makeup&occasion=bridal") });
    expect(data.chips.map((c: { label: string }) => c.label)).toEqual(["Makeup", "Bridal"]);
    expect(data.choice.cards.map((c: { label: string }) => c.label)).toEqual(expect.arrayContaining(["Makeup", "Hairstyle"]));
  });
});
