import { conditions } from "@/src/lib/conditions";
import { slugify } from "@/src/lib/shared";
import { SUGGESTED_DIMENSIONS } from "@/src/content/assistantVocabulary";
import { connectDB } from "@/src/server/db/mongodb";
import { ApiError } from "@/src/server/http/errors";
import { Category, Tag } from "@/src/server/models";
import { Image } from "@/src/server/models/Image";
import { catalogue } from "./assistant.service";
import { listTags, saveCategory, saveTag } from "./category.service";
import { ensureQuestion } from "./dimension.service";
import { missingFilter } from "./gallery.service";
import { readSettings } from "./settings.service";

const GALLERY = { deletedAt: null, comparisonOnly: { $ne: true } };

/** How complete the gallery information is, and which questions customers can be asked. */
export async function readiness() {
  await connectDB();
  const { assistant } = await readSettings();
  const rules = conditions(assistant.questions);
  const [{ items, photos }, total, uncategorised, untagged, categories, tags] = await Promise.all([
    catalogue(),
    Image.countDocuments(GALLERY),
    Image.countDocuments({ ...GALLERY, $or: [{ categories: { $exists: false } }, { categories: { $size: 0 } }] }),
    Image.countDocuments({ ...GALLERY, tags: { $size: 0 } }),
    Category.find({ dimension: { $nin: ["", null] } }).select("dimension").lean(),
    Tag.find({ dimension: { $nin: ["", null] } }).select("dimension").lean(),
  ]);
  const asked = assistant.questions.filter((q) => q.dimension);
  const dimensions = [...new Set([...asked.map((q) => q.dimension), ...[...categories, ...tags].map((i) => i.dimension!)])];

  const rows = await Promise.all(
    dimensions.map(async (dimension) => {
      const options = items
        .filter((i) => i.dimension === dimension)
        .map((i) => ({ label: i.label, count: photos.filter((p) => p.keys.has(i.key)).length }))
        .filter((o) => o.count);
      const keys = items.filter((i) => i.dimension === dimension).map((i) => i.key);
      const question = asked.find((q) => q.dimension === dimension);
      const rule = rules.get(dimension);
      const missing = await Image.countDocuments({ $and: [GALLERY, await missingFilter(dimension)] });
      // With no questions configured the assistant asks about every dimension by itself.
      const listed = !asked.length || Boolean(question?.enabled);
      const hidden = new Set(question?.options.filter((o) => o.hidden).map((o) => o.value));
      const shown = items.filter((i) => i.dimension === dimension && !hidden.has(i.value) && photos.some((p) => p.keys.has(i.key))).length;
      const problem = !listed
        ? question
          ? "The question is switched off."
          : "No question has been added yet."
        : shown < 2
          ? "Needs at least two answers that have published photographs."
          : "";
      return {
        dimension,
        label: SUGGESTED_DIMENSIONS.find((s) => s.dimension === dimension)?.label ?? dimension,
        photographs: photos.filter((p) => keys.some((k) => p.keys.has(k))).length,
        missing,
        options,
        condition: rule ? `${rule.parent}: ${rule.values.join(", ")}` : "",
        ready: !problem,
        problem,
      };
    }),
  );
  return { total, categorised: total - uncategorised, uncategorised, tagged: total - untagged, untagged, dimensions: rows };
}

/** Creates only what the administrator ticked, and the question that will offer it. */
export async function createSuggestions(body: Record<string, unknown>) {
  await connectDB();
  const suggestion = SUGGESTED_DIMENSIONS.find((s) => s.dimension === body.dimension);
  if (!suggestion) throw new ApiError(400, "Unknown kind of question");
  const names = (Array.isArray(body.names) ? body.names : []).map((n) => String(n).trim()).filter(Boolean).slice(0, 30);
  if (!names.length) throw new ApiError(400, "Tick at least one option");
  const { dimension } = suggestion;
  const [categories, tags] = await Promise.all([Category.find().select("slug name dimension").lean(), listTags()]);
  let created = 0;
  for (const name of names) {
    const slug = slugify(name);
    const category = categories.find((c) => c.slug === slug);
    const tag = tags.find((t) => t.slug === slug);
    const taken = category?.dimension || tag?.dimension;
    if (taken && taken !== dimension) throw new ApiError(409, `“${name}” already answers “${taken}”`);
    if (taken) continue;
    if (category) await saveCategory(String(category._id), { dimension });
    else if (tag) await saveTag(tag.id, tag.name, dimension);
    // Services are categories, like the existing ones; the rest are tags.
    else if (dimension === "service") await saveCategory(null, { name, dimension, published: true, enabled: true });
    else await saveTag(null, name, dimension);
    created++;
  }
  await ensureQuestion(dimension, suggestion.question, String(body.onlyFor ?? ""));
  return { created };
}
