/** Turns each image's legacy `type` into a dynamic category. Only ever adds; safe to run again. */
import mongoose from "mongoose";
import { Category } from "../../src/server/models";
import { Image } from "../../src/server/models/Image";

export async function migrateCategories(apply: boolean) {
  const plan: { type: string; images: number; createsCategory: boolean }[] = [];
  const types: string[] = await Image.distinct("type");
  // makeup and hairstyle first so they keep their place in the filters.
  const order = ["makeup", "hairstyle"];
  types.sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));

  for (const [index, type] of types.entries()) {
    if (!type || type === "other") continue;
    const pending = { type: type as never, categories: { $exists: false } };
    const images = await Image.countDocuments(pending);
    let category = await Category.findOne({ slug: type });
    plan.push({ type, images, createsCategory: !category });
    if (!apply) continue;
    category ??= await Category.create({
      name: type[0].toUpperCase() + type.slice(1),
      slug: type,
      published: true,
      order: index + 1,
    });
    // Native driver: no timestamps touched, nothing else rewritten.
    await Image.collection.updateMany(pending, { $set: { categories: [category._id as mongoose.Types.ObjectId] } });
  }
  return plan;
}
