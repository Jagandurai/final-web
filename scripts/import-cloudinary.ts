// Import Cloudinary `gallery/` assets that have no database record. Never updates or deletes.
// Dry run by default; add --apply to insert.
import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";
import { connectDB } from "../src/server/db/mongodb";
import { requireEnv } from "../src/server/env";
import { IMAGE_TYPES, Image } from "../src/server/models/Image";

async function main() {
  const apply = process.argv.includes("--apply");
  cloudinary.config({
    cloud_name: requireEnv("CLOUDINARY_CLOUD_NAME"),
    api_key: requireEnv("CLOUDINARY_API_KEY"),
    api_secret: requireEnv("CLOUDINARY_API_SECRET"),
  });
  await connectDB();
  let cursor: string | undefined;
  let missing = 0;
  do {
    const page = await cloudinary.api.resources({ type: "upload", prefix: "gallery", max_results: 100, next_cursor: cursor });
    for (const asset of page.resources) {
      if (await Image.exists({ public_id: asset.public_id })) continue;
      missing++;
      console.log(`${apply ? "insert" : "[dry run] would insert"}: ${asset.public_id}`);
      if (apply) {
        const type = IMAGE_TYPES.find((t) => asset.public_id.toLowerCase().includes(t)) ?? "other";
        await Image.create({ image_url: asset.secure_url, public_id: asset.public_id, type, uploaded_by: "migration-script", createdAt: new Date(asset.created_at) });
      }
    }
    cursor = page.next_cursor;
  } while (cursor);
  console.log(`${missing} asset(s) without a record`);
  await mongoose.disconnect();
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
