"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode, type TouchEvent as RTouchEvent } from "react";
import { ChevronLeft, ChevronRight, RefreshCw, X, ZoomIn, ZoomOut } from "lucide-react";
import styles from "./BodyImage.module.scss";
import { refCode, track, type GalleryImage } from "@/src/lib/shared";
import { variant } from "@/src/lib/images";
import { constrained, isLoaded, loadImage, preload } from "@/src/lib/imagePreload";

const MAX_SCALE = 4;
const SWIPE_PX = 50;

/** Preview size for this screen; one value per session so preloading and rendering use the same URL. */
function previewUrl(url: string) {
  const w = typeof window === "undefined" ? 1080 : window.innerWidth;
  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  return variant.preview(url, w, dpr);
}

export default function Lightbox({
  images,
  index,
  onIndex,
  onClose,
  protect,
  actions,
  total,
  hasMore = false,
  onMore,
}: {
  images: GalleryImage[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
  protect?: boolean;
  actions: (image: GalleryImage) => ReactNode;
  /** For paged galleries: the full count, and how to fetch the next page from inside the preview. */
  total?: number;
  hasMore?: boolean;
  onMore?: () => void;
}) {
  const image = images[index];
  const closeRef = useRef(onClose);
  const moreRef = useRef(onMore);
  useEffect(() => {
    closeRef.current = onClose;
    moreRef.current = onMore;
  });

  // Fetch the next page a few photographs before the loaded ones run out.
  useEffect(() => {
    if (hasMore && index >= images.length - 4) moreRef.current?.();
  }, [hasMore, index, images.length]);

  const direction = useRef<1 | -1>(1);
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  });
  const zoomed = view.scale > 1.01;
  const reduced = useMemo(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);

  const step = useCallback(
    (by: number) => {
      direction.current = by > 0 ? 1 : -1;
      // At the end of what is loaded, wait for the next page instead of jumping back to the start.
      if (by > 0 && hasMore && index + by >= images.length) return void moreRef.current?.();
      setView({ scale: 1, x: 0, y: 0 });
      onIndex((index + by + images.length) % images.length);
    },
    [index, images.length, onIndex, hasMore],
  );

  // The browser Back button closes the preview instead of leaving the page.
  useEffect(() => {
    if (!window.history.state?.previewOpen) window.history.pushState({ previewOpen: true }, "", window.location.href);
    const pop = () => closeRef.current();
    window.addEventListener("popstate", pop);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("popstate", pop);
      document.body.style.overflow = "";
    };
  }, []);
  const close = () => (window.history.state?.previewOpen ? window.history.back() : onClose());

  const zoomBy = useCallback((factor: number) => {
    setView((v) => {
      const scale = Math.min(MAX_SCALE, Math.max(1, v.scale * factor));
      return scale <= 1.01 ? { scale: 1, x: 0, y: 0 } : { ...v, scale };
    });
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "Escape") close();
      if (e.key === "+" || e.key === "=") zoomBy(1.5);
      if (e.key === "-") zoomBy(1 / 1.5);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  /* Progressive loading: thumbnail shows at once, the preview replaces it once decoded. */
  const src = image ? previewUrl(image.image_url) : "";
  const [shown, setShown] = useState<{ src: string; ok: boolean } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!src) return;
    let current = true; // a newer selection must never be overwritten by an older request
    setFailed(null);
    if (isLoaded(src)) setShown({ src, ok: true });
    else {
      setShown(null);
      loadImage(src, "high").then((ok) => {
        if (!current) return;
        if (ok) setShown({ src, ok: true });
        else setFailed(src);
      });
    }
    return () => {
      current = false;
    };
  }, [src, attempt]);

  // Keyed on the id, so a newly arrived page does not count the same view again.
  useEffect(() => {
    if (image?.id) track("image_view", image.id);
  }, [image?.id]);

  /* Adjacent photographs, in the direction of travel first. The current one always goes first. */
  useEffect(() => {
    if (!image) return;
    const at = (by: number) => images[(index + by + images.length) % images.length];
    const dir = direction.current;
    const fast = !constrained();
    const small = window.innerWidth < 768;
    const order = small ? [dir] : [dir, -dir, dir * 2];
    if (!fast) return;
    const timer = window.setTimeout(() => {
      order.forEach((by) => {
        const next = images.length > Math.abs(by) ? at(by) : null;
        if (next && next.id !== image.id) preload(previewUrl(next.image_url));
      });
    }, 150); // let the current photograph claim the network first
    return () => window.clearTimeout(timer);
  }, [image, images, index]);

  /* Sharper copy only when zoomed beyond the preview's resolution. */
  const [hdFor, setHd] = useState<{ id: string; url: string } | null>(null);
  const hd = hdFor && hdFor.id === image?.id ? hdFor.url : null;
  const wantHd = view.scale >= 1.6;
  useEffect(() => {
    if (!image || !wantHd) return;
    const url = variant.zoom(image.image_url);
    if (url === src) return;
    let current = true;
    loadImage(url, "high").then((ok) => current && ok && setHd({ id: image.id, url }));
    return () => {
      current = false;
    };
  }, [image, wantHd, src]);

  /* Gestures: one finger swipes (unzoomed) or pans (zoomed), two fingers pinch, double tap zooms. */
  const touch = useRef<{ x: number; y: number; dist: number; scale: number; pinching: boolean; moved: boolean }>({ x: 0, y: 0, dist: 0, scale: 1, pinching: false, moved: false });
  const lastTap = useRef(0);
  const distance = (t: RTouchEvent["touches"]) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const onTouchStart = (e: RTouchEvent) => {
    const g = touch.current;
    g.moved = false;
    if (e.touches.length === 2) {
      g.pinching = true;
      g.dist = distance(e.touches);
      g.scale = viewRef.current.scale;
    } else {
      g.pinching = false;
      g.x = e.touches[0].clientX;
      g.y = e.touches[0].clientY;
    }
  };
  const onTouchMove = (e: RTouchEvent) => {
    const g = touch.current;
    if (e.touches.length === 2 && g.pinching) {
      const scale = Math.min(MAX_SCALE, Math.max(1, (g.scale * distance(e.touches)) / g.dist));
      setView((v) => (scale <= 1.01 ? { scale: 1, x: 0, y: 0 } : { ...v, scale }));
      g.moved = true;
    } else if (e.touches.length === 1 && !g.pinching && viewRef.current.scale > 1.01) {
      const t = e.touches[0];
      setView((v) => ({ ...v, x: v.x + t.clientX - g.x, y: v.y + t.clientY - g.y }));
      g.x = t.clientX;
      g.y = t.clientY;
      g.moved = true;
    }
  };
  const onTouchEnd = (e: RTouchEvent) => {
    const g = touch.current;
    if (g.pinching) {
      if (e.touches.length === 0) g.pinching = false;
      return;
    }
    const t = e.changedTouches[0];
    const dx = t.clientX - g.x;
    const dy = t.clientY - g.y;
    if (viewRef.current.scale <= 1.01 && Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.4) return step(dx < 0 ? 1 : -1);
    if (!g.moved && Math.abs(dx) < 10 && Math.abs(dy) < 10) {
      const now = Date.now();
      if (now - lastTap.current < 300) {
        setView((v) => (v.scale > 1.01 ? { scale: 1, x: 0, y: 0 } : { scale: 2.5, x: 0, y: 0 }));
        lastTap.current = 0;
      } else lastTap.current = now;
    }
  };

  // Mouse: click toggles zoom, drag pans when zoomed, wheel zooms.
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const onPointerDown = (e: RPointerEvent) => {
    if (e.pointerType === "touch") return;
    drag.current = { x: e.clientX, y: e.clientY, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerType === "touch") return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    if (viewRef.current.scale > 1.01) {
      setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
      d.x = e.clientX;
      d.y = e.clientY;
    }
  };
  const onPointerUp = (e: RPointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || e.pointerType === "touch" || d.moved) return;
    setView((v) => (v.scale > 1.01 ? { scale: 1, x: 0, y: 0 } : { scale: 2.5, x: 0, y: 0 }));
  };

  if (!image) return null;
  const alt = image.alt || image.title || `Look ${refCode(image.id)}`;
  const ready = shown?.src === src;
  const fade = reduced ? undefined : "opacity 160ms ease-out";
  const strip = images.length > 1 ? [-3, -2, -1, 0, 1, 2, 3].map((o) => ({ o, img: images[index + o] })).filter((s) => s.img) : [];

  return (
    <div className={styles.previewOverlay} onClick={close} role="dialog" aria-modal="true" aria-label="Photo preview" style={{ paddingTop: "max(1rem, env(safe-area-inset-top))", paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
      <div className={styles.previewContainer} onClick={(e) => e.stopPropagation()}>
        <button type="button" className={styles.closeButton} onClick={close} aria-label="Close preview">
          <X size={18} />
        </button>
        {images.length > 1 && (
          <button type="button" className={`${styles.arrow} ${styles.leftArrow}`} onClick={() => step(-1)} aria-label="Previous photo">
            <ChevronLeft size={20} />
          </button>
        )}
        <div className={styles.previewContent}>
          <div
            style={{ position: "relative", overflow: "hidden", borderRadius: 18, touchAction: "none", maxWidth: "100%", cursor: zoomed ? "grab" : "zoom-in" }}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onWheel={(e) => zoomBy(e.deltaY < 0 ? 1.2 : 1 / 1.2)}
          >
            <div style={{ position: "relative", transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`, transformOrigin: "center", willChange: zoomed ? "transform" : undefined }}>
              {/* Already-cached gallery picture, shown at once with a blurred backdrop */}
              <img
                key={`t-${image.id}`}
                src={variant.card(image.image_url)}
                alt={alt}
                className={styles.previewImage}
                style={{ minHeight: "min(55vh, 480px)", background: `#2a1d33 url(${variant.blur(image.image_url)}) center/cover` }}
                onContextMenu={protect ? (e) => e.preventDefault() : undefined}
                draggable={false}
                decoding="async"
              />
              {ready && (
                <img
                  key={`p-${src}`}
                  src={src}
                  alt=""
                  aria-hidden
                  className={styles.previewImage}
                  style={{ position: "absolute", inset: 0, width: "100%", height: "100%", transition: fade }}
                  onContextMenu={protect ? (e) => e.preventDefault() : undefined}
                  draggable={false}
                />
              )}
              {hd && hd !== src && (
                <img
                  key={`z-${hd}`}
                  src={hd}
                  alt=""
                  aria-hidden
                  className={styles.previewImage}
                  style={{ position: "absolute", inset: 0, width: "100%", height: "100%", transition: fade }}
                  onContextMenu={protect ? (e) => e.preventDefault() : undefined}
                  draggable={false}
                />
              )}
            </div>
            {failed === src && (
              <button
                type="button"
                onClick={() => setAttempt((n) => n + 1)}
                onPointerDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                onTouchEnd={(e) => e.stopPropagation()}
                className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-sm font-semibold text-[#4a1063] shadow"
              >
                <RefreshCw size={16} /> Retry full quality
              </button>
            )}
            <div className="absolute left-2 top-2 flex gap-1" onPointerDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} onTouchEnd={(e) => e.stopPropagation()}>
              <button type="button" onClick={() => zoomBy(1.5)} aria-label="Zoom in" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#111]"><ZoomIn size={18} /></button>
              <button type="button" onClick={() => zoomBy(1 / 1.5)} aria-label="Zoom out" disabled={!zoomed} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#111] disabled:opacity-40"><ZoomOut size={18} /></button>
            </div>
          </div>
          <p className="mt-2 text-center text-xs text-white/80" aria-live="polite">
            {images.length > 1 && <span>{index + 1} / {Math.max(total ?? 0, images.length)} · </span>}
            {image.title ? `${image.title} · ` : ""}
            {refCode(image.id)}
            {hasMore && index === images.length - 1 ? " · Loading more…" : ""}
          </p>
          {strip.length > 1 && (
            <div className="mt-2 hidden gap-1.5 md:flex" aria-label="Nearby photographs">
              {strip.map(({ o, img }) => (
                <button key={img!.id} type="button" onClick={() => step(o)} aria-label={`Show photo ${index + o + 1}`} className={`h-12 w-10 overflow-hidden rounded-md ${o === 0 ? "ring-2 ring-white" : "opacity-60 hover:opacity-100"}`}>
                  <img src={variant.thumb(img!.image_url)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" draggable={false} />
                </button>
              ))}
            </div>
          )}
          <div className={styles.previewActions} onClick={(e) => e.stopPropagation()}>
            {actions(image)}
          </div>
        </div>
        {images.length > 1 && (
          <button type="button" className={`${styles.arrow} ${styles.rightArrow}`} onClick={() => step(1)} aria-label="Next photo">
            <ChevronRight size={28} />
          </button>
        )}
      </div>
    </div>
  );
}
