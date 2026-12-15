// Re-insert missing records from a backup. Never overwrites. Dry run by default.
//   BACKUP_PASSPHRASE=... npm run db:restore -- backups/<folder>/database.enc [--apply]
import { readFile } from "node:fs/promises";
import { requireEnv } from "../src/server/env";
import { insertMissing, open } from "./lib/data";

async function main() {
  const file = process.argv.slice(2).find((a) => a !== "--apply");
  if (!file) throw new Error("Usage: db:restore -- <database.enc> [--apply]");
  const apply = process.argv.includes("--apply");
  const dump = open(await readFile(file), requireEnv("BACKUP_PASSPHRASE"));
  const result = await insertMissing(requireEnv("MONGO_URI"), dump, apply);
  console.log(apply ? "Inserted:" : "[dry run] Would insert:", result);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
