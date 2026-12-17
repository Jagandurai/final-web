import { isValidObjectId, Types } from "mongoose";
import { connectDB } from "@/src/server/db/mongodb";
import { ApiError } from "@/src/server/http/errors";
import { Category, Tag } from "@/src/server/models";
import { IMAGE_TYPES, type ImageType, Image } from "@/src/server/models/Image";
import { slugify, type PublicCategory } from "@/src/lib/shared";
import { getSettings } from "./settings.service";
import { logCatalogChange } from "./catalog-log";

export const VISIBLE = { published: { $ne: false }, deletedAt: null };

export type CategorySeo = {
  title?: string;
  description?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  noindex?: boolean;
  keywords?: string[];
};

type Row = {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  parent?: Types.ObjectId | null;
  published: boolean;
  enabled: boolean;
  order: number;
  description: string;
  coverImage: string;
  previousSlugs: string[];
  dimension?: string;
  seo: CategorySeo;
};

async function allRows() {
  await connectDB();
  return (await Category.find().sort({ order: 1, name: 1 }).lean()) as unknown as Row[];
}

/** The category and everything below it. */
export function subtree(rows: { _id: Types.ObjectId; parent?: Types.ObjectId | null }[], id: string) {
  const ids = new Set([id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const row of rows) {
      const own = String(row._id);
      if (!ids.has(own) && row.parent && ids.has(String(row.parent))) {
        ids.add(own);
        grew = true;
      }
    }
  }
  return [...ids];
}

/** Published and enabled, with every ancestor the same. */
function liveRows(rows: Row[]) {
  const byId = new Map(rows.map((r) => [String(r._id), r]));
  return rows.filter((row) => {
    let current: Row | undefined = row;
    for (let depth = 0; current && depth <= rows.length; depth++) {
      if (!current.published || !current.enabled) return false;
      if (!current.parent) return true;
      current = byId.get(String(current.parent));
    }
    return false;
  });
}

async function imageStats(match: object) {
  const images = await Image.find({ ...match, categories: { $exists: true } })
    .select("categories image_url")
    .sort({ createdAt: -1 })
    .lean();
  return (ids: string[]) => {
    const wanted = new Set(ids);
    const found = images.filter((i) => i.categories?.some((c) => wanted.has(String(c))));
    return { count: found.length, first: found[0]?.image_url ?? "" };
  };
}

export async function publicCategories(includeEmpty?: boolean): Promise<(PublicCategory & { seo: CategorySeo })[]> {
  const rows = liveRows(await allRows());
  const showEmpty = includeEmpty ?? (await getSettings()).gallery.showEmptyCategories;
  const stats = await imageStats(VISIBLE);
  return rows
    .map((row) => {
      const { count, first } = stats(subtree(rows, String(row._id)));
      return {
        id: String(row._id),
        name: row.name,
        slug: row.slug,
        parent: row.parent ? String(row.parent) : null,
        dimension: row.dimension ?? "",
        description: row.description,
        cover: row.coverImage || first,
        count,
        seo: JSON.parse(JSON.stringify(row.seo ?? {})) as CategorySeo,
      };
    })
    .filter((c) => showEmpty || c.count > 0);
}

/** A slug that used to belong to a category, for redirects after renaming. */
export async function movedSlug(slug: string) {
  const rows = liveRows(await allRows());
  return rows.find((r) => r.previousSlugs?.includes(slug))?.slug ?? null;
}

export async function adminCategories() {
  const rows = await allRows();
  const stats = await imageStats({ deletedAt: null });
  return rows.map(({ _id, parent, ...rest }) => ({
    ...rest,
    id: String(_id),
    parent: parent ? String(parent) : null,
    count: stats(subtree(rows, String(_id))).count,
  }));
}

const text = (value: unknown, max = 500) => String(value ?? "").trim().slice(0, max);
const https = (value: unknown) => {
  const url = text(value, 1000);
  if (url && !/^https:\/\//.test(url)) throw new ApiError(400, "Image must be an https link");
  return url;
};

/** Dimension names double as gallery URL parameters, so a few words are reserved. */
export function dimensionKey(value: unknown) {
  const key = slugify(text(value, 30));
  if (["category", "tag", "tags", "sort", "page", "limit", "ids", "q", "look", "type", "idsonly"].includes(key)) {
    throw new ApiError(400, `"${key}" cannot be used as a dimension name`);
  }
  return key;
}

/** Creates (id null) or updates a category. Only supplied fields change. */
export async function saveCategory(id: string | null, body: Record<string, unknown>) {
  const rows = await allRows();
  const existing = id ? rows.find((r) => String(r._id) === id) : undefined;
  if (id && !existing) throw new ApiError(404, "Category not found");
  const update: Record<string, unknown> = {};

  if (!id || "name" in body) {
    update.name = text(body.name, 80);
    if (!update.name) throw new ApiError(400, "Category name is required");
  }
  if (!id || body.slug) {
    const slug = slugify(text(body.slug) || text(update.name));
    if (!slug) throw new ApiError(400, "Name or URL slug must contain letters or numbers");
    if (rows.some((r) => r.slug === slug && String(r._id) !== id)) {
      throw new ApiError(409, "Another category already uses this URL slug");
    }
    update.slug = slug;
    if (existing && existing.slug !== slug) {
      update.previousSlugs = [...new Set([...(existing.previousSlugs ?? []), existing.slug])].filter((s) => s !== slug);
    }
    // A slug in active use must not also redirect somewhere else.
    await Category.updateMany({ previousSlugs: slug, ...(id && { _id: { $ne: id } }) }, { $pull: { previousSlugs: slug } });
  }
  if ("parent" in body) {
    const parent = body.parent ? String(body.parent) : null;
    if (parent) {
      if (!rows.some((r) => String(r._id) === parent)) throw new ApiError(400, "Parent category not found");
      if (id && subtree(rows, id).includes(parent)) throw new ApiError(400, "A category cannot be placed inside itself");
    }
    update.parent = parent;
  }
  if ("dimension" in body) update.dimension = dimensionKey(body.dimension);
  if ("description" in body) update.description = text(body.description);
  if ("coverImage" in body) update.coverImage = https(body.coverImage);
  if ("published" in body) update.published = Boolean(body.published);
  if ("enabled" in body) update.enabled = Boolean(body.enabled);
  if (body.seo && typeof body.seo === "object") {
    const seo = body.seo as Record<string, unknown>;
    update.seo = {
      title: text(seo.title, 120),
      description: text(seo.description, 320),
      ogTitle: text(seo.ogTitle, 120),
      ogDescription: text(seo.ogDescription, 320),
      ogImage: https(seo.ogImage),
      noindex: Boolean(seo.noindex),
      keywords: [...new Set((Array.isArray(seo.keywords) ? seo.keywords : []).map((k) => text(k, 60)).filter(Boolean))].slice(0, 20),
    };
  }
  if (!id) {
    update.order = Math.max(0, ...rows.map((r) => r.order)) + 1;
    return Category.create(update);
  }
  const saved = await Category.findByIdAndUpdate(id, update, { returnDocument: "after" });
  const was = existing as unknown as Record<string, unknown>;
  await logCatalogChange({
    kind: "category", action: "update", targetId: id, label: `Edited category “${existing!.name}”`,
    before: Object.fromEntries(Object.keys(update).map((k) => [k, was[k]])), after: update,
  });
  return saved;
}

export async function reorderCategories(ids: unknown) {
  if (!Array.isArray(ids) || !ids.every((id) => isValidObjectId(id))) throw new ApiError(400, "Invalid order");
  await connectDB();
  await Promise.all(ids.map((id, order) => Category.updateOne({ _id: id }, { order })));
}

/** Images are never deleted: they move to `moveTo`, or just lose this category. */
export async function deleteCategory(id: string, moveTo?: string) {
  const rows = await allRows();
  const row = rows.find((r) => String(r._id) === id);
  if (!row) throw new ApiError(404, "Category not found");
  if (moveTo && (moveTo === id || !rows.some((r) => String(r._id) === moveTo))) {
    throw new ApiError(400, "Choose a different category for the images");
  }
  // What this category touched, kept so a deletion can be undone.
  const imagesWith = async (filter: object) => (await Image.find(filter).select("_id").lean()).map((d) => String(d._id));
  const tagsWith = async (filter: object) => (await Tag.find(filter).select("_id").lean()).map((d) => String(d._id));
  const notMoved = moveTo ? { categories: { $ne: moveTo } } : {};
  const data = {
    moveTo: moveTo ?? null,
    parent: row.parent ? String(row.parent) : null,
    imageIds: await imagesWith({ categories: id }),
    movedImageIds: moveTo ? await imagesWith({ categories: id, ...notMoved }) : [],
    tagIds: await tagsWith({ categories: id }),
    movedTagIds: moveTo ? await tagsWith({ categories: id, ...notMoved }) : [],
    childIds: (await Category.find({ parent: id }).select("_id").lean()).map((c) => String(c._id)),
  };
  const snapshot = await Category.findById(id).lean();
  await removeCategory(id, moveTo, row.parent ? String(row.parent) : null);
  await logCatalogChange({ kind: "category", action: "delete", targetId: id, label: `Deleted category “${row.name}”`, before: snapshot as Record<string, unknown>, data });
}

/** The steps of a deletion, shared with "redo". */
export async function removeCategory(id: string, moveTo?: string | null, parent?: string | null) {
  if (moveTo) await Image.updateMany({ categories: id }, { $addToSet: { categories: moveTo } });
  await Image.updateMany({ categories: id }, { $pull: { categories: id } });
  if (moveTo) await Tag.updateMany({ categories: id }, { $addToSet: { categories: moveTo } });
  await Tag.updateMany({ categories: id }, { $pull: { categories: id } });
  await Category.updateMany({ parent: id }, { parent: parent ?? null });
  await Category.findByIdAndDelete(id);
}

/**
 * Legacy `type` follows the first category's top-level slug or name where it matches.
 * With no match the image keeps the type it has, so editing categories never wipes it.
 */
export async function legacyType(categoryIds: string[], current: ImageType = "other"): Promise<ImageType> {
  const rows = await allRows();
  let row = rows.find((r) => String(r._id) === categoryIds[0]);
  for (let i = 0; row?.parent && i < rows.length; i++) {
    const parent = String(row.parent);
    row = rows.find((r) => String(r._id) === parent);
  }
  const names = [row?.slug, row?.name].map((value) => value?.toLowerCase().replace(/[^a-z0-9]/g, ""));
  return IMAGE_TYPES.find((type) => names.includes(type)) ?? current;
}

export async function listTags() {
  await connectDB();
  return (await Tag.find().sort({ name: 1 }).lean()).map((t) => ({
    id: String(t._id),
    name: t.name,
    slug: t.slug,
    dimension: t.dimension ?? "",
    categories: (t.categories ?? []).map(String),
  }));
}

async function tagCategory(value: unknown) {
  if (!isValidObjectId(value) || !(await Category.exists({ _id: value }))) throw new ApiError(400, "Choose a category for the tag");
  return String(value);
}

/**
 * Creating a name that already exists under another category links the tag to this one too.
 * Editing with a category moves the tag to it.
 */
export async function saveTag(id: string | null, name: unknown, dimension?: unknown, category?: unknown) {
  await connectDB();
  const clean = text(name, 40);
  if (!slugify(clean)) throw new ApiError(400, "Tag name is required");
  if (id) {
    const update = {
      name: clean,
      ...(dimension !== undefined && { dimension: dimensionKey(dimension) }),
      ...(category !== undefined && { categories: [await tagCategory(category)] }),
    };
    const was = await Tag.findById(id).lean();
    const tag = await Tag.findByIdAndUpdate(id, update, { returnDocument: "after" });
    if (!tag || !was) throw new ApiError(404, "Tag not found");
    const before = was as unknown as Record<string, unknown>;
    await logCatalogChange({ kind: "tag", action: "update", targetId: id, label: `Edited tag “${was.name}”`, before: Object.fromEntries(Object.keys(update).map((k) => [k, before[k]])), after: update });
    return tag;
  }
  const link = category === undefined ? null : await tagCategory(category);
  const existing = await Tag.findOne({ slug: slugify(clean) });
  if (existing) {
    if (!link || existing.categories.some((c) => String(c) === link)) throw new ApiError(409, "Tag already exists");
    return Tag.findByIdAndUpdate(existing._id, { $addToSet: { categories: link } }, { returnDocument: "after" });
  }
  return Tag.create({ name: clean, slug: slugify(clean), dimension: dimensionKey(dimension ?? ""), categories: link ? [link] : [] });
}

export async function deleteTag(id: string) {
  await connectDB();
  const snapshot = await Tag.findById(id).lean();
  if (!snapshot) throw new ApiError(404, "Tag not found");
  const imageIds = (await Image.find({ tags: snapshot.slug }).select("_id").lean()).map((i) => String(i._id));
  await removeTag(id);
  await logCatalogChange({ kind: "tag", action: "delete", targetId: id, label: `Deleted tag “${snapshot.name}”`, before: snapshot as unknown as Record<string, unknown>, data: { imageIds } });
}

/** The steps of a tag deletion, shared with "redo". */
export async function removeTag(id: string) {
  const tag = await Tag.findByIdAndDelete(id);
  if (tag) await Image.updateMany({ tags: tag.slug }, { $pull: { tags: tag.slug } });
}
