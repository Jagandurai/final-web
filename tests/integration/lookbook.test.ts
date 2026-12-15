import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import * as favorite from "@/app/api/gallery/[id]/favorite/route";
import * as favorites from "@/app/api/gallery/favorites/route";
import * as books from "@/app/api/lookbooks/route";
import * as book from "@/app/api/lookbooks/[id]/route";
import * as dup from "@/app/api/lookbooks/[id]/duplicate/route";
import * as sharing from "@/app/api/lookbooks/[id]/share/route";
import * as membership from "@/app/api/lookbooks/membership/route";
import * as importRoute from "@/app/api/lookbooks/import/route";
import * as guest from "@/app/api/lookbooks/guest/route";
import { Collection } from "@/src/server/models";
import { Favorite } from "@/src/server/models/Favorite";
import { Image } from "@/src/server/models/Image";
import { openCollection, saveCollection, deleteCollection, listCollections } from "@/src/server/services/collection.service";
import { createSessionToken } from "@/src/server/auth/session";

let server: MongoMemoryServer;
const A = "a@example.com";
const B = "b@example.com";
let ids: string[];

function request(path: string, { method = "GET", as, body }: { method?: string; as?: string; body?: unknown } = {}) {
  return new Request(`http://site.test${path}`, {
    method,
    headers: { host: "site.test", ...(as && { cookie: `ll_session=${createSessionToken(as)}` }), ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
}
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const read = async (res: Response) => ({ status: res.status, body: await res.json() });
const make = async (as: string, name: string, imageIds: string[] = []) => (await read(await books.POST(request("/x", { method: "POST", as, body: { name, imageIds } })))).body.data;
const mine = async (as: string) => (await read(await books.GET(request("/x", { as })))).body.data;
const fav = (as: string, id: string, method: "POST" | "DELETE") => (method === "POST" ? favorite.POST : favorite.DELETE)(request("/x", { method, as }), ctx(id));
const members = (as: string, imageIds: string[], add: string[], remove: string[]) =>
  membership.POST(request("/x", { method: "POST", as, body: { imageIds, add, remove } }));

beforeAll(async () => {
  server = await MongoMemoryServer.create();
  process.env.MONGO_URI = server.getUri("test");
  process.env.SESSION_SECRET = "integration-test-secret-integration-123456";
});
afterAll(async () => {
  await mongoose.disconnect();
  await server.stop();
});
beforeEach(async () => {
  const { connectDB } = await import("@/src/server/db/mongodb");
  await connectDB();
  await Promise.all([Image.init(), Favorite.init(), Collection.init()]);
  await Promise.all([Image.deleteMany({}), Favorite.deleteMany({}), Collection.deleteMany({})]);
  ids = [];
  for (let i = 0; i < 4; i++) ids.push((await Image.create({ image_url: `https://res.cloudinary.com/x/image/upload/v1/g/i${i}.jpg`, public_id: `g/i${i}`, type: "makeup" })).id);
});

describe("Favourites and Lookbooks are independent", () => {
  it("removing a favourite keeps the photograph in the Lookbook, and vice versa", async () => {
    const lb = await make(A, "Wedding");
    await fav(A, ids[0], "POST");
    await members(A, [ids[0]], [lb.id], []);
    expect((await fav(A, ids[0], "DELETE")).status).toBe(200);
    expect((await mine(A))[0].imageIds).toEqual([ids[0]]);

    await fav(A, ids[0], "POST");
    await members(A, [ids[0]], [], [lb.id]);
    expect((await mine(A))[0].imageIds).toEqual([]);
    const favs = await read(await favorites.GET(request("/x", { as: A })));
    expect(favs.body.data.map(String)).toEqual([ids[0]]);
  });
  it("adds a non-favourited photograph to a Lookbook without favouriting it", async () => {
    const lb = await make(A, "Party");
    await members(A, [ids[1]], [lb.id], []);
    expect((await read(await favorites.GET(request("/x", { as: A })))).body.data).toEqual([]);
  });
  it("supports several Lookbooks, no duplicates, and removal from one only", async () => {
    const one = await make(A, "One");
    const two = await make(A, "Two");
    await members(A, [ids[0], ids[1]], [one.id, two.id], []);
    await members(A, [ids[0]], [one.id], []);
    expect((await mine(A)).find((b: { id: string }) => b.id === one.id).imageIds).toHaveLength(2);
    await members(A, [ids[0]], [], [one.id]);
    const after = await mine(A);
    expect(after.find((b: { id: string }) => b.id === one.id).imageIds).toEqual([ids[1]]);
    expect(after.find((b: { id: string }) => b.id === two.id).imageIds).toEqual([ids[0], ids[1]]);
  });
  it("deleting a Lookbook leaves favourites, other Lookbooks and photographs alone", async () => {
    const one = await make(A, "One", [ids[0]]);
    await make(A, "Two", [ids[0]]);
    await fav(A, ids[0], "POST");
    expect((await read(await book.DELETE(request("/x", { method: "DELETE", as: A }), ctx(one.id)))).status).toBe(200);
    expect(await mine(A)).toHaveLength(1);
    expect(await Favorite.countDocuments()).toBe(1);
    expect(await Image.countDocuments()).toBe(4);
  });
});

describe("managing a Lookbook", () => {
  it("renames, reorders, sets and clears the cover, and duplicates", async () => {
    const lb = await make(A, "Mine", [ids[0], ids[1], ids[2]]);
    const patch = async (body: object) => read(await book.PATCH(request("/x", { method: "PATCH", as: A, body }), ctx(lb.id)));
    expect((await patch({ name: "Renamed", imageIds: [ids[2], ids[1], ids[0]], coverId: ids[1] })).body.data).toMatchObject({ name: "Renamed", imageIds: [ids[2], ids[1], ids[0]], coverId: ids[1] });
    // removing the cover clears it
    expect((await patch({ imageIds: [ids[2], ids[0]] })).body.data.coverId).toBeNull();
    const copy = (await read(await dup.POST(request("/x", { method: "POST", as: A }), ctx(lb.id)))).body.data;
    expect(copy.token).not.toBe(lb.token);
    expect(copy.imageIds).toEqual([ids[2], ids[0]]);
  });
  it("keeps the same public link while the Lookbook changes, and revoking hides it", async () => {
    const lb = await make(A, "Shared", [ids[0]]);
    expect(await openCollection(lb.token)).toBeNull(); // private by default
    const on = await read(await sharing.PUT(request("/x", { method: "PUT", as: A, body: { enabled: true } }), ctx(lb.id)));
    expect(on.body.data.token).toBe(lb.token);
    await members(A, [ids[1]], [lb.id], []);
    const open = await openCollection(lb.token);
    expect(open?.images.map((i) => i.id)).toEqual([ids[0], ids[1]]);
    expect(JSON.stringify(open)).not.toContain(A);
    await Image.updateOne({ _id: ids[1] }, { published: false });
    expect((await openCollection(lb.token))?.images).toHaveLength(1);
    await sharing.PUT(request("/x", { method: "PUT", as: A, body: { enabled: false } }), ctx(lb.id));
    expect(await openCollection(lb.token)).toBeNull();
  });
});

describe("ownership", () => {
  it("never lets another customer, a guest or the admin services touch a Lookbook", async () => {
    const lb = await make(A, "Private", [ids[0]]);
    expect((await book.PATCH(request("/x", { method: "PATCH", as: B, body: { name: "x" } }), ctx(lb.id))).status).toBe(404);
    expect((await book.DELETE(request("/x", { method: "DELETE", as: B }), ctx(lb.id))).status).toBe(404);
    expect((await sharing.PUT(request("/x", { method: "PUT", as: B, body: { enabled: true } }), ctx(lb.id))).status).toBe(404);
    expect((await members(B, [ids[1]], [lb.id], [])).status).toBe(404);
    expect((await books.GET(request("/x"))).status).toBe(401);
    expect(await mine(B)).toEqual([]);
    // admin collection service
    await expect(deleteCollection(lb.id)).rejects.toThrow();
    await expect(saveCollection(lb.id, { name: "hijack" })).rejects.toThrow();
    expect((await listCollections()).some((c) => c.id === lb.id)).toBe(false);
    expect((await Collection.findById(lb.id))?.name).toBe("Private");
  });
  it("rejects invalid ids", async () => {
    expect((await book.PATCH(request("/x", { method: "PATCH", as: A, body: {} }), ctx("nope"))).status).toBe(400);
  });
});

describe("guests and merging", () => {
  const post = (body: object, method = "POST") => guest[method as "POST" | "DELETE"](request("/x", { method, body }));
  it("publishes with a secret; only the secret holder can update or revoke", async () => {
    const made = (await read(await post({ name: "Guest", imageIds: [ids[0]] }))).body.data;
    expect(made.secret).toBeTruthy();
    expect((await openCollection(made.token))?.images).toHaveLength(1);
    expect((await post({ id: made.id, secret: "wrong", name: "x", imageIds: [ids[1]] })).status).toBe(404);
    const upd = (await read(await post({ id: made.id, secret: made.secret, name: "Guest", imageIds: [ids[0], ids[1]] }))).body.data;
    expect(upd.token).toBe(made.token);
    expect((await openCollection(made.token))?.images).toHaveLength(2);
    expect((await post({ id: made.id, secret: "wrong" }, "DELETE")).status).toBe(404);
    expect((await post({ id: made.id, secret: made.secret }, "DELETE")).status).toBe(200);
    expect(await openCollection(made.token)).toBeNull();
  });
  it("merges browser Lookbooks on sign-in without duplicates and keeps a published link", async () => {
    const pub = (await read(await post({ name: "Pub", imageIds: [ids[0]] }))).body.data;
    const send = () => importRoute.POST(request("/x", { method: "POST", as: A, body: { books: [
      { localId: "local-one", name: "Local", imageIds: [ids[1]] },
      { localId: "local-pub", serverId: pub.id, secret: pub.secret, name: "Pub", imageIds: [ids[0], ids[2]] },
    ] } }));
    await send();
    await send();
    const list = await mine(A);
    expect(list).toHaveLength(2);
    expect(list.find((b: { name: string }) => b.name === "Pub").token).toBe(pub.token);
    expect(list.find((b: { name: string }) => b.name === "Pub").imageIds).toEqual([ids[0], ids[2]]);
    // the secret no longer works once claimed
    expect((await post({ id: pub.id, secret: pub.secret, name: "x", imageIds: [ids[0]] })).status).toBe(404);
    expect(await Favorite.countDocuments()).toBe(0); // nothing leaks into Favourites
  });
});
