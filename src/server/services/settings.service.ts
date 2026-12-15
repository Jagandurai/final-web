import { cache } from "react";
import { connectDB } from "@/src/server/db/mongodb";
import { ApiError } from "@/src/server/http/errors";
import { Setting } from "@/src/server/models";
import { defaults, type SiteSettings } from "@/src/content/defaults";

const URL_KEYS = /image|url|facebook|twitter|instagram|pinterest|^img$/i;
const SAFE_URL = /^(https?:\/\/|\/(?!\/)|[\w-]+\.(webp|png|jpe?g)$|$)/i;

// List defaults holding one blank entry only describe the shape; blanks are dropped.
const isBlank = (item: unknown) =>
  item === "" || (typeof item === "object" && item !== null && "dimension" in item && !item.dimension) ||
  (typeof item === "object" && item !== null && "from" in item && !item.from) ||
  (typeof item === "object" && item !== null && "hidden" in item && "value" in item && !item.value);

/** Keeps only known keys with the expected types; `shape` is the default value. */
function conform(shape: unknown, value: unknown, key = ""): unknown {
  if (Array.isArray(shape)) {
    const list = Array.isArray(value) ? value : shape;
    return list.slice(0, 200).map((item) => conform(shape[0] ?? "", item, key)).filter((item) => !isBlank(item));
  }
  if (shape && typeof shape === "object") {
    const source = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(shape).map(([k, v]) => [k, k in source || Array.isArray(v) ? conform(v, source[k], k) : v]),
    );
  }
  if (typeof shape === "boolean") return typeof value === "boolean" ? value : shape;
  if (typeof shape === "number") {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(1, Math.min(50, Math.round(number))) : shape;
  }
  if (typeof value !== "string") return shape;
  const text = value.trim().slice(0, 5000);
  if (URL_KEYS.test(key) && !SAFE_URL.test(text)) throw new ApiError(400, `${key} must be an http(s) link`);
  return text;
}

export async function readSettings(): Promise<SiteSettings> {
  await connectDB();
  const doc = await Setting.findOne({ key: "site" }).lean();
  return conform(defaults, doc?.data) as SiteSettings;
}

/** For pages: falls back to the built-in content if the database is unreachable. */
export const getSettings = cache(async () => {
  try {
    return await readSettings();
  } catch (error) {
    console.warn("Using default site settings:", (error as Error).message);
    return defaults;
  }
});

/** An unsaved assistant configuration, cleaned exactly as saving would clean it. */
export async function draftAssistant(draft: unknown) {
  const current = (await readSettings()).assistant;
  return conform(defaults.assistant, { ...current, ...(draft as object) }) as SiteSettings["assistant"];
}

export async function saveSettings(patch: Record<string, unknown>) {
  const current = await readSettings();
  const next = { ...current } as Record<string, unknown>;
  for (const [section, value] of Object.entries(patch)) {
    if (!(section in defaults)) throw new ApiError(400, `Unknown settings section: ${section}`);
    const key = section as keyof SiteSettings;
    next[key] = conform(defaults[key], { ...(current[key] as object), ...(value as object) });
  }
  await Setting.updateOne({ key: "site" }, { $set: { data: next } }, { upsert: true });
  return next as SiteSettings;
}
