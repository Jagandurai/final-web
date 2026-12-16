/**
 * The assistant and the gallery share one set of filters: the gallery's own state, mirrored in its address.
 * The assistant never filters by itself. It asks the gallery to apply filters and waits for the gallery
 * to report that the matching photographs have loaded.
 */

export const GALLERY_APPLY = "gallery:apply";
export const GALLERY_STATE = "gallery:state";
/** Carries what cannot live in the address (sort order) across a page navigation. */
export const GALLERY_PENDING = "ll_gallery_apply";
/** Set by the header too: opens the gallery showing the customer's Favourites. */
export const OPEN_LIKED = "openLikedFilter";
/** The heading above the photographs, where the assistant scrolls to. */
export const RESULTS_ID = "gallery-results";

export type ApplyDetail = { query: string; sort: string; liked: boolean };
export type StateDetail = { query: string; sort: string; liked: boolean; total: number };

declare global {
  interface Window {
    llGallery?: StateDetail;
  }
}

export const normaliseQuery = (query: string) =>
  [...new URLSearchParams(query)].map(([k, v]) => `${k}=${v}`).sort().join("&");

/** Resolves once the gallery reports these filters loaded, or null on timeout. */
export function whenGalleryLoaded(query: string, liked: boolean, timeout = 8000): Promise<StateDetail | null> {
  const want = normaliseQuery(query);
  return new Promise((resolve) => {
    const check = (state?: StateDetail) => state && normaliseQuery(state.query) === want && state.liked === liked;
    const finish = (state: StateDetail | null) => {
      window.removeEventListener(GALLERY_STATE, listen);
      clearTimeout(timer);
      resolve(state);
    };
    const listen = (e: Event) => {
      const state = (e as CustomEvent<StateDetail>).detail;
      if (check(state)) finish(state);
    };
    const timer = setTimeout(() => finish(null), timeout);
    window.addEventListener(GALLERY_STATE, listen);
    // The gallery may already be showing exactly this.
    if (check(window.llGallery)) finish(window.llGallery!);
  });
}
