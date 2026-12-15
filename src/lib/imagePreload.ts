// Bounded, deduplicated image preloader for the photo preview. The browser HTTP cache and the Cloudinary CDN
// do the real caching; this only remembers which URLs are loaded/in flight so nothing is requested twice.
// Nothing is written to localStorage or a service worker.

type Entry = { status: "loading" | "loaded" | "failed"; img?: HTMLImageElement; promise?: Promise<boolean> };

const MAX_ENTRIES = 24; // recently used URLs remembered (LRU)
const MAX_IN_FLIGHT = 2; // speculative requests at once
const cache = new Map<string, Entry>();
let speculative = 0;

function touch(url: string, entry: Entry) {
  cache.delete(url);
  cache.set(url, entry);
  while (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value as string;
    const old = cache.get(oldest);
    if (old?.status === "loading" && old.img) old.img.src = ""; // drop outdated in-flight work
    cache.delete(oldest);
  }
}

export const isLoaded = (url: string) => cache.get(url)?.status === "loaded";

/** Loads and decodes an image once. Concurrent callers share one request. */
export function loadImage(url: string, priority: "high" | "low" = "high"): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  const known = cache.get(url);
  if (known?.status === "loaded") return Promise.resolve(true);
  if (known?.status === "loading" && known.promise) return known.promise;
  const img = new window.Image();
  img.decoding = "async";
  (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = priority;
  const entry: Entry = { status: "loading", img };
  entry.promise = new Promise<boolean>((resolve) => {
    img.onload = () => {
      const done = () => {
        entry.status = "loaded";
        entry.img = undefined; // release the element; the browser cache keeps the bytes
        resolve(true);
      };
      if (img.decode) img.decode().then(done, done);
      else done();
    };
    img.onerror = () => {
      entry.status = "failed";
      entry.img = undefined;
      cache.delete(url); // allow a retry
      resolve(false);
    };
  });
  img.src = url;
  touch(url, entry);
  return entry.promise;
}

/** True when speculative preloading should be skipped (Data Saver, 2G, very low memory). */
export function constrained() {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };
  const c = nav.connection;
  return !!(c?.saveData || /(^|-)2g$/.test(c?.effectiveType ?? "") || (nav.deviceMemory && nav.deviceMemory < 1));
}

/** Low-priority background preload, limited to a couple of requests at a time. */
export function preload(url: string) {
  if (typeof window === "undefined" || cache.has(url) || constrained() || speculative >= MAX_IN_FLIGHT) return;
  speculative++;
  void loadImage(url, "low").finally(() => speculative--);
}
