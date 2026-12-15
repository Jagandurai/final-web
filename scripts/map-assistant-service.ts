/**
 * One-time setup for the Beauty Assistant, safe to run again: unmapped top-level categories
 * answer "service", and a service question is added if the owner has none. Images are not touched.
 */
import mongoose from "mongoose";
import { connectDB } from "../src/server/db/mongodb";
import { Category } from "../src/server/models";
import { readSettings, saveSettings } from "../src/server/services/settings.service";

async function main() {
  await connectDB();
  console.log(`Database: ${mongoose.connection.db!.databaseName}`);
  const mapped = await Category.updateMany({ parent: null, dimension: { $in: ["", null] } }, { dimension: "service" });
  console.log(`Categories mapped to "service": ${mapped.modifiedCount}`);
  const { assistant } = await readSettings();
  if (!assistant.questions.length) {
    const question = { dimension: "service", text: "What service are you looking for?", optional: true, multiple: true, enabled: true, showIfDimension: "", showIfValue: "", options: [] };
    await saveSettings({ assistant: { questions: [question] } });
    console.log("Added the service question (editable in Settings)");
  }
  await mongoose.disconnect();
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
