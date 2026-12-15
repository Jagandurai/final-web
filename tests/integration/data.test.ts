import { MongoClient, ObjectId } from "mongodb";
import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, beforeAll, expect, it } from "vitest";
import { copyGallery, insertMissing, open, readCollections, seal } from "@/scripts/lib/data";

let server: MongoMemoryServer;
const id = new ObjectId();
const seeded = async (db: string, docs: object[]) => {
  const client = await MongoClient.connect(server.getUri(db));
  if (docs.length) await client.db().collection("images").insertMany(docs.map((d) => ({ ...d })));
  await client.close();
  return server.getUri(db);
};

beforeAll(async () => {
  server = await MongoMemoryServer.create();
});
afterAll(async () => {
  await server.stop();
});

it("copies gallery metadata without overwriting, deleting or changing the source", async () => {
  const source = await seeded("source", [{ _id: id, type: "makeup", uploaded_by: "a@b.com" }, { type: "other" }]);
  const target = await seeded("target_dev", [{ _id: id, type: "nails" }]);
  expect((await copyGallery(source, target, false)).images).toEqual({ found: 2, missing: 1 });
  expect((await readCollections(target, ["images"])).images).toHaveLength(1);
  await copyGallery(source, target, true);
  const { images } = await readCollections(target, ["images"]);
  expect(images).toHaveLength(2);
  expect(images!.find((i) => i._id.equals(id))!.type).toBe("nails");
  expect((await readCollections(source, ["images"])).images![0].uploaded_by).toBe("a@b.com");
  await expect(copyGallery(source, source, true)).rejects.toThrow(/same database/);
});

it("round-trips an encrypted backup and rejects a wrong passphrase", async () => {
  const source = await seeded("backup_src", [{ _id: id, createdAt: new Date(0) }]);
  const file = seal(await readCollections(source, ["images"]), "correct horse battery");
  expect(file.toString("latin1")).not.toContain("createdAt");
  expect(() => open(file, "wrong passphrase here")).toThrow();
  const target = server.getUri("restore_test");
  await insertMissing(target, open(file, "correct horse battery"), true);
  expect((await readCollections(target, ["images"])).images).toEqual(
    (await readCollections(source, ["images"])).images,
  );
});
