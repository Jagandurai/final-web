/**
 * All page scrolling lives here, so restoring a saved position and jumping to a section never compete.
 * Priority: #anchor, assistant results request, saved position, top.
 */

export type Position = { y: number; anchor?: { id: string; top: number } };

const STORE = "ll_scroll";
const TRACKING = /^(utm_.*|fbclid|gclid|gbraid|wbraid|msclkid|igshid|mc_cid|mc_eid|ref|_ga|_gl|look)$/i;

/** Filter parameters only, in a fixed order. */
export const meaningfulQuery = (search: string) =>
  [...new URLSearchParams(search)].filter(([k]) => !TRACKING.test(k)).map(([k, v]) => `${k}=${v}`).sort().join("&");

export const pageKey = (pathname: string, search: string) => {
  const query = meaningfulQuery(search);
  return query ? `${pathname}?${query}` : pathname;
};

/** The gallery puts its filters back on return, so a plain address there means "where I was". */
export const remembersFilters = (pathname: string) => pathname === "/gallery" || /^\/gallery\/[^/]+$/.test(pathname);

type Saved = { positions: Record<string, Position>; last: Record<string, string> };
let saved: Saved | null = null;

export function memory(): Saved {
  if (!saved) {
    saved = { positions: {}, last: {} };
    try {
      saved = JSON.parse(sessionStorage.getItem(STORE) ?? "null") ?? saved;
    } catch {}
  }
  return saved!;
}

export function persist() {
  try {
    sessionStorage.setItem(STORE, JSON.stringify(memory()));
  } catch {}
}

const headerHeight = () => document.querySelector("header")?.getBoundingClientRect().height ?? 0;

/** The first photograph showing below the header, and where it sits on screen. */
export function visibleAnchor(): Position["anchor"] {
  const edge = headerHeight();
  for (const item of document.querySelectorAll<HTMLElement>("[data-photo-id]")) {
    const box = item.getBoundingClientRect();
    if (box.bottom > edge && box.top < window.innerHeight) return { id: item.dataset.photoId!, top: box.top };
  }
}

let stop: ((report?: unknown) => void) | null = null;
export const scrollBusy = () => stop !== null;
export const cancelScroll = () => stop?.(false);

/**
 * Keeps applying a target while the page is still filling in. Ends as soon as the customer scrolls,
 * touches or types, or once the target has been met and the layout has stayed still.
 */
function hold(apply: () => boolean, { quiet = 1200, limit = 8000 } = {}) {
  cancelScroll();
  let settle = 0;
  let frame = 0;
  const inputs = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
  const end = (report?: unknown) => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    clearTimeout(settle);
    clearTimeout(deadline);
    inputs.forEach((type) => window.removeEventListener(type, end, true));
    if (stop !== end) return;
    stop = null;
    // Note where we ended up, unless another scroll or page is taking over.
    if (report !== false) window.dispatchEvent(new Event("scroll"));
  };
  const run = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      clearTimeout(settle);
      if (apply()) settle = window.setTimeout(() => end(), quiet);
    });
  };
  // Fires as photographs and other late content change the page's height.
  const observer = new ResizeObserver(run);
  observer.observe(document.body);
  const deadline = window.setTimeout(() => end(), limit); // content that never arrives must not hold the page
  inputs.forEach((type) => window.addEventListener(type, end, { capture: true, passive: true }));
  stop = end;
  run();
}

const jump = (top: number) => window.scrollTo({ top, behavior: "instant" });

/** Puts a page back where it was, without animation, once there is enough of it to do so. */
export function restorePosition({ y, anchor }: Position) {
  hold(() => {
    const item = anchor && document.querySelector(`[data-photo-id="${CSS.escape(anchor.id)}"]`);
    const target = item ? item.getBoundingClientRect().top + window.scrollY - anchor!.top : y;
    jump(target);
    // Until it is reached (or the photograph appears) keep waiting; the deadline leaves the nearest position.
    return Math.abs(window.scrollY - Math.max(0, target)) < 2 && (!anchor || Boolean(item));
  });
}

let claimed = false;
/** The assistant is about to show results: a saved position must not be restored over them. */
export const claimScroll = (value = true) => {
  claimed = value;
  if (value) cancelScroll();
};
export const takeClaim = () => {
  const was = claimed;
  claimed = false;
  return was;
};

/** Glides to a section, just below the fixed header, and stays on it while content above settles. */
export function scrollToSection(id: string) {
  claimed = false;
  if (!document.getElementById(id)) return;
  let behavior: ScrollBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
  let last = NaN;
  hold(() => {
    const section = document.getElementById(id);
    if (!section) return false;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const target = Math.round(Math.min(max, section.getBoundingClientRect().top + window.scrollY - headerHeight() - 8));
    if (target !== last) {
      window.scrollTo({ top: target, behavior });
      last = target;
    }
    return true;
  }, { quiet: 1500 });
}
