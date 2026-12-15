// Copy gallery records into the development database. Dry run by default.
//   SOURCE_MONGO_URI=<read-only production user> npm run db:copy-gallery [-- --apply]
import { requireEnv } from "../src/server/env";
import { copyGallery } from "./lib/data";

async function main() {
  const apply = process.argv.includes("--apply");
  const result = await copyGallery(requireEnv("SOURCE_MONGO_URI"), requireEnv("MONGO_URI"), apply);
  console.log(apply ? "Inserted:" : "[dry run] Would insert:", result);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
