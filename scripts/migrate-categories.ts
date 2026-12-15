// Create categories from existing image types. Dry run by default.
//   npm run db:migrate-categories [-- --apply]
import mongoose from "mongoose";
import { connectDB } from "../src/server/db/mongodb";
import { migrateCategories } from "./lib/migrate";

async function main() {
  const apply = process.argv.includes("--apply");
  await connectDB();
  console.log(`Database: ${mongoose.connection.name}`);
  console.table(await migrateCategories(apply));
  console.log(apply ? "Done." : "[dry run] Nothing was changed. Add --apply to run it.");
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error.message);
  await mongoose.disconnect();
  process.exit(1);
});
