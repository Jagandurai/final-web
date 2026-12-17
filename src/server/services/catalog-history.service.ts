import { connectDB } from "@/src/server/db/mongodb";
import { ApiError } from "@/src/server/http/errors";
import { CatalogChange, Category, Tag } from "@/src/server/models";
import { Image } from "@/src/server/models/Image";
import { removeCategory, removeTag } from "./category.service";

type Doc = Record<string, unknown>;
type Record_ = { kind: string; action: string; targetId: string; before?: Doc; after?: Doc; data?: Doc };
const list = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);

/** The change Undo would reverse and the one Redo would apply again. */
export async function catalogHistory() {
  await connectDB();
  const undo = await CatalogChange.findOne({ undone: false }).sort({ createdAt: -1, _id: -1 }).select("label").lean();
  const redo = await CatalogChange.findOne({ undone: true }).sort({ undoneAt: -1, _id: -1 }).select("label").lean();
  const view = (d: { _id: unknown; label?: string | null } | null) => (d ? { id: String(d._id), label: d.label ?? "" } : null);
  return { undo: view(undo), redo: view(redo) };
}

/** Sets the given fields; a field that was absent before is removed again. */
async function setFields(model: typeof Category | typeof Tag, id: string, fields: Doc = {}) {
  const set: Doc = {};
  const unset: Doc = {};
  for (const [key, value] of Object.entries(fields)) (value === undefined ? unset : set)[key] = value === undefined ? "" : value;
  await (model as typeof Category).updateOne({ _id: id }, { ...(Object.keys(set).length && { $set: set }), ...(Object.keys(unset).length && { $unset: unset }) });
}

async function flip(id: string, undoing: boolean) {
  await connectDB();
  const record = await CatalogChange.findOneAndUpdate(
    { _id: id, undone: !undoing },
    undoing ? { undone: true, undoneAt: new Date() } : { undone: false, undoneAt: null },
  );
  if (!record) throw new ApiError(404, undoing ? "This change was already undone" : "This change was already redone");
  const r = record as unknown as Record_;
  const model = r.kind === "category" ? Category : Tag;
  const data = r.data ?? {};
  try {
    if (r.action === "update") {
      await setFields(model, r.targetId, undoing ? r.before : r.after);
    } else if (r.kind === "category" && undoing) {
      const back = r.before as Doc;
      if (!(await Category.exists({ _id: r.targetId }))) await Category.create(back);
      await Image.updateMany({ _id: { $in: list(data.imageIds) } }, { $addToSet: { categories: r.targetId } });
      await Tag.updateMany({ _id: { $in: list(data.tagIds) } }, { $addToSet: { categories: r.targetId } });
      if (data.moveTo) {
        await Image.updateMany({ _id: { $in: list(data.movedImageIds) } }, { $pull: { categories: data.moveTo } });
        await Tag.updateMany({ _id: { $in: list(data.movedTagIds) } }, { $pull: { categories: data.moveTo } });
      }
      await Category.updateMany({ _id: { $in: list(data.childIds) } }, { parent: r.targetId });
    } else if (r.kind === "category") {
      const moveTo = data.moveTo && (await Category.exists({ _id: String(data.moveTo) })) ? String(data.moveTo) : null;
      await removeCategory(r.targetId, moveTo, data.parent ? String(data.parent) : null);
    } else if (undoing) {
      const back = r.before as Doc;
      if (!(await Tag.exists({ slug: String(back.slug) }))) await Tag.create(back);
      await Image.updateMany({ _id: { $in: list(data.imageIds) } }, { $addToSet: { tags: back.slug } });
    } else {
      await removeTag(r.targetId);
    }
  } catch (error) {
    // Put the record back so it can be tried again.
    await CatalogChange.updateOne({ _id: id }, undoing ? { undone: false, undoneAt: null } : { undone: true, undoneAt: new Date() });
    const clash = (error as { code?: number }).code === 11000;
    throw new ApiError(clash ? 409 : 500, clash ? "Another item now uses that name or address, so this cannot be applied." : "Could not apply this change");
  }
  return { ok: true };
}

export const undoCatalogChange = (id: string) => flip(id, true);
export const redoCatalogChange = (id: string) => flip(id, false);
