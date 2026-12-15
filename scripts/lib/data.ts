/**
 * Data tooling. The source is only ever read; the target is only ever inserted into.
 */
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { EJSON, type Document } from "bson";
import { MongoClient } from "mongodb";
import { assertSafeDatabase, parseMongoUri } from "../../src/server/env";

export const COLLECTIONS = [
  "images", "allowedusers", "favorites",
  "categories", "tags", "collections", "enquiries", "settings", "stats", "activities",
] as const;
export type Dump = Partial<Record<(typeof COLLECTIONS)[number], Document[]>>;

export async function readCollections(uri: string, names: readonly (typeof COLLECTIONS)[number][]) {
  const client = await MongoClient.connect(uri);
  try {
    const dump: Dump = {};
    for (const name of names) dump[name] = await client.db().collection(name).find().toArray();
    return dump;
  } finally {
    await client.close();
  }
}

/** Inserts documents whose _id is absent. Existing documents are never changed or removed. */
export async function insertMissing(uri: string, dump: Dump, apply: boolean) {
  assertSafeDatabase(uri); // refuses a production database unless APP_ENV=production
  const client = await MongoClient.connect(uri);
  try {
    const result: Record<string, { found: number; missing: number }> = {};
    for (const name of COLLECTIONS) {
      const docs = dump[name];
      if (!docs) continue;
      const collection = client.db().collection(name);
      let missing = 0;
      for (const doc of docs) {
        if (await collection.countDocuments({ _id: doc._id }, { limit: 1 })) continue;
        missing++;
        if (apply) await collection.insertOne({ ...doc });
      }
      result[name] = { found: docs.length, missing };
    }
    return result;
  } finally {
    await client.close();
  }
}

/** Gallery metadata only: no staff or favourites, and no uploader addresses. */
export async function copyGallery(sourceUri: string, targetUri: string, apply: boolean) {
  const source = parseMongoUri(sourceUri);
  const target = parseMongoUri(targetUri);
  if (source.db === target.db && source.hosts.join() === target.hosts.join()) {
    throw new Error("Source and target are the same database");
  }
  const { images = [] } = await readCollections(sourceUri, ["images"]);
  return insertMissing(targetUri, { images: images.map((i) => ({ ...i, uploaded_by: "" })) }, apply);
}

const key = (passphrase: string, salt: Buffer) => {
  if (passphrase.length < 16) throw new Error("BACKUP_PASSPHRASE must be at least 16 characters");
  return scryptSync(passphrase, salt, 32);
};

/** AES-256-GCM; layout: salt(16) iv(12) tag(16) ciphertext. */
export function seal(dump: Dump, passphrase: string) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(passphrase, salt), iv);
  const body = Buffer.concat([cipher.update(EJSON.stringify(dump, { relaxed: false })), cipher.final()]);
  return Buffer.concat([salt, iv, cipher.getAuthTag(), body]);
}

export function open(file: Buffer, passphrase: string): Dump {
  const decipher = createDecipheriv("aes-256-gcm", key(passphrase, file.subarray(0, 16)), file.subarray(16, 28));
  decipher.setAuthTag(file.subarray(28, 44));
  const text = Buffer.concat([decipher.update(file.subarray(44)), decipher.final()]).toString();
  return EJSON.parse(text, { relaxed: false }) as Dump;
}
