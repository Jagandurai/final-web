import { isValidObjectId } from "mongoose";
import { connectDB } from "@/src/server/db/mongodb";
import { ApiError } from "@/src/server/http/errors";
import { BulkChange, Category, Tag } from "@/src/server/models";
import { Image, type ImageType } from "@/src/server/models/Image";
import { legacyType } from "./category.service";

const strings = (value: unknown) => (Array.isArray(value) ? [...new Set(value.map(String))] : []);

/** The changes asked for, limited to categories and tags that exist. */
async function cleanChanges(body: Record<string, unknown>) {
  const categories = async (value: unknown) => {
    const wanted = strings(value).filter((id) => isValidObjectId(id));
    const found = await Category.find({ _id: { $in: wanted } }).select("_id").lean();
    if (found.length !== wanted.length) throw new ApiError(400, "Category not found");
    return wanted;
  };
  const tags = async (value: unknown) => {
    const wanted = strings(value);
    const found = await Tag.find({ slug: { $in: wanted } }).select("slug").lean();
    if (found.length !== wanted.length) throw new ApiError(400, "Tag not found");
    return wanted;
  };
  return {
    addCategories: await categories(body.addCategories),
    removeCategories: await categories(body.removeCategories),
    addTags: await tags(body.addTags),
    removeTags: await tags(body.removeTags),
  };
}

/**
 * Adds and removes categories and tags on many photographs, leaving everything else alone.
 * What actually changed on each one is kept so it can be undone.
 */
export async function organise(ids: string[], body: Record<string, unknown>, email: string) {
  await connectDB();
  const change = await cleanChanges(body);
  if (!Object.values(change).some((list) => list.length)) throw new ApiError(400, "Choose something to add or remove");

  const images = await Image.find({ _id: { $in: ids } }).select("categories tags type").lean();
  const types = new Map<string, Awaited<ReturnType<typeof legacyType>>>();
  const items = [];
  const writes = [];
  for (const image of images) {
    const categories = (image.categories ?? []).map(String);
    const tags = image.tags ?? [];
    const addedCategories = change.addCategories.filter((c) => !categories.includes(c));
    const removedCategories = change.removeCategories.filter((c) => categories.includes(c));
    const addedTags = change.addTags.filter((t) => !tags.includes(t));
    const removedTags = change.removeTags.filter((t) => tags.includes(t));
    if (!addedCategories.length && !removedCategories.length && !addedTags.length && !removedTags.length) continue;

    const next = [...categories.filter((c) => !removedCategories.includes(c)), ...addedCategories];
    let type = image.type;
    if (addedCategories.length || removedCategories.length) {
      const key = `${next.join()}|${image.type}`;
      if (!types.has(key)) types.set(key, await legacyType(next, image.type));
      type = types.get(key)!;
    }
    writes.push({
      updateOne: {
        filter: { _id: image._id },
        update: {
          $set: {
            ...((addedCategories.length || removedCategories.length) && { categories: next }),
            ...((addedTags.length || removedTags.length) && { tags: [...tags.filter((t) => !removedTags.includes(t)), ...addedTags] }),
            type,
          },
        },
      },
    });
    items.push({ id: String(image._id), addedCategories, removedCategories, addedTags, removedTags, typeBefore: image.type, typeAfter: type });
  }
  if (!items.length) return { changed: 0, undoId: null };
  // Recorded before writing, so a half-finished update can still be undone.
  const record = await BulkChange.create({ email, items, count: items.length });
  await Image.bulkWrite(writes as never);
  return { changed: items.length, undoId: String(record._id) };
}

/** The most recent change that can still be undone. */
export async function lastChange() {
  await connectDB();
  const doc = await BulkChange.findOne({ undone: false }).sort({ createdAt: -1, _id: -1 }).select("count email createdAt").lean();
  return doc ? { id: String(doc._id), count: doc.count, email: doc.email, at: doc.createdAt } : null;
}

/** The most recently undone change, which can be redone. */
export async function lastUndone() {
  await connectDB();
  const doc = await BulkChange.findOne({ undone: true }).sort({ undoneAt: -1, _id: -1 }).select("count").lean();
  return doc ? { id: String(doc._id), count: doc.count } : null;
}

/** Applies an undone change again. Categories and tags that no longer exist are skipped. */
export async function redoChange(id: string) {
  await connectDB();
  const record = await BulkChange.findOneAndUpdate({ _id: id, undone: true }, { undone: false, undoneAt: null });
  if (!record) throw new ApiError(404, "This change was already redone");
  type Item = {
    id: string;
    addedCategories: string[];
    removedCategories: string[];
    addedTags: string[];
    removedTags: string[];
    typeBefore: string;
    typeAfter: string;
    metaBefore?: Record<string, string>;
    metaAfter?: Record<string, string>;
  };
  const existing = {
    categories: new Set((await Category.find().select("_id").lean()).map((c) => String(c._id))),
    tags: new Set((await Tag.find().select("slug").lean()).map((t) => t.slug)),
  };
  for (const item of record.items as unknown as Item[]) {
    const where = { _id: item.id };
    await Image.updateOne(where, { $pull: { categories: { $in: item.removedCategories }, tags: { $in: item.removedTags } } });
    await Image.updateOne(where, {
      $addToSet: {
        categories: { $each: item.addedCategories.filter((c) => existing.categories.has(c)) },
        tags: { $each: item.addedTags.filter((t) => existing.tags.has(t)) },
      },
    });
    // Generated text comes back only where nobody has edited it since the undo.
    for (const [field, after] of Object.entries(item.metaAfter ?? {})) {
      await Image.updateOne({ ...where, [field]: item.metaBefore?.[field] }, { [field]: after });
    }
    if (item.typeBefore !== item.typeAfter) await Image.updateOne({ ...where, type: item.typeBefore as ImageType }, { type: item.typeAfter as ImageType });
  }
  return { changed: record.count };
}

/** Reverses only what that change did: later edits to other categories and tags stay. */
export async function undoChange(id: string) {
  await connectDB();
  const record = await BulkChange.findOneAndUpdate({ _id: id, undone: false }, { undone: true, undoneAt: new Date() });
  if (!record) throw new ApiError(404, "This change was already undone");
  type Item = {
    id: string;
    addedCategories: string[];
    removedCategories: string[];
    addedTags: string[];
    removedTags: string[];
    typeBefore: string;
    typeAfter: string;
    metaBefore?: Record<string, string>;
    metaAfter?: Record<string, string>;
  };
  const existing = {
    categories: new Set((await Category.find().select("_id").lean()).map((c) => String(c._id))),
    tags: new Set((await Tag.find().select("slug").lean()).map((t) => t.slug)),
  };
  for (const item of record.items as unknown as Item[]) {
    const where = { _id: item.id };
    // $pull and $addToSet on one field cannot share an update.
    await Image.updateOne(where, { $pull: { categories: { $in: item.addedCategories }, tags: { $in: item.addedTags } } });
    await Image.updateOne(where, {
      $addToSet: {
        categories: { $each: item.removedCategories.filter((c) => existing.categories.has(c)) },
        tags: { $each: item.removedTags.filter((t) => existing.tags.has(t)) },
      },
    });
    // Generated text goes back only where nobody has edited it since.
    for (const [field, was] of Object.entries(item.metaBefore ?? {})) {
      await Image.updateOne({ ...where, [field]: item.metaAfter?.[field] }, { [field]: was });
    }
    if (item.typeBefore !== item.typeAfter) await Image.updateOne({ ...where, type: item.typeAfter as ImageType }, { type: item.typeBefore as ImageType });
  }
  return { changed: record.count };
}
