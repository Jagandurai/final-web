import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { isValidObjectId } from "mongoose";
import { connectDB } from "@/src/server/db/mongodb";
import { ApiError } from "@/src/server/http/errors";
import { Collection } from "@/src/server/models";
import { existingIds } from "./collection.service";

/**
 * Customers' personal Lookbooks. They live in the existing Collection model with kind "personal",
 * so share pages, tokens and Open Graph metadata are reused. They are independent of Favourites:
 * nothing here reads or writes the Favorite model.
 *
 * Every query is scoped to kind "personal" AND the caller's ownership, so a customer API can never touch
 * a staff collection or somebody else's Lookbook, and the admin collection service never sees these.
 */

const MAX_PER_CUSTOMER = 50;
const MAX_IMAGES = 500;
const newToken = () => randomBytes(12).toString("base64url");
const text = (value: unknown, max: number) => String(value ?? "").trim().slice(0, max);
const hash = (secret: string) => createHash("sha256").update(secret).digest("hex");

function assertId(id: unknown): string {
  if (typeof id !== "string" || !isValidObjectId(id) || !/^[a-f0-9]{24}$/i.test(id)) throw new ApiError(400, "Invalid Lookbook id");
  return id;
}

type Plain = {
  _id: unknown;
  name?: string;
  description?: string;
  imageIds: unknown[];
  coverId?: unknown;
  token: string;
  shareEnabled?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};

/** What the owner sees. Never includes the owner's identity or key. */
export function present(doc: Plain) {
  return {
    id: String(doc._id),
    name: doc.name ?? "",
    description: doc.description ?? "",
    imageIds: doc.imageIds.map(String),
    coverId: doc.coverId ? String(doc.coverId) : null,
    token: doc.token,
    shareEnabled: Boolean(doc.shareEnabled),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

const mine = (owner: string, id?: string) => ({ kind: "personal", ownerId: owner.toLowerCase(), ...(id ? { _id: assertId(id) } : {}) });

async function owned(owner: string, id: string) {
  await connectDB();
  const doc = await Collection.findOne(mine(owner, id));
  if (!doc) throw new ApiError(404, "Lookbook not found");
  return doc;
}

/** A cover must be one of the Lookbook's photographs; otherwise the first one is used when shown. */
const validCover = (cover: unknown, ids: string[]) => (cover && ids.includes(String(cover)) ? String(cover) : null);

export async function listMine(owner: string) {
  await connectDB();
  const docs = await Collection.find(mine(owner)).sort({ updatedAt: -1 }).limit(MAX_PER_CUSTOMER).lean();
  return docs.map(present);
}

type Draft = { name?: unknown; description?: unknown; imageIds?: unknown; coverId?: unknown };

async function draft(body: Draft, requireName: boolean) {
  const out: { name?: string; description?: string; imageIds?: string[]; coverId?: string | null } = {};
  if ("name" in body || requireName) {
    out.name = text(body.name, 80);
    if (!out.name) throw new ApiError(400, "Give your Lookbook a name");
  }
  if ("description" in body) out.description = text(body.description, 300);
  if ("imageIds" in body) out.imageIds = await existingIds(body.imageIds, { deletedAt: null }, MAX_IMAGES);
  return out;
}

export async function createMine(owner: string, body: Draft & { importKey?: unknown }) {
  await connectDB();
  if ((await Collection.countDocuments(mine(owner))) >= MAX_PER_CUSTOMER) throw new ApiError(400, `You can keep up to ${MAX_PER_CUSTOMER} Lookbooks`);
  const fields = await draft({ imageIds: [], ...body }, true);
  const ids = fields.imageIds ?? [];
  const doc = await Collection.create({
    ...fields,
    imageIds: ids,
    coverId: validCover(body.coverId, ids),
    kind: "personal",
    ownerId: owner.toLowerCase(),
    shareEnabled: false,
    token: newToken(),
    ...(typeof body.importKey === "string" ? { importKey: body.importKey.slice(0, 60) } : {}),
  });
  return present(doc);
}

export async function updateMine(owner: string, id: string, body: Draft) {
  const current = await owned(owner, id);
  const fields = await draft(body, false);
  const ids = fields.imageIds ?? current.imageIds.map(String);
  const cover = "coverId" in body ? body.coverId : current.coverId;
  const doc = await Collection.findOneAndUpdate(
    mine(owner, id),
    { ...fields, coverId: validCover(cover, ids) },
    { returnDocument: "after" },
  );
  if (!doc) throw new ApiError(404, "Lookbook not found");
  return present(doc);
}

/** Deletes the Lookbook only. Favourites, other Lookbooks, photographs and Cloudinary files are untouched. */
export async function deleteMine(owner: string, id: string) {
  await connectDB();
  if (!(await Collection.findOneAndDelete(mine(owner, id)))) throw new ApiError(404, "Lookbook not found");
}

/** A copy has its own token and is private until shared. */
export async function duplicateMine(owner: string, id: string) {
  const source = await owned(owner, id);
  return createMine(owner, {
    name: `${source.name} (copy)`.slice(0, 80),
    description: source.description,
    imageIds: source.imageIds.map(String),
    coverId: source.coverId,
  });
}

/** Turns the public link on or off. The token never changes, so re-enabling restores the same link. */
export async function setSharing(owner: string, id: string, enabled: boolean) {
  await owned(owner, id);
  const doc = await Collection.findOneAndUpdate(mine(owner, id), { shareEnabled: enabled, ...(enabled ? { lastSharedAt: new Date() } : {}) }, { returnDocument: "after" });
  return present(doc!);
}

/**
 * Applies the confirmed changes from the "Add to Lookbook" dialog: the photographs are added to
 * the Lookbooks in `add` and removed from those in `remove`. Only the named Lookbooks change.
 */
export async function applyMembership(owner: string, body: { imageIds?: unknown; add?: unknown; remove?: unknown }) {
  await connectDB();
  const ids = await existingIds(body.imageIds, { deletedAt: null }, 200);
  const list = (value: unknown) => (Array.isArray(value) ? [...new Set(value.map(assertId))] : []);
  const add = list(body.add);
  const remove = list(body.remove).filter((id) => !add.includes(id));
  if (!ids.length && add.length) throw new ApiError(400, "Select at least one photograph");

  for (const id of add) {
    const doc = await owned(owner, id);
    const have = new Set(doc.imageIds.map(String));
    const fresh = ids.filter((i) => !have.has(i));
    if (have.size + fresh.length > MAX_IMAGES) throw new ApiError(400, `A Lookbook holds up to ${MAX_IMAGES} photographs`);
    if (fresh.length) await Collection.updateOne(mine(owner, id), { $addToSet: { imageIds: { $each: fresh } } });
  }
  for (const id of remove) {
    const doc = await owned(owner, id);
    const cover = doc.coverId && ids.includes(String(doc.coverId)) ? { coverId: null } : {};
    await Collection.updateOne(mine(owner, id), { $pull: { imageIds: { $in: ids } }, ...cover });
  }
  return listMine(owner);
}

type LocalBook = { localId?: unknown; serverId?: unknown; secret?: unknown; name?: unknown; description?: unknown; imageIds?: unknown; coverId?: unknown };

/**
 * Merges Lookbooks saved in a browser into the account after sign-in. Running it twice never duplicates:
 * a Lookbook that was already imported (same importKey) is merged by photograph instead.
 * A Lookbook the guest had already published is claimed with its secret, keeping its public link.
 */
export async function importLocal(owner: string, books: unknown) {
  await connectDB();
  const list: LocalBook[] = Array.isArray(books) ? books.slice(0, MAX_PER_CUSTOMER) : [];
  for (const book of list) {
    if (!book || typeof book !== "object") continue;
    const importKey = typeof book.localId === "string" && /^[\w-]{6,40}$/.test(book.localId) ? book.localId : "";
    const ids = await existingIds(book.imageIds, { deletedAt: null }, MAX_IMAGES);

    if (typeof book.serverId === "string" && typeof book.secret === "string" && isValidObjectId(book.serverId)) {
      const claimed = await Collection.findOne({ _id: book.serverId, kind: "personal", ownerId: null }).select("+ownerKeyHash");
      if (claimed && safeEqual(claimed.ownerKeyHash, hash(book.secret))) {
        await Collection.updateOne({ _id: claimed._id }, { ownerId: owner.toLowerCase(), $unset: { ownerKeyHash: "" }, ...(importKey ? { importKey } : {}) });
        const merged = [...new Set([...claimed.imageIds.map(String), ...ids])].slice(0, MAX_IMAGES);
        await Collection.updateOne({ _id: claimed._id }, { imageIds: merged });
        continue;
      }
    }
    const existing = importKey ? await Collection.findOne({ ...mine(owner), importKey }) : null;
    if (existing) {
      const merged = [...new Set([...existing.imageIds.map(String), ...ids])].slice(0, MAX_IMAGES);
      await Collection.updateOne({ _id: existing._id }, { imageIds: merged });
      continue;
    }
    if (!text(book.name, 80)) continue;
    try {
      await createMine(owner, { name: book.name, description: book.description, imageIds: ids, coverId: book.coverId, importKey });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
    }
  }
  return listMine(owner);
}

/* ---- Guests: no account. Ownership is a random secret kept in the guest's browser; only its hash is stored. ---- */

function safeEqual(stored: string | undefined | null, given: string) {
  if (!stored) return false;
  const a = Buffer.from(stored);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function guestOwned(id: string, secret: unknown) {
  await connectDB();
  const doc = await Collection.findOne({ _id: assertId(id), kind: "personal", ownerId: null }).select("+ownerKeyHash");
  if (!doc || typeof secret !== "string" || !safeEqual(doc.ownerKeyHash, hash(secret))) throw new ApiError(404, "Lookbook not found");
  return doc;
}

/** Creates (or refreshes) the public copy of a guest's Lookbook. The secret is returned once, on creation. */
export async function publishGuest(body: Draft & { id?: unknown; secret?: unknown }) {
  await connectDB();
  const fields = await draft(body, true);
  const ids = fields.imageIds ?? [];
  if (!ids.length) throw new ApiError(400, "Add at least one photograph before sharing");
  const cover = validCover(body.coverId, ids);

  if (body.id) {
    const doc = await guestOwned(String(body.id), body.secret);
    doc.set({ ...fields, imageIds: ids, coverId: cover, shareEnabled: true, lastSharedAt: new Date() });
    await doc.save();
    return { ...present(doc), secret: undefined };
  }
  const secret = randomBytes(24).toString("base64url");
  const doc = await Collection.create({ ...fields, imageIds: ids, coverId: cover, kind: "personal", shareEnabled: true, token: newToken(), ownerKeyHash: hash(secret), lastSharedAt: new Date() });
  return { ...present(doc), secret };
}

export async function revokeGuest(id: unknown, secret: unknown) {
  const doc = await guestOwned(String(id), secret);
  doc.shareEnabled = false;
  await doc.save();
}
