// Grant staff access. Dry run by default:
//   npm run seed:users -- admin someone@example.com            (preview)
//   npm run seed:users -- admin someone@example.com --apply    (write)
import mongoose from "mongoose";
import { connectDB } from "../src/server/db/mongodb";
import { AllowedUser } from "../src/server/models/AllowedUser";

async function main() {
  const apply = process.argv.includes("--apply");
  const [role, ...emails] = process.argv.slice(2).filter((a) => a !== "--apply");
  if ((role !== "admin" && role !== "editor") || emails.length === 0) {
    throw new Error("Usage: seed:users -- <admin|editor> <email...> [--apply]");
  }
  await connectDB();
  for (const email of emails.map((e) => e.trim().toLowerCase())) {
    const existing = await AllowedUser.findOne({ email }).lean();
    console.log(`${apply ? "" : "[dry run] "}${existing ? `update (was ${existing.role})` : "create"}: ${email} -> ${role}`);
    if (apply) await AllowedUser.updateOne({ email }, { $set: { email, role, isActive: true } }, { upsert: true });
  }
  await mongoose.disconnect();
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
