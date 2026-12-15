import { api } from "./ui";
import { uploadToCloud } from "./upload";

/**
 * Photographs the admin has chosen but not yet saved. They live in the browser only:
 * the form holds a token like "pending:ab12…", and nothing reaches Cloudinary until an explicit save.
 */
export const PENDING = "pending:";
type Uploaded = { public_id: string; version: number; signature: string; format: string; secure_url: string };
type Entry = { blob: Blob; name: string; preview: string; width: number; height: number; lowRes: boolean; uploaded?: Uploaded };
const registry = new Map<string, Entry>();

export const isPending = (value: unknown): boolean => typeof value === "string" && value.startsWith(PENDING);

export function addPending(blob: Blob, info: { name?: string; width: number; height: number; lowRes: boolean }) {
  const token = `${PENDING}${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`;
  registry.set(token, { blob, name: info.name ?? "lovely-looks", preview: URL.createObjectURL(blob), width: info.width, height: info.height, lowRes: info.lowRes });
  return token;
}

export const previewOf = (token: string) => registry.get(token)?.preview ?? "";
export const infoOf = (token: string) => registry.get(token);
/** Maps an editor blob address back to its token (the rich-text editor shows blob URLs). */
export const tokenForPreview = (url: string) => [...registry].find(([, e]) => e.preview === url)?.[0];

export function dropPending(token: string) {
  const entry = registry.get(token);
  if (entry) URL.revokeObjectURL(entry.preview);
  registry.delete(token);
}

/** Uploads one pending photograph (once; a retry reuses the result). Returns Cloudinary's answer. */
export async function uploadPending(token: string, created: string[]) {
  const entry = registry.get(token);
  if (!entry) throw new Error("A selected photograph is no longer available. Please choose it again.");
  if (!entry.uploaded) {
    const file = new File([entry.blob], `${entry.name}.jpg`, { type: entry.blob.type || "image/jpeg" });
    entry.uploaded = await uploadToCloud(file, entry.name);
    created.push(entry.uploaded.public_id);
  }
  return entry.uploaded;
}

const hasToken = (value: unknown): boolean =>
  typeof value === "string" ? value.includes(PENDING) : Array.isArray(value) ? value.some(hasToken) : value && typeof value === "object" ? Object.values(value).some(hasToken) : false;
export const hasPending = hasToken;

/** Replaces every pending token inside `value` (strings, lists, objects, or HTML) with the uploaded address. */
export async function resolvePending<T>(value: T, created: string[]): Promise<T> {
  if (typeof value === "string") {
    if (!value.includes(PENDING)) return value;
    const tokens = [...new Set(value.match(/pending:[a-f0-9]{16}/g) ?? [])];
    let out: string = value;
    for (const token of tokens) out = out.replaceAll(token, (await uploadPending(token, created)).secure_url);
    return out as T;
  }
  if (Array.isArray(value)) return (await Promise.all(value.map((v) => resolvePending(v, created)))) as T;
  if (value && typeof value === "object") {
    const entries = await Promise.all(Object.entries(value).map(async ([k, v]) => [k, await resolvePending(v, created)] as const));
    return Object.fromEntries(entries) as T;
  }
  return value;
}

/** Forgets cached uploads whose assets were just removed, so a retry uploads them again. */
function forget(ids: string[]) {
  for (const entry of registry.values()) if (entry.uploaded && ids.includes(entry.uploaded.public_id)) entry.uploaded = undefined;
}

/**
 * The one place pending photographs reach Cloudinary: upload them, then save. If the upload or
 * the save fails, only assets created by this attempt (and referenced by nothing) are removed.
 */
export async function saveWithImages<T, R, P = T>(value: T, send: (resolved: P) => Promise<R>, resolve: (value: T, created: string[]) => Promise<P> = resolvePending as never): Promise<R> {
  const created: string[] = [];
  try {
    return await send(await resolve(value, created));
  } catch (error) {
    if (created.length) {
      await api("blog/assets/discard", "POST", { publicIds: created }).catch(() => {});
      forget(created);
    }
    throw error;
  }
}
