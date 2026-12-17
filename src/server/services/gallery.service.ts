import { cache } from "react";
import mongoose, { Types } from "mongoose";
import { connectDB } from "@/src/server/db/mongodb";
import { ApiError } from "@/src/server/http/errors";
import { Category, Tag } from "@/src/server/models";
import { Image } from "@/src/server/models/Image";
import { conditions } from "@/src/lib/conditions";
import { subtree, VISIBLE } from "./category.service";
import { readSettings } from "./settings.service";

export function assertImageId(id: string) {
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(400, "Invalid image id");
}

/** Uploader addresses and internal fields are not part of the public gallery. */
const PUBLIC_FIELDS = "-uploaded_by -hash -deletedAt";

/** Folders a shared look can live in; checked by exact match so the unique index is used. */
const LOOK_FOLDERS = ["gallery/", "app/gallery/", "nonprod/gallery/", "nonprod/gallery/migrated/", ""];
const lookIds = (slug: string) => LOOK_FOLDERS.map((f) => f + slug.slice(0, 120));

const list = (value: string | null, max = 100) => (value ?? "").split(",").filter(Boolean).slice(0, max);
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Search over title, description, tags, category names and reference code. */
export async function searchFilter(q: string) {
  const term = q.trim().slice(0, 60);
  if (!term) return null;
  const rx = new RegExp(escapeRegex(term), "i");
  const [categories, tags] = await Promise.all([
    Category.find({ name: rx }).select("_id"),
    Tag.find({ name: rx }).select("slug"),
  ]);
  const or: object[] = [
    { title: rx },
    { description: rx },
    { type: rx },
    { tags: { $in: [rx, ...tags.map((t) => t.slug)] } },
    { categories: { $in: categories.map((c) => c._id) } },
  ];
  const ref = /^(?:ll-)?([0-9a-f]{6})$/i.exec(term);
  if (ref) or.push({ $expr: { $eq: [{ $substrBytes: [{ $toString: "$_id" }, 18, 6] }, ref[1].toLowerCase()] } });
  return { $or: or };
}

/** Matches the named categories (slug or id) including their subcategories. */
export async function categoryFilter(keys: string[]) {
  const rows = await Category.find().select("slug parent").lean();
  const ids = keys.flatMap((key) => {
    const row = rows.find((r) => r.slug === key || String(r._id) === key);
    return row ? subtree(rows as never, String(row._id)) : [];
  });
  return { categories: { $in: ids.map((id) => new Types.ObjectId(id)) } };
}

/**
 * Parameters named after a dimension (?occasion=wedding&style=traditional): any value
 * within a dimension, every dimension together.
 */
async function facetFilters(query: URLSearchParams) {
  const keys = [...new Set(query.keys())];
  if (!keys.length) return [];
  const [categories, tags] = await Promise.all([
    Category.find({ dimension: { $in: keys, $ne: "" } }).select("slug dimension").lean(),
    Tag.find({ dimension: { $in: keys, $ne: "" } }).select("slug dimension").lean(),
  ]);
  const known = new Set([...categories, ...tags].map((item) => item.dimension!));
  if (!known.size) return [];
  const facet = async (dimension: string, wanted: string[]) => {
    const inCategories = categories.filter((c) => c.dimension === dimension && wanted.includes(c.slug)).map((c) => c.slug);
    const inTags = tags.filter((t) => t.dimension === dimension && wanted.includes(t.slug)).map((t) => t.slug);
    return { $or: [await categoryFilter(inCategories), { tags: { $in: inTags } }] };
  };
  const rules = conditions((await readSettings()).assistant.questions);
  return Promise.all(
    [...known].map(async (dimension) => {
      const own = await facet(dimension, list(query.get(dimension), 20));
      // A conditional filter (technique for makeup) must not remove the other branch (hairstyles).
      const rule = rules.get(dimension);
      if (!rule || !known.has(rule.parent)) return own;
      const others = list(query.get(rule.parent), 20).filter((v) => !rule.values.includes(v));
      if (!others.length) return own;
      return { $or: [own, { $and: [await facet(rule.parent, others), { $nor: [await facet(rule.parent, rule.values)] }] }] };
    }),
  );
}

/**
 * Photographs with nothing mapped to the dimension. A conditional one (technique for makeup)
 * only counts photographs of its own branch. "any" means missing at least one configured dimension.
 */
export async function missingFilter(dimension: string): Promise<object> {
  const [categories, tags, settings] = await Promise.all([
    Category.find({ dimension: { $nin: ["", null] } }).select("slug dimension").lean(),
    Tag.find({ dimension: { $nin: ["", null] } }).select("slug dimension").lean(),
    readSettings(),
  ]);
  const rules = conditions(settings.assistant.questions);
  const slugs = (rows: { slug: string; dimension?: string | null }[], d: string, only?: string[]) =>
    rows.filter((r) => r.dimension === d && (!only || only.includes(r.slug))).map((r) => r.slug);
  const has = async (d: string, only?: string[]) => ({
    $or: [await categoryFilter(slugs(categories, d, only)), { tags: { $in: slugs(tags, d, only) } }],
  });
  const missing = async (d: string) => {
    const rule = rules.get(d);
    return { $and: [{ $nor: [await has(d)] }, ...(rule ? [await has(rule.parent, rule.values)] : [])] };
  };
  if (dimension !== "any") return missing(dimension);
  const all = [...new Set([...settings.assistant.questions.map((q) => q.dimension), ...[...categories, ...tags].map((r) => r.dimension!)])].filter(Boolean);
  return all.length ? { $or: await Promise.all(all.map(missing)) } : {};
}

async function publicFilter(query: URLSearchParams) {
  const and: object[] = [VISIBLE, ...(await facetFilters(query))];
  const type = query.get("type");
  if (type && type !== "all") and.push({ type });
  const categories = list(query.get("category"), 20);
  if (categories.length) and.push(await categoryFilter(categories));
  const tags = list(query.get("tag"), 20);
  if (tags.length) and.push({ tags: { $in: tags } });
  if (query.has("ids")) {
    and.push({ _id: { $in: list(query.get("ids"), 500).filter((id) => Types.ObjectId.isValid(id)) } });
  }
  const look = query.get("look");
  // Exact ids use the unique public_id index; the regex only covers folders not listed in LOOK_FOLDERS.
  if (look) and.push({ $or: [{ public_id: { $in: lookIds(look) } }, { public_id: new RegExp(`(^|/)${escapeRegex(look.slice(0, 120))}$`) }] });
  const search = await searchFilter(query.get("q") ?? "");
  if (search) and.push(search);
  return { $and: and };
}

export async function listImages(query: URLSearchParams) {
  await connectDB();
  const filter = await publicFilter(query);
  const page = Math.max(1, Math.min(100_000, parseInt(query.get("page") ?? "", 10) || 1));
  const limit = Math.max(1, Math.min(100, parseInt(query.get("limit") ?? "", 10) || 12));
  const createdAt = query.get("sort") === "oldest" ? 1 : -1;
  const sort = { isPinned: -1, pinnedAt: -1, isFeatured: -1, order: 1, createdAt } as const;

  const seed = query.get("sort") === "oldest" ? null : query.get("seed")?.slice(0, 32);
  const total = await Image.countDocuments(filter);
  const pages = Math.ceil(total / limit);
  let data;
  if (seed) {
    /* A fixed random order per seed: the same seed gives the same sequence on every page, so new uploads never shuffle what was already seen. */
    const hash = (id: string) => { let h = 2166136261; for (const ch of seed + id) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
    const rows = await Image.find(filter).select("_id isPinned").lean();
    const ids = rows
      .map((r) => ({ id: String(r._id), pin: r.isPinned ? 0 : 1, h: hash(String(r._id)) }))
      .sort((a, b) => a.pin - b.pin || a.h - b.h || (a.id < b.id ? -1 : 1))
      .slice((page - 1) * limit, page * limit)
      .map((r) => r.id);
    const found = await Image.find({ _id: { $in: ids } }).select(PUBLIC_FIELDS);
    const byId = new Map(found.map((d) => [String(d._id), d]));
    data = ids.flatMap((id) => byId.get(id) ?? []);
  } else {
    data = await Image.find(filter)
      .select(PUBLIC_FIELDS)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit);
  }

  return {
    data,
    pagination: { page, limit, total, pages, hasNextPage: page < pages, hasPrevPage: page > 1 },
  };
}

/** How many photographs the gallery would show for these filters: the same query the gallery runs. */
export async function countMatching(query: URLSearchParams) {
  await connectDB();
  return Image.countDocuments(await publicFilter(query));
}

/** Ids of everything matching the current filters, for "select all" (capped). */
export async function matchingIds(query: URLSearchParams, cap = 200) {
  await connectDB();
  const docs = await Image.find(await publicFilter(query)).select("_id").sort({ createdAt: -1 }).limit(cap).lean();
  return docs.map((d) => String(d._id));
}

export async function listTypes() {
  await connectDB();
  return Image.distinct("type", VISIBLE);
}

/** A published, undeleted image. */
export async function getImage(id: string) {
  assertImageId(id);
  await connectDB();
  const image = await Image.findOne({ _id: id, ...VISIBLE }).select(PUBLIC_FIELDS);
  if (!image) throw new ApiError(404, "Image not found");
  return image;
}

/**
 * One published photograph for a shared link, found through the public_id index (no gallery scan).
 * Wrapped in React cache() so page and metadata share a single query per request.
 */
export const getPublicLook = cache(async (slug: string) => {
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(slug)) return null;
  await connectDB();
  const fields = "image_url title alt description public_id";
  const exact = await Image.findOne({ public_id: { $in: lookIds(slug) }, ...VISIBLE }).select(fields).lean();
  const image = exact ?? (await Image.findOne({ public_id: new RegExp(`(^|/)${escapeRegex(slug)}$`), ...VISIBLE }).select(fields).lean());
  return image ? { id: String(image._id), image_url: image.image_url, title: image.title || "", alt: image.alt || "", description: image.description || "" } : null;
});
