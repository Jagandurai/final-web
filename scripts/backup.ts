// Encrypted, read-only backup of the database and a Cloudinary inventory.
//   SOURCE_MONGO_URI=... BACKUP_PASSPHRASE=... npm run db:backup
import { mkdir, writeFile } from "node:fs/promises";
import { v2 as cloudinary } from "cloudinary";
import { requireEnv } from "../src/server/env";
import { COLLECTIONS, readCollections, seal } from "./lib/data";

async function main() {
  const passphrase = requireEnv("BACKUP_PASSPHRASE");
  const dir = `backups/${new Date().toISOString().replace(/[:.]/g, "-")}`;
  await mkdir(dir, { recursive: true });

  const dump = await readCollections(requireEnv("SOURCE_MONGO_URI"), COLLECTIONS);
  await writeFile(`${dir}/database.enc`, seal(dump, passphrase));
  console.log("Database:", Object.fromEntries(Object.entries(dump).map(([k, v]) => [k, v.length])));

  cloudinary.config({
    cloud_name: requireEnv("CLOUDINARY_CLOUD_NAME"),
    api_key: requireEnv("CLOUDINARY_API_KEY"),
    api_secret: requireEnv("CLOUDINARY_API_SECRET"),
  });
  const inventory = [];
  let cursor: string | undefined;
  do {
    const page = await cloudinary.api.resources({ type: "upload", max_results: 500, next_cursor: cursor });
    for (const r of page.resources) {
      inventory.push({ public_id: r.public_id, url: r.secure_url, bytes: r.bytes, format: r.format, created_at: r.created_at });
    }
    cursor = page.next_cursor;
  } while (cursor);
  await writeFile(`${dir}/cloudinary-inventory.json`, JSON.stringify(inventory, null, 2));
  console.log(`Cloudinary assets listed: ${inventory.length}. Saved in ${dir} (image files are not included).`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
