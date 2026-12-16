import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.fn();
vi.mock("resend", () => ({ Resend: class { emails = { send: sent }; } }));

import * as bookRoute from "@/app/api/assistant/book/route";
import { Image } from "@/src/server/models/Image";
import { Category, DayLoad, Enquiry, Setting, Tag } from "@/src/server/models";
import { book, catalogue, retryEmails, slotsFor, understand } from "@/src/server/services/assistant-flow.service";
import { businessToday } from "@/src/lib/shared";

let server: MongoMemoryServer;
beforeAll(async () => {
  server = await MongoMemoryServer.create();
  process.env.MONGO_URI = server.getUri("flow");
});
afterAll(async () => {
  await mongoose.disconnect();
  await server.stop();
});

const date = new Date(Date.parse(businessToday()) + 3 * 86_400_000).toISOString().slice(0, 10);
const everyDay = Object.fromEntries(["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"].map((d) => [d, true]));
const calendar = (slots: string[]) => Setting.updateOne({ key: "site" }, { $set: { data: { availability: { enabled: true, workingDays: everyDay, capacity: 1, slots } } } }, { upsert: true });

beforeEach(async () => {
  const { connectDB } = await import("@/src/server/db/mongodb");
  await connectDB();
  for (const model of [Category, Tag, Setting, Image, Enquiry, DayLoad]) await (model as typeof Category).deleteMany({});
  const cat = (name: string, order: number) => Category.create({ name, slug: name.toLowerCase(), order, published: true, enabled: true });
  const [makeup, hair] = [await cat("Makeup", 0), await cat("Hairstyle", 1)];
  for (const name of ["HD Makeup", "Glossy", "Soft Curls", "Unused"]) await Tag.create({ name, slug: name.toLowerCase().replaceAll(" ", "-") });
  const add = (n: number, categories: mongoose.Types.ObjectId[], tags: string[]) =>
    Image.create({ image_url: `https://res.cloudinary.com/x/image/upload/v1/gallery/f${n}.jpg`, public_id: `gallery/f${n}`, type: "other", categories, tags, published: true });
  await add(1, [makeup._id], ["hd-makeup", "glossy"]);
  await add(2, [hair._id], ["soft-curls"]);
  // One photograph in both sections must not carry makeup tags into hairstyles.
  await add(3, [makeup._id, hair._id], ["hd-makeup"]);
  sent.mockReset().mockResolvedValue({ data: { id: "1" }, error: null });
  vi.stubEnv("GROQ_API_KEY", "");
  vi.stubEnv("EMAIL_TEST_RECIPIENT", "owner@example.com");
  vi.stubEnv("RESEND_API_KEY", "re_fake");
});
afterEach(() => vi.unstubAllEnvs());

const looks = async (group: string) => (await catalogue()).gallery.find((g) => g.group === group)!.looks.map((l) => l.label).sort();
const request = (extra: object = {}) => ({ requestId: "r1", name: "Priya", phone: "9876543210", date, slot: "10:00 AM", services: ["HD Makeup", "Hair Styling"], occasion: "Wedding", role: "Bride", ...extra });

describe("assistant catalogue", () => {
  it("suggests only tags on published photographs, kept to their own section", async () => {
    expect(await looks("makeup")).toEqual(["Glossy", "HD Makeup"]);
    expect(await looks("hairstyle")).toEqual(["Soft Curls"]);
  });
  it("follows the owner: new tags appear, deleted and unpublished ones go", async () => {
    await Tag.create({ name: "Matte", slug: "matte" });
    await Image.updateOne({ public_id: "gallery/f1" }, { $push: { tags: "matte" } });
    expect(await looks("makeup")).toContain("Matte");
    await Tag.deleteOne({ slug: "matte" });
    await Image.updateOne({ public_id: "gallery/f1" }, { published: false });
    expect(await looks("makeup")).toEqual(["HD Makeup"]);
  });
  it("offers makeup and hairstyle tags as services", async () => {
    const { services } = await catalogue();
    expect(services.find((s) => s.name === "Soft Curls")).toMatchObject({ group: "hairstyle" });
    expect(services.find((s) => s.name === "Glossy")).toMatchObject({ group: "makeup" });
  });
  it("lists services with a gallery tag first", async () => {
    const tagged = (await catalogue()).services.map((s) => Boolean(s.look));
    expect(tagged[0]).toBe(true);
    expect(tagged).toEqual([...tagged].sort((a, b) => Number(b) - Number(a)));
  });
  it("links a service to the tag of the same name", async () => {
    expect((await catalogue()).services.find((s) => s.name === "HD Makeup")?.look?.value).toBe("hd-makeup");
  });
  it("reads a typed message without the AI service", async () => {
    const result = await understand("I need HD makeup for my wedding tomorrow");
    expect(result).toMatchObject({ intent: "book", occasion: "Wedding" });
    expect(result.services).toContain("HD Makeup");
  });
});

describe("assistant booking", () => {
  it("confirms one appointment for both services and emails the owner once", async () => {
    await calendar(["10:00 AM", "2:00 PM"]);
    const [a, b] = await Promise.all([book(request()), book(request())]);
    expect(a.reference).toBe(b.reference);
    expect(await Enquiry.countDocuments()).toBe(1);
    expect(a).toMatchObject({ confirmed: true, services: "HD Makeup + Hair Styling" });
    expect(sent.mock.calls[0][0].subject).toBe("New Appointment – Lovely Looks");
    expect(sent.mock.calls[0][0].html).toContain("9876543210");
    expect(new Set(sent.mock.calls.map((c) => c[1].idempotencyKey)).size).toBe(1);
  });
  it("refuses a taken time and keeps the other one", async () => {
    await calendar(["10:00 AM", "2:00 PM"]);
    await book(request());
    await expect(book(request({ requestId: "r2", phone: "9123456780" }))).rejects.toMatchObject({ status: 409 });
    expect((await slotsFor(date)).slots).toEqual(["2:00 PM"]);
    expect(await Enquiry.countDocuments()).toBe(1);
  });
  it("lets only one of two simultaneous customers have a time", async () => {
    await calendar(["10:00 AM", "2:00 PM"]);
    const results = await Promise.allSettled([book(request()), book(request({ requestId: "r2", phone: "9123456780" }))]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await Enquiry.countDocuments({ status: "confirmed" })).toBe(1);
  });
  it("never confirms a custom request, or anything without the calendar", async () => {
    expect((await book(request({ services: [], custom: "Mehendi at home", slot: "Morning" }))).confirmed).toBe(false);
    await calendar(["10:00 AM"]);
    expect((await book(request({ requestId: "r3", phone: "9000000001", services: [], custom: "Mehendi" }))).confirmed).toBe(false);
  });
  it("keeps the booking when email fails, then sends it once on retry", async () => {
    sent.mockRejectedValueOnce(new Error("down"));
    await book(request());
    expect(await Enquiry.countDocuments({ emailPending: true })).toBe(1);
    await retryEmails();
    await retryEmails();
    expect(sent).toHaveBeenCalledTimes(2);
    expect(await Enquiry.countDocuments()).toBe(1);
  });
  it("validates on the server and blocks other origins", async () => {
    await expect(book(request({ phone: "12345" }))).rejects.toMatchObject({ status: 400 });
    await expect(book(request({ services: ["Invented service"] }))).rejects.toMatchObject({ status: 400 });
    await expect(book(request({ date: "2020-01-01" }))).rejects.toMatchObject({ status: 400 });
    const res = await bookRoute.POST(new Request("http://site.test/api/assistant/book", { method: "POST", headers: { host: "site.test", origin: "http://evil.test", "content-type": "application/json" }, body: "{}" }));
    expect(res.status).toBe(403);
  });
});
