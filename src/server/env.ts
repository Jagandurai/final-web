/** Server-only environment access. Values are read lazily so `next build` needs no secrets. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export type AppEnv = "development" | "test" | "staging" | "production";

/** APP_ENV wins; otherwise Vercel's own setting; anything unknown is treated as development. */
export function appEnv(): AppEnv {
  const explicit = process.env.APP_ENV;
  if (explicit === "test" || explicit === "staging" || explicit === "production") return explicit;
  if (explicit) return "development";
  if (process.env.VERCEL_ENV === "production") return "production";
  return process.env.VERCEL_ENV === "preview" ? "staging" : "development";
}

/** Development and preview copies must stay out of search results. */
export const isIndexable = () => !["development", "staging"].includes(appEnv());

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export function parseMongoUri(uri: string) {
  const match = /^mongodb(?:\+srv)?:\/\/(?:[^@/]*@)?([^/?]+)(?:\/([^?]*))?/.exec(uri);
  if (!match) throw new Error("MONGO_URI is not a MongoDB connection string");
  const hosts = match[1].toLowerCase().split(",");
  return { hosts, db: match[2] || "test", local: hosts.every((host) => LOCAL_HOST.test(host)) };
}

/**
 * Stops anything but production from connecting to a production-looking database.
 * Outside production a remote database name must end in _dev, _test or _staging.
 * (The live data is in `test`, the default when a URI names no database.)
 */
export function assertSafeDatabase(uri: string) {
  const env = appEnv();
  if (env === "production") return;
  const { db, local } = parseMongoUri(uri);
  if (local) return;
  if (env === "test") throw new Error("Blocked: tests may only use a local database");
  if (!/_(dev|test|staging)$/.test(db)) {
    throw new Error(
      `Blocked: APP_ENV=${env} may not connect to database "${db}". ` +
        "Use a database name ending in _dev, _test or _staging.",
    );
  }
}
