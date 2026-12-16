import type { GalleryImage } from "@/src/lib/shared";

/** How each gallery view was left: filters, loaded pages and order. Kept for this browsing session. */
export type Snapshot = {
  apiKey: string;
  picked: string[];
  pickedTags: string[];
  q: string;
  sort: string;
  liked: boolean;
  showTags: boolean;
  showFilters: boolean;
  images: GalleryImage[];
  page: number;
  hasMore: boolean;
  total: number;
};

const STORE = "ll_gallery_views";
// Older than this and the photographs are read again, so the owner's changes show up.
const FRESH_MS = 30 * 60_000;
const KEEP = 4;

type Entry = Snapshot & { key: string; at: number };

const all = (): Entry[] => {
  try {
    return JSON.parse(sessionStorage.getItem(STORE) ?? "[]");
  } catch {
    return [];
  }
};

export const readSnapshot = (key: string) => all().find((e) => e.key === key && Date.now() - e.at < FRESH_MS) ?? null;

export function saveSnapshot(key: string, snapshot: Snapshot) {
  const entries = [{ ...snapshot, key, at: Date.now() }, ...all().filter((e) => e.key !== key)].slice(0, KEEP);
  // A very long list may not fit; drop older views first.
  while (entries.length) {
    try {
      return sessionStorage.setItem(STORE, JSON.stringify(entries));
    } catch {
      entries.pop();
    }
  }
}
