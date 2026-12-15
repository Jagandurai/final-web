import { isValidObjectId, Types } from "mongoose";
import { connectDB } from "@/src/server/db/mongodb";
import { ApiError } from "@/src/server/http/errors";
import { Album, Category, Collection, Tag, Transformation } from "@/src/server/models";
import { Favorite } from "@/src/server/models/Favorite";
import { Image } from "@/src/server/models/Image";
import { legacyType } from "./category.service";
import { destroyAsset, verifyUpload } from "./cloudinary";
import { assertImageId, categoryFilter, missingFilter, searchFilter } from "./gallery.service";
import { organise } from "./organise.service";
import { readSettings } from "./settings.service";

type Body = Record<string, unknown>;

export async function listAdminImages(query: URLSearchParams) {
  await connectDB();
  const status = query.get("status");
  const and: object[] = [status === "deleted" ? { deletedAt: { $ne: null } } : { deletedAt: null }];
  if (status !== "deleted") and.push({ comparisonOnly: { $ne: true } });
  if (status === "published") and.push({ published: { $ne: false } });
  if (status === "draft") and.push({ published: false });
  const category = query.get("category");
  if (category === "none") and.push({ $or: [{ categories: { $exists: false } }, { categories: { $size: 0 } }] });
  else if (category) and.push(await categoryFilter([category]));
  const tag = query.get("tag");
  if (tag === "none") and.push({ tags: { $size: 0 } });
  else if (tag) and.push({ tags: tag });
  const missing = query.get("missing");
  if (missing) and.push(await missingFilter(missing));
  const search = await searchFilter(query.get("q") ?? "");
  if (search) and.push(search);
  const filter = { $and: and };

  if (query.get("idsOnly") === "1") {
    const docs = await Image.find(filter).select("_id").limit(2000).lean();
    return { ids: docs.map((d) => String(d._id)) };
  }
  const sort = query.get("sort");
  const order: Record<string, 1 | -1> =
    sort === "oldest"
      ? { createdAt: 1 }
      : sort === "custom"
        ? { isPinned: -1, pinnedAt: -1, isFeatured: -1, order: 1, createdAt: -1 }
        : { createdAt: -1 };
  const page = Math.max(1, parseInt(query.get("page") ?? "", 10) || 1);
  const limit = Math.max(1, Math.min(200, parseInt(query.get("limit") ?? "", 10) || 48));
  const total = await Image.countDocuments(filter);
  const data = await Image.find(filter).sort(order).skip((page - 1) * limit).limit(limit);
  return { images: data, total, page, pages: Math.ceil(total / limit) };
}

export async function getAdminImage(id: string) {
  await connectDB();
  const image = await Image.findOne({ _id: id, deletedAt: null });
  if (!image) throw new ApiError(404, "Image not found");
  return image;
}

async function cleanCategories(value: unknown) {
  const ids = Array.isArray(value) ? [...new Set(value.map(String))].filter((id) => isValidObjectId(id)) : [];
  const found = await Category.find({ _id: { $in: ids } }).select("_id");
  const known = new Set(found.map((c) => String(c._id)));
  return ids.filter((id) => known.has(id));
}

async function cleanTags(value: unknown) {
  const slugs = Array.isArray(value) ? [...new Set(value.map(String))] : [];
  const found = await Tag.find({ slug: { $in: slugs } }).select("slug");
  return found.map((t) => t.slug);
}

export async function duplicateHashes(hashes: unknown) {
  await connectDB();
  const list = Array.isArray(hashes) ? hashes.map(String).slice(0, 200) : [];
  return (await Image.find({ hash: { $in: list }, deletedAt: null }).select("hash").lean()).map((i) => i.hash);
}

/** Records a finished direct upload. */
export async function registerImage(body: Body, uploadedBy: string) {
  await connectDB();
  const asset = verifyUpload(body.upload);
  const categories = await cleanCategories(body.categories);
  if (!categories.length) throw new ApiError(400, "Choose at least one category");
  try {
    return await Image.create({
      ...asset,
      categories,
      type: await legacyType(categories),
      tags: await cleanTags(body.tags),
      title: String(body.title ?? "").slice(0, 120),
      published: body.comparisonOnly ? false : body.published !== false,
      comparisonOnly: Boolean(body.comparisonOnly),
      hash: /^[a-f0-9]{64}$/.test(String(body.hash)) ? String(body.hash) : undefined,
      uploaded_by: uploadedBy,
    });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) throw new ApiError(409, "This upload is already saved");
    throw error;
  }
}

export async function updateImage(id: string, body: Body) {
  assertImageId(id);
  await connectDB();
  const update: Body = {};
  for (const key of ["title", "description", "alt"]) {
    if (key in body) update[key] = String(body[key] ?? "").trim().slice(0, key === "description" ? 500 : 160);
  }
  for (const key of ["published", "isFeatured", "isPinned"]) {
    if (key in body) {
      if (typeof body[key] !== "boolean") throw new ApiError(400, `${key} must be a boolean`);
      update[key] = body[key];
    }
  }
  if ("isPinned" in body) update.pinnedAt = body.isPinned ? new Date() : null;
  if ("categories" in body) {
    const categories = await cleanCategories(body.categories);
    update.categories = categories;
    const current = await Image.findById(id).select("type").lean();
    update.type = await legacyType(categories, current?.type);
  }
  if ("tags" in body) update.tags = await cleanTags(body.tags);
  // Replacing keeps the record (and so its id, reference, favourites and collections).
  if (body.upload) Object.assign(update, verifyUpload(body.upload), { hash: String(body.hash ?? "") });
  const image = await Image.findByIdAndUpdate(id, update, { returnDocument: "after" });
  if (!image) throw new ApiError(404, "Image not found");
  return image;
}

export async function reorderImages(ids: unknown) {
  if (!Array.isArray(ids) || !ids.length || !ids.every((id) => isValidObjectId(id))) {
    throw new ApiError(400, "Invalid order");
  }
  await connectDB();
  await Image.bulkWrite(ids.map((id, order) => ({ updateOne: { filter: { _id: id }, update: { order } } })));
}

/** Removes records that are already in the recycle bin, and their media if nothing else uses it. */
async function purge(ids: string[]) {
  const images = await Image.find({ _id: { $in: ids }, deletedAt: { $ne: null } });
  const settings = JSON.stringify(await readSettings());
  let removed = 0;
  for (const image of images) {
    const usedElsewhere =
      settings.includes(image.public_id) ||
      (await Category.exists({ coverImage: image.image_url })) ||
      (await Image.exists({ _id: { $ne: image._id }, image_url: image.image_url }));
    if (!usedElsewhere) {
      // Keep the record if Cloudinary fails, so it can be retried and nothing is orphaned.
      try {
        await destroyAsset(image.public_id);
      } catch (error) {
        console.error("Cloudinary delete failed:", error);
        throw new ApiError(502, `Cloudinary delete failed after removing ${removed} image(s). Try again.`);
      }
    }
    await Favorite.deleteMany({ imageId: image._id });
    await Collection.updateMany({ imageIds: image._id }, { $pull: { imageIds: image._id } });
    await Album.updateMany({ imageIds: image._id }, { $pull: { imageIds: image._id } });
    await Transformation.deleteMany({ $or: [{ beforeId: image._id }, { afterId: image._id }] });
    await image.deleteOne();
    removed++;
  }
  return removed;
}

export async function bulkImages(body: Body, role: string, email = "") {
  const { action, value } = body;
  const ids = Array.isArray(body.ids) ? body.ids.map(String).filter((id) => Types.ObjectId.isValid(id)) : [];
  if (!ids.length || ids.length > 2000) throw new ApiError(400, "Select between 1 and 2000 images");
  await connectDB();
  const where = { _id: { $in: ids } };

  if (action === "purge") {
    if (role !== "admin") throw new ApiError(403, "Only an administrator can delete permanently");
    return { changed: await purge(ids) };
  }
  // Every category and tag change goes through one path, which records how to undo it.
  const single = { addCategory: "addCategories", removeCategory: "removeCategories", addTag: "addTags", removeTag: "removeTags" }[String(action)];
  if (single) return organise(ids, { [single]: [value] }, email);
  if (action === "organise") return organise(ids, body, email);

  if (action === "publish" || action === "unpublish") {
    await Image.updateMany(where, { published: action === "publish" });
  } else if (action === "delete" || action === "restore") {
    await Image.updateMany(where, { deletedAt: action === "delete" ? new Date() : null });
  } else {
    throw new ApiError(400, "Unknown action");
  }
  return { changed: ids.length };
}
