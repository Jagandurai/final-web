import { isValidObjectId } from "mongoose";
import { connectDB } from "@/src/server/db/mongodb";
import { ApiError } from "@/src/server/http/errors";
import { Album, Category, Tag, Transformation } from "@/src/server/models";
import { Image } from "@/src/server/models/Image";
import { slugify } from "@/src/lib/shared";
import { VISIBLE } from "./category.service";

type Body = Record<string, unknown>;

const ids = (value: unknown, max = 200) =>
  (Array.isArray(value) ? [...new Set(value.map(String))] : []).filter((id) => isValidObjectId(id)).slice(0, max);

async function cleanLinks(body: Body, update: Body) {
  if ("categories" in body) {
    update.categories = (await Category.find({ _id: { $in: ids(body.categories) } }).select("_id")).map((c) => c._id);
  }
  if ("tags" in body) {
    const wanted = Array.isArray(body.tags) ? body.tags.map(String) : [];
    update.tags = (await Tag.find({ slug: { $in: wanted } }).select("slug")).map((t) => t.slug);
  }
}

/* ---------------- Albums ---------------- */

export async function listAlbums() {
  await connectDB();
  const docs = await Album.find().sort({ order: 1, createdAt: -1 }).lean();
  const firsts = docs.map((d) => d.coverId ?? d.imageIds[0]).filter(Boolean);
  const covers = await Image.find({ _id: { $in: firsts } }).select("image_url").lean();
  const urls = new Map(covers.map((c) => [String(c._id), c.image_url]));
  return docs.map(({ _id, ...d }) => ({
    ...d,
    id: String(_id),
    cover: urls.get(String(d.coverId ?? d.imageIds[0])) ?? "",
  }));
}

export async function saveAlbum(id: string | null, body: Body) {
  await connectDB();
  const existing = id ? await Album.findById(id) : null;
  if (id && !existing) throw new ApiError(404, "Album not found");
  const update: Body = {};
  if (!id || "name" in body) {
    update.name = String(body.name ?? "").trim().slice(0, 100);
    if (!update.name) throw new ApiError(400, "Album name is required");
  }
  if (!id || body.slug) {
    const slug = slugify(String(body.slug || update.name || ""));
    if (!slug) throw new ApiError(400, "Name or URL slug must contain letters or numbers");
    if (await Album.exists({ slug, ...(id && { _id: { $ne: id } }) })) {
      throw new ApiError(409, "Another album already uses this URL slug");
    }
    update.slug = slug;
    if (existing && existing.slug !== slug) {
      update.previousSlugs = [...new Set([...existing.previousSlugs, existing.slug])].filter((s) => s !== slug);
    }
  }
  if ("description" in body) update.description = String(body.description).trim().slice(0, 500);
  if ("imageIds" in body) {
    const wanted = ids(body.imageIds);
    const found = await Image.find({ _id: { $in: wanted }, deletedAt: null }).select("_id").lean();
    const ok = new Set(found.map((f) => String(f._id)));
    update.imageIds = wanted.filter((i) => ok.has(i));
  }
  if ("coverId" in body) update.coverId = isValidObjectId(body.coverId) ? body.coverId : null;
  if ("transformationId" in body) {
    update.transformationId = isValidObjectId(body.transformationId) ? body.transformationId : null;
  }
  if ("published" in body) update.published = Boolean(body.published);
  await cleanLinks(body, update);
  return id ? Album.findByIdAndUpdate(id, update, { returnDocument: "after" }) : Album.create(update);
}

/** Only the album goes; its photographs stay in the gallery. */
export async function deleteAlbum(id: string) {
  await connectDB();
  if (!(await Album.findByIdAndDelete(id))) throw new ApiError(404, "Album not found");
}

export type AlbumCard = { slug: string; name: string; cover: string; count: number; categories: string[] };

/** Published albums that still have something to show. */
export async function publicAlbums(): Promise<AlbumCard[]> {
  await connectDB();
  const docs = await Album.find({ published: true }).sort({ order: 1, createdAt: -1 }).lean();
  if (!docs.length) return [];
  const images = await Image.find({ _id: { $in: docs.flatMap((d) => d.imageIds) }, ...VISIBLE })
    .select("image_url categories")
    .lean();
  const byId = new Map(images.map((i) => [String(i._id), i]));
  return docs.flatMap((doc) => {
    const visible = doc.imageIds.map((i) => byId.get(String(i))).filter((i) => i !== undefined);
    if (!visible.length) return [];
    const cover = byId.get(String(doc.coverId)) ?? visible[0];
    const categories = [...doc.categories, ...visible.flatMap((i) => i.categories ?? [])].map(String);
    return [{ slug: doc.slug, name: doc.name, cover: cover.image_url, count: visible.length, categories }];
  });
}

export async function openAlbum(slug: string) {
  await connectDB();
  const doc = await Album.findOne({ slug, published: true }).lean();
  if (!doc) return null;
  const images = await Image.find({ _id: { $in: doc.imageIds }, ...VISIBLE }).select("image_url title alt").lean();
  if (!images.length) return null;
  const byId = new Map(images.map((i) => [String(i._id), i]));
  const ordered = doc.imageIds.map((i) => byId.get(String(i))).filter((i) => i !== undefined);
  const cover = byId.get(String(doc.coverId)) ?? ordered[0];
  return {
    name: doc.name,
    slug: doc.slug,
    description: doc.description,
    cover: cover.image_url,
    images: ordered.map((i) => ({ id: String(i._id), image_url: i.image_url, title: i.title ?? "", alt: i.alt ?? "" })),
    transformations: doc.transformationId ? await publicTransformations({ _id: doc.transformationId }) : [],
  };
}

export async function movedAlbum(slug: string) {
  await connectDB();
  return (await Album.findOne({ previousSlugs: slug, published: true }).select("slug"))?.slug ?? null;
}

/* ---------------- Before & after ---------------- */

export async function listTransformations() {
  await connectDB();
  const docs = await Transformation.find().sort({ order: 1, createdAt: -1 }).lean();
  const images = await Image.find({ _id: { $in: docs.flatMap((d) => [d.beforeId, d.afterId]) } })
    .select("image_url")
    .lean();
  const urls = new Map(images.map((i) => [String(i._id), i.image_url]));
  return docs.map(({ _id, ...d }) => ({
    ...d,
    id: String(_id),
    before: urls.get(String(d.beforeId)) ?? "",
    after: urls.get(String(d.afterId)) ?? "",
  }));
}

export async function saveTransformation(id: string | null, body: Body) {
  await connectDB();
  const existing = id ? await Transformation.findById(id) : null;
  if (id && !existing) throw new ApiError(404, "Comparison not found");
  const update: Body = {};
  for (const key of ["beforeId", "afterId"] as const) {
    if (!id || key in body) {
      if (!isValidObjectId(body[key]) || !(await Image.exists({ _id: body[key], deletedAt: null }))) {
        throw new ApiError(400, "Choose both a before and an after photograph");
      }
      update[key] = body[key];
    }
  }
  const before = String(update.beforeId ?? existing?.beforeId);
  if (before === String(update.afterId ?? existing?.afterId)) {
    throw new ApiError(400, "Before and after must be different photographs");
  }
  if ("title" in body) update.title = String(body.title).trim().slice(0, 100);
  if ("consent" in body) update.consent = Boolean(body.consent);
  if ("published" in body) update.published = Boolean(body.published);
  if ((update.published ?? existing?.published) && !(update.consent ?? existing?.consent)) {
    throw new ApiError(400, "Confirm you have permission to publish these photographs");
  }
  await cleanLinks(body, update);
  return id ? Transformation.findByIdAndUpdate(id, update, { returnDocument: "after" }) : Transformation.create(update);
}

export async function reorderTransformations(order: unknown) {
  await connectDB();
  await Promise.all(ids(order).map((id, index) => Transformation.updateOne({ _id: id }, { order: index })));
}

export async function deleteTransformation(id: string) {
  await connectDB();
  if (!(await Transformation.findByIdAndDelete(id))) throw new ApiError(404, "Comparison not found");
}

export type PublicTransformation = { id: string; title: string; before: string; after: string; categories: string[] };

export async function publicTransformations(match: object = {}): Promise<PublicTransformation[]> {
  await connectDB();
  const docs = await Transformation.find({ ...match, published: true, consent: true })
    .sort({ order: 1, createdAt: -1 })
    .limit(50)
    .lean();
  if (!docs.length) return [];
  // A photograph the owner has hidden stays hidden, unless it exists only for comparisons.
  const images = await Image.find({
    _id: { $in: docs.flatMap((d) => [d.beforeId, d.afterId]) },
    deletedAt: null,
    $or: [{ published: { $ne: false } }, { comparisonOnly: true }],
  })
    .select("image_url")
    .lean();
  const urls = new Map(images.map((i) => [String(i._id), i.image_url]));
  return docs.flatMap((d) => {
    const before = urls.get(String(d.beforeId));
    const after = urls.get(String(d.afterId));
    return before && after
      ? [{ id: String(d._id), title: d.title ?? "", before, after, categories: d.categories.map(String) }]
      : [];
  });
}
