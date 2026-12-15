/**
 * One-time, independent copy of the live gallery (`test`) into the new application's database.
 * The source is only ever read. Production Cloudinary assets are only ever read.
 *
 *   npm run migrate:gallery:dry-run           reads only; writes and uploads nothing
 *   npm run migrate:gallery -- --yes          copies; safe to run again
 *   npm run migrate:gallery:verify            reads only
 *   npm run migrate:gallery:rollback -- --yes removes only what this script created and nobody changed
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { EJSON } from "bson";
import { v2 as cloudinary } from "cloudinary";
import { MongoClient, ObjectId, type Db, type Document } from "mongodb";
import { parseMongoUri, requireEnv } from "../src/server/env";

const MODE = process.argv[2] as "dry-run" | "migrate" | "verify" | "rollback";
const CONFIRMED = process.argv.includes("--yes");
/** `--limit=2` copies only that many photographs (favourited ones first): a rehearsal to roll back. */
const LIMIT = Number(process.argv.find((a) => a.startsWith("--limit="))?.slice(8)) || 0;
/** Under nonprod/gallery/, the only place the app is allowed to delete from outside production. */
const FOLDER = "nonprod/gallery/migrated";
/** Provenance lives here, so no extra fields reach the app's documents or public API. */
const RECORDS = "migrationrecords";
const MANIFEST = "backups/migration-source-manifest.json";
const BATCH = 4;
const RENAMES = [["hd-makeup", "makeup"], ["hair-style", "hairstyle"]] as const;

type Doc = Document & { _id: ObjectId };
type Record_ = {
  _id: string;
  kind: "images" | "favorites" | "allowedusers" | "categories" | "renames";
  destId: ObjectId;
  status: "pending" | "done" | "failed";
  checksum?: string;
  sourcePublicId?: string;
  sourceUrl?: string;
  publicId?: string;
  error?: string;
  at: Date;
};

const sum = (value: unknown) => createHash("sha256").update(EJSON.stringify(value, { relaxed: false })).digest("hex");
const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

/* ---------- configuration and guards ---------- */

function config() {
  const destUri = requireEnv("MONGO_URI");
  let sourceUri = process.env.SOURCE_MONGO_URI;
  if (!sourceUri) {
    if (MODE === "migrate") throw new Error("Set SOURCE_MONGO_URI (preferably a read-only user) before migrating.");
    console.warn("! SOURCE_MONGO_URI is not set: reading the source with the application's credential (read operations only).");
    sourceUri = destUri;
  }
  const sourceDb = process.env.SOURCE_DB || "test";
  const destDb = process.env.DEST_DB || "lovelylooks_dev";
  if (sourceDb === destDb) throw new Error("Aborted: source and destination database names are identical.");
  if (!/_(dev|test|staging)$/.test(destDb)) throw new Error(`Aborted: destination "${destDb}" must end in _dev, _test or _staging.`);
  if (parseMongoUri(destUri).db !== destDb) throw new Error(`Aborted: MONGO_URI points at "${parseMongoUri(destUri).db}", not "${destDb}".`);

  const env = (name: string) => process.env[`SOURCE_${name}`] || requireEnv(name);
  const dest = { cloud_name: requireEnv("CLOUDINARY_CLOUD_NAME"), api_key: requireEnv("CLOUDINARY_API_KEY"), api_secret: requireEnv("CLOUDINARY_API_SECRET") };
  const source = { cloud_name: env("CLOUDINARY_CLOUD_NAME"), api_key: env("CLOUDINARY_API_KEY"), api_secret: env("CLOUDINARY_API_SECRET") };
  return { sourceUri, destUri, sourceDb, destDb, source, dest };
}
type Config = ReturnType<typeof config>;

/** The only access to the source: reading whole collections. */
function reader(db: Db) {
  return (name: "images" | "favorites" | "allowedusers") =>
    db.collection(name).find({}, { readPreference: "primaryPreferred" }).sort({ _id: 1 }).toArray() as Promise<Doc[]>;
}

async function sourceAssets(cfg: Config) {
  const assets = new Map<string, { bytes: number }>();
  let next_cursor: string | undefined;
  do {
    const page = await cloudinary.api.resources({ ...cfg.source, type: "upload", resource_type: "image", max_results: 500, next_cursor });
    for (const r of page.resources) assets.set(r.public_id, { bytes: r.bytes });
    next_cursor = page.next_cursor;
  } while (next_cursor);
  return assets;
}

/** Which of these databases the logged-in user can write to. */
async function writable(client: MongoClient, databases: string[]) {
  const status = await client.db("admin").command({ connectionStatus: 1, showPrivileges: true });
  const writes = ["insert", "update", "remove", "dropCollection", "dropDatabase"];
  const privileges: { resource: { db?: string; anyResource?: boolean }; actions: string[] }[] = status.authInfo.authenticatedUserPrivileges ?? [];
  if (!status.authInfo.authenticatedUsers?.length) return databases; // no login, so no restriction
  return databases.filter((name) =>
    privileges.some((p) => (p.resource.anyResource || p.resource.db === "" || p.resource.db === name) && p.actions.some((a) => writes.includes(a))),
  );
}

/** Mandatory before any write: neither login may be able to write to the source database. */
async function checkCredentials(cfg: Config, source: MongoClient, dest: MongoClient) {
  if ((await writable(source, [cfg.sourceDb, cfg.destDb])).length) throw new Error("Aborted: SOURCE_MONGO_URI is not read-only.");
  if ((await writable(dest, [cfg.sourceDb])).length) throw new Error(`Aborted: MONGO_URI can write to "${cfg.sourceDb}". Give it access to "${cfg.destDb}" only.`);
  if (!(await writable(dest, [cfg.destDb])).length) throw new Error(`Aborted: MONGO_URI cannot write to "${cfg.destDb}".`);
}

/* ---------- planning ---------- */

async function load(cfg: Config, source: Db, dest: Db) {
  const read = reader(source);
  const [images, favorites, users] = [await read("images"), await read("favorites"), await read("allowedusers")];
  const categories = (await dest.collection("categories").find().toArray()) as Doc[];
  const types = [...new Set(images.map((i) => String(i.type ?? "")))];
  const mapping = types.map((type) => {
    const match = type && type !== "other" ? categories.find((c) => norm(c.slug) === norm(type) || norm(c.name) === norm(type)) : undefined;
    return { type, images: images.filter((i) => String(i.type ?? "") === type).length, match, create: !match && !!type && type !== "other" };
  });
  return { images, favorites, users, categories, mapping };
}
type Plan = Awaited<ReturnType<typeof load>>;

async function dryRun(cfg: Config, source: Db, dest: Db) {
  const plan = await load(cfg, source, dest);
  const assets = await sourceAssets(cfg);
  const ids = new Set(plan.images.map((i) => String(i._id)));
  const duplicates = (key: string) => plan.images.length - new Set(plan.images.map((i) => i[key])).size;
  const found = plan.images.filter((i) => assets.has(i.public_id));
  const bytes = found.reduce((total, i) => total + assets.get(i.public_id)!.bytes, 0);
  const destUsers = await dest.collection("allowedusers").find().toArray();
  const usage = await cloudinary.api.usage(cfg.dest);

  console.log(`\nDRY RUN  ${cfg.sourceDb} -> ${cfg.destDb}  (nothing written, nothing uploaded)`);
  console.log({
    sourceImages: plan.images.length,
    sourceFavorites: plan.favorites.length,
    sourceAllowedUsers: plan.users.length,
    destinationImagesNow: await dest.collection("images").countDocuments(),
  });
  console.log("\nCategory mapping");
  console.table(
    plan.mapping.map((m) => ({
      sourceType: m.type || "(empty)",
      images: m.images,
      action: m.match ? `reuse "${m.match.name}" (/${m.match.slug})` : m.create ? `create "${m.type}"` : "leave uncategorised",
    })),
  );
  console.log("Problems");
  console.log({
    imagesWithoutUrlOrPublicId: plan.images.filter((i) => !i.image_url || !i.public_id).length,
    duplicatePublicIds: duplicates("public_id"),
    duplicateUrls: duplicates("image_url"),
    cloudinaryAssetsMissing: plan.images.length - found.length,
    over10MB: found.filter((i) => assets.get(i.public_id)!.bytes > 10 * 1024 * 1024).length,
    orphanedFavorites: plan.favorites.filter((f) => !ids.has(String(f.imageId))).map((f) => String(f._id)),
    usersAlreadyInDestination: plan.users.filter((u) => destUsers.some((d) => d.email === u.email)).length,
    imageIdsAlreadyInDestination: await dest.collection("images").countDocuments({ _id: { $in: plan.images.map((i) => i._id) } }),
  });
  console.log("\nCloudinary");
  console.log({
    sourceCloud: cfg.source.cloud_name,
    destinationCloud: cfg.dest.cloud_name,
    sameAccount: cfg.source.cloud_name === cfg.dest.cloud_name,
    destinationFolder: `${FOLDER}/`,
    assetsToCopy: found.length,
    additionalStorageMB: Math.round(bytes / 1024 / 1024),
    plan: usage.plan,
    creditsUsedNow: `${usage.credits?.usage} of ${usage.credits?.limit}`,
  });
}

/* ---------- migration ---------- */

async function backup(dest: Db, plan: Plan) {
  await mkdir("backups", { recursive: true });
  const dump: Record<string, unknown> = {};
  for (const name of ["images", "favorites", "allowedusers", "categories"]) dump[name] = await dest.collection(name).find().toArray();
  const file = `backups/destination-before-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  await writeFile(file, EJSON.stringify(dump, { relaxed: false }));
  const checks = (docs: Doc[]) => Object.fromEntries(docs.map((d) => [String(d._id), sum(d)]));
  // Kept from the first run, so verify compares against the state before anything was copied.
  await writeFile(MANIFEST, JSON.stringify({ images: checks(plan.images), favorites: checks(plan.favorites), allowedusers: checks(plan.users) }), { flag: "wx" }).catch(
    (e: NodeJS.ErrnoException) => {
      if (e.code !== "EEXIST") throw e;
    },
  );
  console.log(`Backup of destination collections: ${file}`);
}

async function migrate(cfg: Config, source: Db, dest: Db) {
  const plan = await load(cfg, source, dest);
  await backup(dest, plan);
  const records = dest.collection<Record_>(RECORDS);
  const assets = await sourceAssets(cfg);
  const tally = { imagesCopied: 0, alreadyDone: 0, failed: 0, conflicts: 0, deletedByAdminSkipped: 0, favorites: 0, users: 0, categoriesCreated: 0 };
  const note = (kind: Record_["kind"], sourceId: string, data: Partial<Record_>) =>
    records.updateOne({ _id: `${kind}:${sourceId}` }, { $set: { kind, at: new Date(), ...data } }, { upsert: true });

  // Approved renames: the address matches the legacy type; the old address keeps redirecting.
  for (const [from, to] of RENAMES) {
    const category = await dest.collection("categories").findOne({ slug: from });
    if (!category || (await dest.collection("categories").findOne({ slug: to }))) continue;
    await note("renames", from, { destId: category._id, status: "done" });
    await dest.collection("categories").updateOne({ _id: category._id }, { $set: { slug: to, updatedAt: new Date() }, $addToSet: { previousSlugs: from } });
  }

  const categoryFor = new Map<string, ObjectId>();
  for (const [index, m] of plan.mapping.entries()) {
    if (m.match) categoryFor.set(m.type, m.match._id);
    if (!m.create) continue;
    const now = new Date();
    const category = {
      _id: new ObjectId(), name: m.type[0].toUpperCase() + m.type.slice(1), slug: norm(m.type), previousSlugs: [], description: "", coverImage: "",
      parent: null, published: true, enabled: true, order: plan.categories.length + index + 1, dimension: "", createdAt: now, updatedAt: now,
    };
    await note("categories", m.type, { destId: category._id, status: "pending" });
    await dest.collection("categories").insertOne(category);
    await note("categories", m.type, { destId: category._id, status: "done", checksum: sum(category) });
    categoryFor.set(m.type, category._id);
    tally.categoriesCreated++;
  }

  const images = dest.collection("images");
  const liked = new Set(plan.favorites.map((f) => String(f.imageId)));
  const wanted = LIMIT ? [...plan.images].sort((a, b) => Number(liked.has(String(b._id))) - Number(liked.has(String(a._id)))).slice(0, LIMIT) : plan.images;
  const copyImage = async (image: Doc) => {
    const sourceId = String(image._id);
    const record = await records.findOne({ _id: `images:${sourceId}` });
    const existing = await images.findOne({ _id: image._id });
    const publicId = `${FOLDER}/${sourceId}`;
    if (record?.status === "done") {
      if (existing) tally.alreadyDone++;
      else tally.deletedByAdminSkipped++; // never bring back what was removed on purpose
      return;
    }
    if (existing) {
      // Ours if it already points at our copy (an interrupted run); otherwise leave it alone.
      if (existing.public_id === publicId) await note("images", sourceId, { destId: image._id, status: "done", checksum: sum(existing), publicId });
      else tally.conflicts++;
      return;
    }
    const origin = { destId: image._id, sourcePublicId: image.public_id, sourceUrl: image.image_url, publicId };
    try {
      if (!assets.has(image.public_id)) throw new Error("source asset not found in Cloudinary");
      await note("images", sourceId, { ...origin, status: "pending" });
      // No transformation: the original bytes are stored. overwrite:false makes retries free.
      const uploaded = await cloudinary.uploader.upload(image.image_url, { ...cfg.dest, public_id: publicId, overwrite: false, resource_type: "image" });
      if (uploaded.bytes !== assets.get(image.public_id)!.bytes) throw new Error(`copy differs in size (${uploaded.bytes} bytes)`);
      if (!(await fetch(uploaded.secure_url, { method: "HEAD" })).ok) throw new Error("copy is not reachable");
      const category = categoryFor.get(String(image.type ?? ""));
      const doc = {
        ...image, // every legacy field, ids and dates included
        image_url: uploaded.secure_url,
        public_id: publicId,
        ...(category && { categories: [category] }),
        title: image.title ?? "",
        alt: image.alt ?? "",
        published: image.published ?? true,
        isFeatured: image.isFeatured ?? false,
        isPinned: image.isPinned ?? false,
        pinnedAt: image.pinnedAt ?? null,
        deletedAt: null,
        comparisonOnly: false,
        width: uploaded.width,
        height: uploaded.height,
        format: uploaded.format,
      };
      await images.insertOne(doc);
      await note("images", sourceId, { ...origin, status: "done", checksum: sum(doc), error: "" });
      tally.imagesCopied++;
    } catch (error) {
      const message = (error as { message?: string }).message ?? "unknown error";
      await note("images", sourceId, { ...origin, status: "failed", error: message });
      console.error(`failed ${sourceId}: ${message}`);
      tally.failed++;
    }
  };
  for (let i = 0; i < wanted.length; i += BATCH) {
    await Promise.all(wanted.slice(i, i + BATCH).map(copyImage));
    process.stdout.write(`\r${Math.min(i + BATCH, wanted.length)} / ${wanted.length} images`);
  }
  console.log();

  const insert = async (kind: "favorites" | "allowedusers", doc: Doc, same: Document) => {
    if (await records.findOne({ _id: `${kind}:${doc._id}`, status: "done" })) return false;
    if (await dest.collection(kind).findOne({ $or: [{ _id: doc._id }, same] })) return false;
    await note(kind, String(doc._id), { destId: doc._id, status: "pending" });
    await dest.collection(kind).insertOne({ ...doc });
    await note(kind, String(doc._id), { destId: doc._id, status: "done", checksum: sum(doc) });
    return true;
  };
  for (const favorite of plan.favorites) {
    if (!(await images.findOne({ _id: favorite.imageId }))) {
      console.warn(`favourite ${favorite._id} not copied: photograph ${favorite.imageId} is not in the destination`);
      continue;
    }
    if (await insert("favorites", favorite, { userId: favorite.userId, imageId: favorite.imageId })) tally.favorites++;
  }
  for (const user of plan.users) {
    // Never more access than the source gave: a missing role becomes editor.
    if (await insert("allowedusers", { ...user, role: user.role ?? "editor" }, { email: user.email })) tally.users++;
    else {
      const current = await dest.collection("allowedusers").findOne({ email: user.email });
      if (current && (current.role !== (user.role ?? "editor") || current.isActive !== user.isActive)) console.warn(`user conflict (kept destination): ${user._id}`);
    }
  }
  console.log(tally);
}

/* ---------- verification (reads only) ---------- */

async function verify(cfg: Config, source: Db, dest: Db) {
  const plan = await load(cfg, source, dest);
  const images = (await dest.collection("images").find().toArray()) as Doc[];
  const byId = new Map(images.map((i) => [String(i._id), i]));
  const copied = plan.images.filter((i) => byId.has(String(i._id)));
  let unreachable = 0;
  for (let i = 0; i < copied.length; i += 10) {
    await Promise.all(
      copied.slice(i, i + 10).map(async (image) => {
        const ok = await fetch(byId.get(String(image._id))!.image_url, { method: "HEAD" }).then((r) => r.ok, () => false);
        if (!ok) unreachable++;
      }),
    );
  }
  const users = await dest.collection("allowedusers").find().toArray();
  const favorites = await dest.collection("favorites").find().toArray();
  const manifest = JSON.parse(await readFile(MANIFEST, "utf8").catch(() => "null")) as Record<string, Record<string, string>> | null;
  const changed = (name: string, docs: Doc[]) => {
    const now = new Map(docs.map((d) => [String(d._id), sum(d)]));
    return Object.entries(manifest?.[name] ?? {}).filter(([id, check]) => now.get(id) !== check).length;
  };
  const category = new Map(plan.mapping.map((m) => [m.type, m.match?._id]));
  console.log({
    sourceImages: plan.images.length,
    copied: copied.length,
    stillSharingProductionAsset: copied.filter((i) => !String(byId.get(String(i._id))!.public_id).startsWith("nonprod/")).length,
    unreachable,
    missingExpectedCategory: copied.filter((i) => {
      const expected = category.get(String(i.type ?? ""));
      return expected && !(byId.get(String(i._id))!.categories ?? []).some((c: ObjectId) => c.equals(expected));
    }).length,
    brokenFavorites: favorites.filter((f) => !byId.has(String(f.imageId))).length,
    favoritesMissing: plan.favorites.filter((f) => !favorites.some((d) => d.userId === f.userId && String(d.imageId) === String(f.imageId))).length,
    usersMissing: plan.users.filter((u) => !users.some((d) => d.email === u.email)).length,
    sourceRecordsChangedSinceFirstRun: manifest
      ? { images: changed("images", plan.images), favorites: changed("favorites", plan.favorites), allowedusers: changed("allowedusers", plan.users) }
      : "no manifest (nothing migrated yet)",
  });
}

/* ---------- rollback ---------- */

async function rollback(cfg: Config, dest: Db) {
  const records = dest.collection<Record_>(RECORDS);
  const tally = { removed: 0, keptBecauseEdited: 0, assetsRemoved: 0 };
  // Categories last: by then no migrated photograph should be using them.
  for (const kind of ["favorites", "allowedusers", "images", "categories"] as const) {
    for (const record of await records.find({ kind }).toArray()) {
      const current = await dest.collection(kind).findOne({ _id: record.destId });
      const inUse = kind === "categories" && (await dest.collection("images").findOne({ categories: record.destId }));
      if (current && (record.status !== "done" || sum(current) !== record.checksum || inUse)) {
        tally.keptBecauseEdited++;
        continue;
      }
      if (current) {
        await dest.collection(kind).deleteOne({ _id: record.destId });
        tally.removed++;
      }
      const asset = record.publicId;
      if (asset?.startsWith(`${FOLDER}/`) && !(await dest.collection("images").findOne({ public_id: asset }))) {
        await cloudinary.uploader.destroy(asset, { ...cfg.dest } as { invalidate?: boolean });
        tally.assetsRemoved++;
      }
      await records.deleteOne({ _id: record._id });
    }
  }
  for (const [from, to] of RENAMES) {
    const record = await records.findOne({ _id: `renames:${from}` });
    if (!record) continue;
    // Only if the admin has not renamed it again since.
    const filter = { _id: record.destId, slug: to };
    await dest.collection("categories").updateOne(filter, { $set: { slug: from } });
    await dest.collection<{ previousSlugs: string[] }>("categories").updateOne({ previousSlugs: from }, { $pull: { previousSlugs: from } });
    await records.deleteOne({ _id: record._id });
  }
  console.log(tally);
}

async function main() {
  if (!["dry-run", "migrate", "verify", "rollback"].includes(MODE)) throw new Error("Use: dry-run | migrate | verify | rollback");
  if ((MODE === "migrate" || MODE === "rollback") && !CONFIRMED) throw new Error(`"${MODE}" writes data. Review the dry run, then add -- --yes.`);
  const cfg = config();
  const sourceClient = await MongoClient.connect(cfg.sourceUri);
  const destClient = await MongoClient.connect(cfg.destUri);
  try {
    const source = sourceClient.db(cfg.sourceDb);
    const dest = destClient.db(cfg.destDb);
    if (MODE === "migrate" || MODE === "rollback") await checkCredentials(cfg, sourceClient, destClient);
    if (MODE === "dry-run") await dryRun(cfg, source, dest);
    else if (MODE === "migrate") await migrate(cfg, source, dest);
    else if (MODE === "verify") await verify(cfg, source, dest);
    else await rollback(cfg, dest);
  } finally {
    await sourceClient.close();
    await destClient.close();
  }
}

main().catch((error) => {
  // Connection strings and keys must never reach the log.
  console.error(String(error.message ?? error.error?.message ?? error).replace(/mongodb(\+srv)?:\/\/\S+/g, "mongodb://***"));
  process.exit(1);
});
