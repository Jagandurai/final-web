"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import { BookImage, Check, Heart, ChevronDown, Search, SlidersHorizontal, Star, Tag as TagIcon, X } from "lucide-react";
import Link from "next/link";
import { RiGalleryView2 } from "react-icons/ri";
import styles from "./BodyImage.module.scss";
import Lightbox from "./Lightbox";
import PreviewActions from "./PreviewActions";
import SelectionBar from "./SelectionBar";
import ShareActions from "@/src/components/Share/ShareActions";
import { createShareLink } from "@/src/components/Enquiry/share";
import { publicUrl, type ShareTarget } from "@/src/lib/sharing";
import BeforeAfter from "./BeforeAfter";
import { AlbumShelf, CategoryTiles, SectionHead, ShelfFrame } from "./Showcase";
import showcase from "./Showcase.module.scss";
import EnquirySheet, { type EnquiryRequest } from "@/src/components/Enquiry/EnquirySheet";
import { useFavorites } from "@/src/context/FavoritesContext";
import { useLookbook } from "@/src/context/LookbookContext";
import type { AlbumCard, PublicTransformation } from "@/src/server/services/album.service";
import { useAuth } from "@/src/context/AuthContext";
import { useSettings } from "@/src/context/SettingsContext";
import { GALLERY_APPLY, GALLERY_PENDING, GALLERY_STATE, OPEN_LIKED, RESULTS_ID, type ApplyDetail } from "@/src/lib/galleryBridge";
import {
  refCode, track,
  type GalleryImage, type PublicCategory, type PublicTag,
} from "@/src/lib/shared";
import { memory, pageKey } from "@/src/lib/scroll";
import { readSnapshot, saveSnapshot } from "@/src/lib/gallerySnapshot";
import { CARD_SIZES, CARD_WIDTHS, imgSrcSet, imgUrl } from "@/src/lib/images";

const PER_PAGE = 18;
const PIN_ICON_URL = "https://img.icons8.com/?size=100&id=2EuI26KqYJ6b&format=png&color=000000";

// Shared with the header's mobile sidebar.
const OPEN_LIKED_KEY = "openLikedFilter";
const OPEN_LIKED_EVENT = "gallery:open-liked";
const RESET_FILTER_EVENT = "gallery:reset-filter";
const FILTER_CHANGED_EVENT = "gallery:filter-changed";

const chip = "!min-w-0 !px-4 !py-2 !text-sm max-[520px]:!px-1 max-[520px]:!text-xs";

function shuffleUnpinned(images: GalleryImage[]) {
  const rest = images.filter((i) => !i.isPinned);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [...images.filter((i) => i.isPinned), ...rest];
}

const getJson = async (url: string, init?: RequestInit) => {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error || "Request failed"), { status: res.status });
  return body;
};

const toggled = (list: string[], value: string) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

export default function BodyImage({
  categories,
  tags,
  category,
  albums = [],
  transformations = [],
  initial,
}: {
  categories: PublicCategory[];
  tags: PublicTag[];
  /** Set on a category page: the gallery is limited to it and its subcategories. */
  category?: PublicCategory;
  albums?: AlbumCard[];
  transformations?: PublicTransformation[];
  /** The unfiltered first page, rendered by the server. */
  initial?: { data: GalleryImage[]; total: number; hasMore: boolean; seed?: string };
}) {
  // The context lives in a .jsx file, so its shape is declared here.
  const { isLoggedIn } = useAuth() as unknown as { isLoggedIn: boolean };
  const favoriteList = useFavorites();
  const lookbook = useLookbook();
  const favorites = favoriteList.ids;
  const settings = useSettings();

  const [picked, setPicked] = useState<string[]>([]);
  const [pickedTags, setPickedTags] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("latest");
  const seed = useRef(initial?.seed ?? Math.random().toString(36).slice(2, 10));
  const [liked, setLiked] = useState(false);
  const [showTags, setShowTags] = useState(false);
  // Phones only: the less used controls stay folded until asked for.
  const [showFilters, setShowFilters] = useState(false);

  const [images, setImages] = useState<GalleryImage[]>(initial?.data ?? []);
  const [total, setTotal] = useState(initial?.total ?? 0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(initial?.hasMore ?? false);
  const [loading, setLoading] = useState(!initial);
  // The address of what the server already rendered; cleared once anything else is asked for.
  const initialKey = useRef(initial ? new URLSearchParams({ sort: "latest", ...(category && { category: category.slug }), ...(initial.seed && { seed: initial.seed }) }).toString() : null);
  const [columns, setColumns] = useState(4);

  const [enquiry, setEnquiry] = useState<EnquiryRequest | null>(null);
  // Filters are read from the address before the first load.
  const [ready, setReady] = useState(false);
  // The filters of the last finished load, so the assistant is told only about results that are really on screen.
  const [loadedKey, setLoadedKey] = useState("");
  const [selected, setSelected] = useState<Map<string, string>>(new Map()); // id -> url ("" if not loaded)
  const [preview, setPreview] = useState<number | null>(null);
  const [linked, setLinked] = useState<GalleryImage | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const request = useRef(0);
  const pendingLiked = useRef(false);

  const isMobile = columns === 2;
  const likedKey = liked ? (favorites ?? []).join() : "";

  useEffect(() => {
    const size = () => setColumns(window.innerWidth <= 768 ? 2 : window.innerWidth <= 1024 ? 3 : 4);
    size();
    window.addEventListener("resize", size);
    return () => window.removeEventListener("resize", size);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  /** Filters grouped by what they answer, so the address reads ?occasion=wedding&style=traditional. */
  const filterParams = useCallback(() => {
    const groups: Record<string, string[]> = {};
    for (const slug of picked) (groups[categories.find((c) => c.slug === slug)?.dimension || "category"] ??= []).push(slug);
    for (const slug of pickedTags) (groups[tags.find((t) => t.slug === slug)?.dimension || "tag"] ??= []).push(slug);
    const params = new URLSearchParams(Object.entries(groups).map(([key, values]) => [key, values.join()]));
    if (q) params.set("q", q);
    return params;
  }, [picked, pickedTags, q, categories, tags]);

  /** Filters named in an address: used on arrival and when the assistant applies filters. */
  const readFilters = useCallback((params: URLSearchParams) => {
    const dimensions = new Set([...categories, ...tags].map((item) => item.dimension).filter(Boolean));
    const slugs: string[] = [];
    const tagSlugs: string[] = [];
    for (const [key, value] of params) {
      if (key !== "category" && key !== "tag" && !dimensions.has(key)) continue;
      for (const slug of value.split(",")) {
        if (key !== "tag" && categories.some((c) => c.slug === slug)) slugs.push(slug);
        else if (tags.some((t) => t.slug === slug)) tagSlugs.push(slug);
      }
    }
    return { slugs, tagSlugs };
  }, [categories, tags]);

  // Once per visit: filters come from the address, or from where the customer left this gallery.
  const arrived = useRef(false);
  useLayoutEffect(() => {
    if (arrived.current) return;
    arrived.current = true;
    const path = window.location.pathname;
    const params = new URLSearchParams(window.location.search);
    let requested = false;
    try {
      const pending = JSON.parse(sessionStorage.getItem(GALLERY_PENDING) ?? "null");
      sessionStorage.removeItem(GALLERY_PENDING);
      requested = Boolean(pending) || sessionStorage.getItem(OPEN_LIKED) === "1";
      if (pending?.sort === "oldest" || pending?.sort === "latest") setSort(pending.sort);
    } catch {}
    // A new request from the assistant or header always wins over what was saved.
    let key = pageKey(path, window.location.search);
    if (key === path) key = memory().last[path] ?? key;
    const saved = requested || params.has("look") ? null : readSnapshot(key);
    if (saved) {
      setPicked(saved.picked);
      setPickedTags(saved.pickedTags);
      setSearch(saved.q);
      setQ(saved.q);
      setSort(saved.sort);
      setLiked(saved.liked);
      setShowTags(saved.showTags);
      setShowFilters(saved.showFilters);
      // Favourites are read fresh; other lists come back exactly as they were, pages and order included.
      if (!saved.liked) {
        setImages(saved.images);
        setPage(saved.page);
        setHasMore(saved.hasMore);
        setTotal(saved.total);
        setLoading(false);
        initialKey.current = saved.apiKey;
      }
    } else {
      const { slugs, tagSlugs } = readFilters(params);
      if (slugs.length) setPicked(slugs);
      if (tagSlugs.length) setPickedTags(tagSlugs);
      const text = params.get("q");
      if (text) {
        setSearch(text);
        setQ(text);
      }
    }
    setReady(true);
  }, [readFilters]);

  // What was last reported belongs to this gallery only.
  useEffect(() => () => void delete window.llGallery, []);

  // The assistant replaces the filters wholesale; this gallery stays the single source of truth.
  useEffect(() => {
    const apply = (e: Event) => {
      const detail = (e as CustomEvent<ApplyDetail>).detail;
      const { slugs, tagSlugs } = readFilters(new URLSearchParams(detail.query));
      setPicked(slugs);
      setPickedTags(tagSlugs);
      setSearch("");
      setQ("");
      if (detail.sort === "oldest" || detail.sort === "latest") setSort(detail.sort);
      if (!detail.liked) setLiked(false);
      else if (favorites) setLiked(true);
      else pendingLiked.current = true;
    };
    window.addEventListener(GALLERY_APPLY, apply);
    return () => window.removeEventListener(GALLERY_APPLY, apply);
  }, [readFilters, favorites]);

  useEffect(() => {
    if (!ready) return;
    const params = filterParams().toString();
    window.history.replaceState(window.history.state, "", window.location.pathname + (params ? `?${params}` : ""));
  }, [ready, filterParams]);

  const query = useCallback(() => {
    const params = filterParams();
    params.set("sort", sort);
    if (!picked.length && category) params.set("category", category.slug);
    if (liked) params.set("ids", likedKey);
    // The visit's shuffle seed rides on every request except an explicit "Oldest first", so filters and Load More keep one order.
    if (sort !== "oldest") params.set("seed", seed.current);
    return params;
  }, [filterParams, sort, picked, category, liked, likedKey]);

  const load = useCallback(
    async (next: number) => {
      const current = ++request.current;
      const key = query().toString();
      setLoading(true);
      if (next === 1) {
        setImages([]);
        setHasMore(false);
      }
      try {
        const params = query();
        params.set("page", String(next));
        params.set("limit", String(PER_PAGE));
        const body = await getJson(`/api/gallery?${params}`);
        if (current !== request.current) return;
        const data: GalleryImage[] = body.data;
        setImages((previous) => {
          if (next === 1) return data;
          const seen = new Set(previous.map((i) => i.id));
          return [...previous, ...data.filter((i) => !seen.has(i.id))];
        });
        setTotal(body.pagination.total);
        setHasMore(body.pagination.hasNextPage);
        setPage(next);
        setLoadedKey(key);
      } catch {
        if (current === request.current) toast.error("Failed to load gallery");
      } finally {
        if (current === request.current) setLoading(false);
      }
    },
    [query],
  );

  useEffect(() => {
    if (!ready) return;
    setPreview(null);
    setLinked(null);
    const key = query().toString();
    if (initialKey.current === key) return setLoadedKey(key);
    initialKey.current = null;
    load(1);
  }, [load, ready, query]);

  const currentKey = query().toString();
  useEffect(() => {
    if (!ready || loading || loadedKey !== currentKey) return;
    const detail = { query: filterParams().toString(), sort, liked, total };
    window.llGallery = detail;
    window.dispatchEvent(new CustomEvent(GALLERY_STATE, { detail }));
  }, [ready, loading, loadedKey, currentKey, filterParams, sort, liked, total]);

  useEffect(() => {
    if (!ready || loading || loadedKey !== currentKey) return;
    saveSnapshot(pageKey(window.location.pathname, window.location.search), {
      apiKey: currentKey, picked, pickedTags, q, sort, liked, showTags, showFilters, images, page, hasMore, total,
    });
  }, [ready, loading, loadedKey, currentKey, picked, pickedTags, q, sort, liked, showTags, showFilters, images, page, hasMore, total]);

  useEffect(() => {
    track(category ? "category_view" : "gallery_view", category?.id);
  }, [category]);

  // A shared single look (?look=name).
  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get("look");
    if (!slug) return;
    const rest = new URLSearchParams(window.location.search);
    rest.delete("look");
    window.history.replaceState(null, "", window.location.pathname + (rest.size ? `?${rest}` : ""));
    getJson(`/api/gallery?look=${encodeURIComponent(slug)}&limit=1`)
      .then(({ data }) => {
        if (!data[0]) return void toast.info("This image is no longer available");
        setLinked(data[0]);
        setPreview(0);
      })
      .catch(() => {});
  }, []);

  // Phones load further pages while scrolling; larger screens use the button.
  useEffect(() => {
    if (!isMobile || !hasMore || loading || !sentinel.current) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && load(page + 1), { rootMargin: "300px" });
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [isMobile, hasMore, loading, page, load]);

  /* Favourites */
  useEffect(() => {
    if (!isLoggedIn) setLiked(false);
    else if (favorites && pendingLiked.current) {
      pendingLiked.current = false;
      setLiked(true);
    }
  }, [isLoggedIn, favorites]);

  useEffect(() => {
    const openLiked = () => {
      sessionStorage.removeItem(OPEN_LIKED_KEY);
      if (favorites) setLiked(true);
      else pendingLiked.current = true;
    };
    const reset = () => setLiked(false);
    if (sessionStorage.getItem(OPEN_LIKED_KEY) === "1") openLiked();
    window.addEventListener(OPEN_LIKED_EVENT, openLiked);
    window.addEventListener(RESET_FILTER_EVENT, reset);
    return () => {
      window.removeEventListener(OPEN_LIKED_EVENT, openLiked);
      window.removeEventListener(RESET_FILTER_EVENT, reset);
    };
  }, [favorites]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent(FILTER_CHANGED_EVENT, { detail: { liked, filter: liked ? "liked" : "all" } }));
  }, [liked]);
  /* Selection */
  const toggleSelect = (image: GalleryImage) =>
    setSelected((current) => {
      const next = new Map(current);
      if (!next.delete(image.id)) next.set(image.id, image.image_url);
      return next;
    });
  const selectVisible = () =>
    setSelected((current) => new Map([...current, ...images.map((i) => [i.id, i.image_url] as const)]));
  const selectMatching = async () => {
    const { data } = await getJson(`/api/gallery?${query()}&idsOnly=1`);
    const urls = new Map(images.map((i) => [i.id, i.image_url]));
    setSelected(new Map((data as string[]).map((id) => [id, urls.get(id) ?? ""])));
  };

  /* Sharing: each kind of content describes itself; ShareActions does the rest. */
  const selectionTarget = (): ShareTarget => {
    const ids = [...selected.keys()];
    const urls = [...selected.values()].filter(Boolean);
    return {
      kind: "collection",
      title: `${ids.length} selected look${ids.length > 1 ? "s" : ""}`,
      count: ids.length,
      images: urls.length === ids.length ? urls : undefined,
      resolveUrl: () => createShareLink(ids),
    };
  };

  const categoryTarget = (c: PublicCategory): ShareTarget => ({
    kind: "category",
    title: c.name,
    name: c.name,
    url: publicUrl(`/gallery/${c.slug}`),
    ref: c.id,
  });

  /** The filtered view as one link: a category page when that describes it exactly. */
  const onlyCategory = picked.length === 1 && !pickedTags.length && !q && !liked ? categories.find((c) => c.slug === picked[0]) : undefined;
  const resultsTarget = (): ShareTarget =>
    onlyCategory
      ? categoryTarget(onlyCategory)
      : {
          kind: "collection",
          title: "Matching looks",
          count: Math.min(total, 200),
          resolveUrl: async () => {
            const { data } = await getJson(`/api/gallery?${query()}&idsOnly=1`);
            if (total > data.length) toast.info(`The link holds the latest ${data.length} photographs`);
            return createShareLink(data);
          },
        };

  const askAbout = (ids: string[], template: string, images: string[] = []) =>
    setEnquiry({ template, imageIds: ids, images: images.filter(Boolean), category: category?.name ?? categories.find((c) => picked.includes(c.slug))?.name });

  /* Albums and comparisons that belong to what is on screen. */
  const scope = new Set(
    (picked.length ? categories.filter((c) => picked.includes(c.slug)) : category ? [category] : []).map((c) => c.id),
  );
  for (let grew = true; grew; ) {
    grew = false;
    for (const c of categories) if (c.parent && scope.has(c.parent) && !scope.has(c.id)) grew = Boolean(scope.add(c.id));
  }
  const inScope = (item: { categories: string[] }) => item.categories.some((id) => scope.has(id));
  const shownAlbums = liked || q ? [] : scope.size ? albums.filter(inScope) : albums;
  const shownComparisons = liked || q ? [] : transformations.filter(inScope);

  /* Filter chips */
  const mains = categories.filter((c) => c.parent === (category?.id ?? null));
  const openParents = categories.filter((c) => picked.includes(c.slug) || categories.some((s) => s.parent === c.id && picked.includes(s.slug)));
  const subs = categories.filter((c) => openParents.some((p) => p.id === c.parent && p.parent === (category?.id ?? null)));
  const rootId = (id: string) => { let c = categories.find((x) => x.id === id); while (c?.parent) c = categories.find((x) => x.id === c!.parent); return c?.id; };
  const pickedRoots = new Set(picked.flatMap((slug) => { const c = categories.find((x) => x.slug === slug); return c ? [rootId(c.id)] : []; }));
  const shownTags = pickedRoots.size === 0 ? tags : tags.filter((t) => !t.categories?.length || t.categories.some((id) => pickedRoots.has(rootId(id))) || pickedTags.includes(t.slug));
  const useTiles = !category && mains.filter((c) => c.cover).length >= 3;
  const filtered = picked.length > 0 || pickedTags.length > 0 || Boolean(q) || liked;
  const clear = () => {
    setPicked([]);
    setPickedTags([]);
    setSearch("");
    setQ("");
    setLiked(false);
  };

  const categoryChip = (c: PublicCategory) => (
    <button
      key={c.id}
      type="button"
      aria-pressed={picked.includes(c.slug)}
      className={`${chip} ${picked.includes(c.slug) ? styles.active : ""}`}
      onClick={() => setPicked(toggled(picked, c.slug))}
    >
      {c.name}
    </button>
  );

  const list = linked ? [linked, ...images.filter((i) => i.id !== linked.id)] : images;

  return (
    <div className={`${styles.galleryContainer} ${category ? "!pt-4" : ""} ${selected.size ? "!pb-56" : ""}`}>
      {useTiles && (
        <>
          <SectionHead kicker="Browse the Collection" title="Find Your Look" note="Choose a style to explore, or scroll to see everything." />
          <CategoryTiles categories={mains} picked={picked} onPick={(slug) => setPicked(toggled(picked, slug))} />
        </>
      )}
      <div className={showcase.filterCard}>
        <div className={`${showcase.controls} ${showFilters ? showcase.open : ""}`}>
          <label className={showcase.search}>
            <Search size={18} aria-hidden="true" />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search bridal, makeup, hair, nails…" aria-label="Search looks" />
            {search && (
              <button type="button" aria-label="Clear search" onClick={() => { setSearch(""); setQ(""); }}>
                <X size={15} />
              </button>
            )}
          </label>
          <button type="button" aria-expanded={showFilters} onClick={() => { setShowFilters(!showFilters); if (showFilters) setShowTags(false); }} className={`${showcase.ctrl} ${showcase.filterToggle} ${showFilters || pickedTags.length ? showcase.ctrlOn : ""}`}>
            <SlidersHorizontal size={16} /> Filters
            {pickedTags.length > 0 && <em>{pickedTags.length}</em>}
            <ChevronDown size={15} className={showFilters ? showcase.flip : ""} />
          </button>
          {tags.length > 0 && (
            <button type="button" aria-expanded={showTags} onClick={() => setShowTags(!showTags)} className={`${showcase.ctrl} ${showTags || pickedTags.length ? showcase.ctrlOn : ""}`}>
              <TagIcon size={16} /> Tags
              {pickedTags.length > 0 && <em>{pickedTags.length}</em>}
              <ChevronDown size={15} className={showTags ? showcase.flip : ""} />
            </button>
          )}
          <div className={`${styles.sortWrapper} ${showcase.sort}`}>
            <SlidersHorizontal size={14} className={styles.sortIcon} />
            <select value={sort} onChange={(e) => setSort(e.target.value)} className={styles.sortSelect} aria-label="Sort images">
              <option value="latest">Mixed</option>
              <option value="oldest">Oldest first</option>
            </select>
          </div>
          <Link href="/favourites" className={`${showcase.lookbook} ${favorites?.length ? showcase.lookbookOn : ""}`} aria-label={`Favourites, ${favorites?.length ?? 0} saved`}>
            <Heart size={17} fill={favorites?.length ? "currentColor" : "none"} />
            <span>Favourites</span>
            {Boolean(favorites?.length) && <em>{favorites!.length}</em>}
          </Link>
          <Link href="/lookbook" className={showcase.lookbook} aria-label={`My Lookbooks, ${lookbook.books?.length ?? 0}`}>
            <BookImage size={17} />
            <span>Lookbooks</span>
            {Boolean(lookbook.books?.length) && <em>{lookbook.books!.length}</em>}
          </Link>
        </div>

        <div className={`${showcase.chipRow} ${showcase.mainChips}`}>
          {!category && (
            <button type="button" className={`${chip} ${!filtered ? styles.active : ""}`} onClick={clear}>
              <RiGalleryView2 size={16} /> All Looks
            </button>
          )}
          {!useTiles && mains.map(categoryChip)}
          {isLoggedIn && !isMobile && (
            <button type="button" aria-pressed={liked} className={`${chip} ${liked ? styles.active : ""}`} onClick={() => setLiked(!liked)}>
              <Heart size={16} fill={liked ? "currentColor" : "none"} /> Liked
            </button>
          )}
        </div>
        {subs.length > 0 && (
          <div className={showcase.chipRow} aria-label="Subcategories">
            <span className={showcase.rowLabel}>Refine</span>
            {subs.map(categoryChip)}
          </div>
        )}

        {showTags && shownTags.length > 0 && (
          <div className={showcase.tagPanel}>
            {[...new Set(shownTags.map((t) => t.dimension || ""))].map((dimension) => (
              <div key={dimension || "other"} className={showcase.chipRow}>
                <span className={showcase.rowLabel}>{dimension || "Tags"}</span>
                {shownTags.filter((t) => (t.dimension || "") === dimension).map((t) => (
                  <button key={t.slug} type="button" aria-pressed={pickedTags.includes(t.slug)} className={`${chip} ${pickedTags.includes(t.slug) ? styles.active : ""}`} onClick={() => setPickedTags(toggled(pickedTags, t.slug))}>
                    {t.name}
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}

        <div className={showcase.statusRow}>
          <div className={showcase.active}>
            {filtered && <span className={showcase.rowLabel}>Showing</span>}
            {categories.filter((c) => picked.includes(c.slug)).map((c) => (
              <button key={c.id} type="button" className={showcase.pill} onClick={() => setPicked(toggled(picked, c.slug))} aria-label={`Remove ${c.name}`}>
                {c.name} <X size={13} />
              </button>
            ))}
            {tags.filter((t) => pickedTags.includes(t.slug)).map((t) => (
              <button key={t.slug} type="button" className={showcase.pill} onClick={() => setPickedTags(toggled(pickedTags, t.slug))} aria-label={`Remove ${t.name}`}>
                {t.name} <X size={13} />
              </button>
            ))}
            {q && (
              <button type="button" className={showcase.pill} onClick={() => { setSearch(""); setQ(""); }} aria-label="Remove search">
                “{q}” <X size={13} />
              </button>
            )}
            {liked && (
              <button type="button" className={showcase.pill} onClick={() => setLiked(false)} aria-label="Remove liked filter">
                Liked <X size={13} />
              </button>
            )}
            {filtered && (
              <button type="button" onClick={clear} className={showcase.clear}>Clear all</button>
            )}
          </div>
          <div className={showcase.meta}>
            {!loading && total > 0 && <span className={showcase.total}><b>{total}</b> image{total > 1 ? "s" : ""}</span>}
            {(category || (filtered && total > 0)) && (
              <span className={showcase.shareGroup}>
                <span className={showcase.shareLabel}>{category ? "Share category" : "Share results"}</span>
                <ShareActions variant="round" target={category ? categoryTarget(category) : resultsTarget()} />
              </span>
            )}
          </div>
        </div>
      </div>

      {shownAlbums.length > 0 && <AlbumShelf albums={shownAlbums} />}
      {shownComparisons.length > 0 && (
        <ShelfFrame label="Before and after" kicker="Real Results" title="Before & After" note="Drag the slider to see the transformation.">
          {shownComparisons.map((item) => (
            <BeforeAfter key={item.id} item={item} onEnquire={() => setEnquiry({ template: settings.messages.photo, category: category?.name, service: item.title, images: [item.before, item.after] })} />
          ))}
        </ShelfFrame>
      )}

      <div id={RESULTS_ID} className={showcase.gridHead}>
        <div>
          <span className={showcase.kicker}>{liked ? "Your Favourites" : filtered ? "Filtered Results" : "The Full Collection"}</span>
          <h2>{liked ? "Liked Looks" : filtered ? "Matching Looks" : "All Looks"}</h2>
        </div>
      </div>

      <div className={styles.gallery} >
        {images.map((image, index) => {
          const isSelected = selected.has(image.id);
          return (
            <div className={`${styles.item} ${isSelected ? "ring-4 ring-[#8b1fa2]" : ""}`} key={image.id} data-photo-id={image.id}>
              {image.isFeatured && !image.isPinned && (
                <span className={styles.featured}><Star size={12} fill="currentColor" /> Featured</span>
              )}
              {image.isPinned && (
                <div className={styles.pinnedBadge}>
                  <img src={PIN_ICON_URL} alt="Pinned" />
                </div>
              )}
              <img
                src={imgUrl(image.image_url, 640)}
                srcSet={imgSrcSet(image.image_url, CARD_WIDTHS)}
                sizes={CARD_SIZES}
                alt={image.alt || image.title || `${category?.name ?? "Makeup and hairstyle"} look ${refCode(image.id)} by Lovely Looks, Sholinghur`}
                // Only the first row (first page) is eager; everything else lazy-loads.
                loading={index < 4 && page === 1 ? "eager" : "lazy"}
                fetchPriority={index < 2 && page === 1 ? "high" : undefined}
                decoding="async"
                onClick={() => (selected.size ? toggleSelect(image) : (setLinked(null), setPreview(index)))}
                onContextMenu={settings.gallery.allowDownload ? undefined : (e) => e.preventDefault()}
              />
              {image.title && <div className={styles.caption}>{image.title}</div>}
              <button
                type="button"
                onClick={() => toggleSelect(image)}
                aria-pressed={isSelected}
                aria-label={`Select look ${refCode(image.id)}`}
                className={`absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white shadow ${isSelected ? "bg-[#7b1fa2] text-white" : "bg-black/30 text-white/80"}`}
              >
                <Check size={18} />
              </button>
            </div>
          );
        })}
        {loading && Array.from({ length: columns * (images.length ? 1 : 2) }, (_, i) => <div key={i} className={styles.skeletonItem} />)}
      </div>

      {!loading && !images.length && (
        <p className={styles.noImages}>{liked ? "You haven't liked any images yet." : "No images found for the selected filter."}</p>
      )}
      {!isMobile && hasMore && (
        <div className={styles.pagination}>
          <button type="button" onClick={() => load(page + 1)} disabled={loading} className={styles.loadMoreButton}>
            {loading ? "Loading..." : "Load More"}
          </button>
        </div>
      )}
      {isMobile && hasMore && (
        <div ref={sentinel} className={styles.infiniteScrollTrigger}>{loading ? "Loading more..." : "Scroll for more"}</div>
      )}

      {selected.size > 0 && (
        <SelectionBar
          count={selected.size}
          previews={[...selected.values()].filter(Boolean)}
          loaded={images.length}
          total={total}
          shareTarget={selectionTarget()}
          onSelectVisible={selectVisible}
          onSelectAll={selectMatching}
          onLookbook={() => lookbook.pick([...selected.keys()], [...selected.values()].filter(Boolean))}
          onClear={() => setSelected(new Map())}
          onEnquire={() => askAbout([...selected.keys()], settings.messages.enquiry, [...selected.values()])}
        />
      )}

      {preview !== null && list[preview] && (
        <Lightbox
          images={list}
          index={preview}
          onIndex={setPreview}
          onClose={() => setPreview(null)}
          total={total}
          hasMore={hasMore}
          onMore={() => !loading && load(page + 1)}
          protect={!settings.gallery.allowDownload}
          actions={(image) => <PreviewActions image={image} selected={selected.has(image.id)} onSelect={() => toggleSelect(image)} category={category?.name ?? categories.find((c) => picked.includes(c.slug))?.name} />}
        />
      )}
      {enquiry && <EnquirySheet request={enquiry} onClose={() => setEnquiry(null)} />}
    </div>
  );
}
