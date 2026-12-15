import { createHash, randomBytes } from "node:crypto";
import { isValidObjectId } from "mongoose";
import { connectDB } from "@/src/server/db/mongodb";
import { ApiError } from "@/src/server/http/errors";
import { Collection } from "@/src/server/models";
import { Image } from "@/src/server/models/Image";
import { VISIBLE } from "./category.service";

type Body = Record<string, unknown>;

const newToken = () => randomBytes(12).toString("base64url");
const text = (value: unknown, max: number) => String(value ?? "").trim().slice(0, max);

/** Keeps the given order, dropping anything missing or deleted. Duplicates are removed. */
export async function existingIds(value: unknown, match: object, max: number) {
  const ids = Array.isArray(value) ? [...new Set(value.map(String))].filter((id) => isValidObjectId(id)) : [];
  if (ids.length > max) throw new ApiError(400, `A collection can hold at most ${max} photographs`);
  const found = await Image.find({ _id: { $in: ids }, ...match }).select("_id").lean();
  const ok = new Set(found.map((f) => String(f._id)));
  return ids.filter((id) => ok.has(id));
}

/** A visitor's selection. The same selection always gets the same link. */
export async function createShare(imageIds: unknown) {
  await connectDB();
  const ids = await existingIds(imageIds, VISIBLE, 500);
  if (!ids.length) throw new ApiError(400, "Select at least one photograph");
  const selectionKey = createHash("sha256").update(ids.join()).digest("hex");
  const existing = await Collection.findOne({ selectionKey, kind: "share", active: true });
  const share = existing ?? (await Collection.create({ kind: "share", token: newToken(), imageIds: ids, selectionKey }));
  return share.token as string;
}

/** What a recipient sees: only visible photographs, never private fields. */
export async function openCollection(token: string) {
  if (!/^[\w-]{10,40}$/.test(token)) return null;
  await connectDB();
  const doc = await Collection.findOne({ token, active: true });
  if (!doc || (doc.expiresAt && doc.expiresAt < new Date())) return null;
  // A customer's Lookbook is visible only while its owner has sharing switched on.
  if (doc.kind === "personal" && !doc.shareEnabled) return null;
  const images = await Image.find({ _id: { $in: doc.imageIds }, ...VISIBLE })
    .select("image_url title alt description")
    .lean();
  const byId = new Map(images.map((i) => [String(i._id), i]));
  const ordered = doc.imageIds.map((id) => byId.get(String(id))).filter((i) => i !== undefined);
  // A cover that was removed or unpublished falls back to the next visible photograph.
  const cover = byId.get(String(doc.coverId)) ?? ordered[0];
  return {
    name: doc.kind === "share" ? "" : doc.name,
    description: doc.description ?? "",
    shareTitle: doc.shareTitle ?? "",
    shareDescription: doc.shareDescription ?? "",
    cover: cover?.image_url ?? "",
    coverAlt: cover?.alt || cover?.title || "",
    images: (cover ? [cover, ...ordered.filter((i) => i !== cover)] : ordered).map((i) => ({
      id: String(i._id),
      image_url: i.image_url,
      title: i.title ?? "",
      alt: i.alt ?? "",
      description: i.description ?? "",
    })),
  };
}

export async function listCollections(kind?: string | null) {
  await connectDB();
  const shared = kind === "share";
  const docs = await Collection.find({ kind: shared ? "share" : "lookbook" })
    .sort({ updatedAt: -1 })
    .limit(shared ? 100 : 1000)
    .lean();
  // The chosen cover, else the first few photographs, so an unpublished cover can fall back.
  const candidates = docs.flatMap((d) => [d.coverId, ...d.imageIds.slice(0, 6)]).filter(Boolean);
  const found = await Image.find({ _id: { $in: candidates }, ...VISIBLE }).select("image_url").lean();
  const urls = new Map(found.map((c) => [String(c._id), c.image_url]));
  const now = new Date();
  return docs.map(({ _id, imageIds, coverId, ...d }) => {
    const first = imageIds.slice(0, 6).map(String).find((id) => urls.has(id));
    const effective = coverId && urls.has(String(coverId)) ? String(coverId) : first;
    return {
      ...d,
      id: String(_id),
      coverId: coverId ? String(coverId) : null,
      imageIds: imageIds.map(String),
      cover: (effective && urls.get(effective)) || "",
      status: !d.active ? "inactive" : d.expiresAt && d.expiresAt < now ? "expired" : "active",
    };
  });
}

export async function saveCollection(id: string | null, body: Body) {
  await connectDB();
  const source = body.duplicateOf ? await Collection.findOne({ _id: String(body.duplicateOf), kind: { $ne: "personal" } }) : null;
  if (body.duplicateOf && !source) throw new ApiError(404, "Collection to duplicate not found");
  const update: Body = {};
  if ("name" in body) update.name = text(body.name, 100);
  if ("customerRef" in body) update.customerRef = text(body.customerRef, 100);
  if ("description" in body) update.description = text(body.description, 500);
  if ("shareTitle" in body) update.shareTitle = text(body.shareTitle, 100);
  if ("shareDescription" in body) update.shareDescription = text(body.shareDescription, 200);
  if ("shareMessage" in body) update.shareMessage = String(body.shareMessage ?? "").slice(0, 1000);
  if ("imageIds" in body) update.imageIds = await existingIds(body.imageIds, { deletedAt: null }, 500);
  if ("coverId" in body) {
    if (body.coverId && !isValidObjectId(body.coverId)) throw new ApiError(400, "Invalid cover photograph");
    update.coverId = body.coverId || null;
  }
  if ("active" in body) update.active = Boolean(body.active);
  if ("expiresAt" in body) {
    const date = body.expiresAt ? new Date(String(body.expiresAt)) : null;
    if (date && Number.isNaN(date.getTime())) throw new ApiError(400, "Invalid expiry date");
    update.expiresAt = date;
  }
  if ("shared" in body) update.lastSharedAt = new Date();

  if (id) {
    // Same document, so the id, token and public link never change.
    const current = await Collection.findOne({ _id: id, kind: { $ne: "personal" } }).select("imageIds coverId");
    if (!current) throw new ApiError(404, "Collection not found");
    const ids = ((update.imageIds as string[] | undefined) ?? current.imageIds).map(String);
    const cover = update.coverId === undefined ? current.coverId : update.coverId;
    // The cover must be one of the collection's own photographs.
    if (cover && !ids.includes(String(cover))) update.coverId = null;
    const doc = await Collection.findOneAndUpdate({ _id: id, kind: { $ne: "personal" } }, update, { returnDocument: "after" });
    if (!doc) throw new ApiError(404, "Collection not found");
    return doc;
  }
  if (source) {
    // The copy gets its own token; anything sent in the body still wins.
    update.name ||= `${source.name} (copy)`;
    update.customerRef ??= source.customerRef;
    update.description ??= source.description;
    update.shareTitle ??= source.shareTitle;
    update.shareDescription ??= source.shareDescription;
    update.shareMessage ??= source.shareMessage;
    update.imageIds ??= source.imageIds;
    if (update.coverId === undefined) update.coverId = source.coverId;
  }
  if (update.coverId && !((update.imageIds as unknown[]) ?? []).map(String).includes(String(update.coverId))) update.coverId = null;
  if (!update.name) throw new ApiError(400, "Collection name is required");
  return Collection.create({ ...update, kind: "lookbook", token: newToken() });
}

/** Removes the collection only; the photographs and their Cloudinary files are untouched. */
export async function deleteCollection(id: string) {
  await connectDB();
  // Customers' personal Lookbooks are never managed from the admin side.
  if (!(await Collection.findOneAndDelete({ _id: id, kind: { $ne: "personal" } }))) throw new ApiError(404, "Collection not found");
}
