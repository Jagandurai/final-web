"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "react-toastify";
import { ArrowLeft, BookImage, CalendarCheck, Check, Heart, Trash2, X } from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import Lightbox from "@/src/components/Gallery/Lightbox";
import PreviewActions from "@/src/components/Gallery/PreviewActions";
import ShareActions from "@/src/components/Share/ShareActions";
import EnquirySheet, { type EnquiryRequest } from "@/src/components/Enquiry/EnquirySheet";
import { useBookingContext } from "@/src/components/Booking/BookingContext";
import { createShareLink } from "@/src/components/Enquiry/share";
import { useFavorites } from "@/src/context/FavoritesContext";
import { useLookbook } from "@/src/context/LookbookContext";
import { useSettings } from "@/src/context/SettingsContext";
import { refCode, thumb, type GalleryImage } from "@/src/lib/shared";
import type { ShareTarget } from "@/src/lib/sharing";
import styles from "../lookbook/Lookbook.module.scss";

function Back() {
  return (
    <Link href="/gallery" className={styles.back}>
      <ArrowLeft size={16} /> Back to gallery
    </Link>
  );
}

export default function FavouritesView() {
  const settings = useSettings();
  const lookbook = useFavorites();
  const books = useLookbook();
  const [chosen, setChosen] = useState<string[]>([]);
  const { enquireLooks } = useBookingContext() as unknown as { enquireLooks: (ids: string[]) => void };
  const [images, setImages] = useState<GalleryImage[] | null>(null);
  const [preview, setPreview] = useState<number | null>(null);
  const [enquiry, setEnquiry] = useState<EnquiryRequest | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const key = lookbook.ids?.join() ?? null;

  useEffect(() => {
    if (key === null) return;
    let current = true;
    const ids = key ? key.split(",") : [];
    (async () => {
      const found: GalleryImage[] = [];
      for (let i = 0; i < ids.length; i += 100) {
        const res = await fetch(`/api/gallery?ids=${ids.slice(i, i + 100)}&limit=100`, { cache: "no-store" });
        if (!res.ok) throw new Error();
        found.push(...(await res.json()).data);
      }
      // Hidden or deleted photographs are not returned, so they drop out here.
      const byId = new Map(found.map((image) => [image.id, image]));
      if (current) setImages(ids.flatMap((id) => byId.get(id) ?? []));
    })().catch(() => current && toast.error("Could not load your favourites"));
    return () => {
      current = false;
    };
  }, [key]);

  // The "clear all" confirmation lapses on its own.
  useEffect(() => {
    if (!confirmClear) return;
    const timer = setTimeout(() => setConfirmClear(false), 3500);
    return () => clearTimeout(timer);
  }, [confirmClear]);

  const ids = images?.map((i) => i.id) ?? [];
  const shareTarget: ShareTarget = {
    kind: "collection",
    title: "My favourites",
    count: ids.length,
    images: images && images.length <= 10 ? images.map((i) => i.image_url) : undefined,
    resolveUrl: () => createShareLink(ids),
  };

  return (
    <main className={styles.page}>
      <section className={styles.band}>
        <div className={styles.bandInner}>
          <Back />
          <div className={styles.row}>
            <header className={styles.head}>
              <span className={styles.kicker}>Looks you liked</span>
              <h1>My <em>Favourites</em></h1>
              {images && images.length > 0 && (
                <p className={styles.count}>
                  <Heart size={15} fill="currentColor" /> <b>{images.length}</b> look{images.length > 1 ? "s" : ""} liked
                </p>
              )}
            </header>
            {images && images.length > 0 && (
              <div className={styles.actions} role="toolbar" aria-label="Favourites actions">
                <ShareActions variant="dark" target={shareTarget} />
                <button
                  type="button"
                  className={`${styles.act} ${styles.enquire}`}
                  title="Send an enquiry to the salon on WhatsApp"
                  onClick={() => setEnquiry({ template: settings.messages.lookbook, imageIds: ids, images: images.slice(0, 3).map((i) => i.image_url) })}
                >
                  <FaWhatsapp size={19} /> Enquire
                </button>
                <button type="button" className={`${styles.act} ${styles.book}`} onClick={() => books.pick(chosen.length ? chosen : ids, images.filter((i) => chosen.includes(i.id) || !chosen.length).slice(0, 3).map((i) => i.image_url))} title="Add to Lookbook">
                  <BookImage size={17} /> Add {chosen.length ? `${chosen.length} selected` : "all"} to Lookbook
                </button>
                <button type="button" className={`${styles.act} ${styles.book}`} onClick={() => enquireLooks(ids)}>
                  <CalendarCheck size={17} /> Book these
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className={styles.wrap}>
        {images === null ? (
          <div className={styles.grid} aria-busy="true" aria-label="Loading your favourites">
            {Array.from({ length: 8 }, (_, i) => <div key={i} className={styles.skeleton} />)}
          </div>
        ) : !images.length ? (
          <div className={styles.empty}>
            <span className={styles.heart}><Heart size={34} /></span>
            <h2>No favourites yet</h2>
            <p>Tap the heart on any look in the gallery to keep it here. Favourites are separate from your Lookbooks.</p>
            <Link href="/gallery" className={styles.cta}>Explore the gallery</Link>
          </div>
        ) : (
          <>
            <div className={styles.grid}>
              {images.map((image, index) => (
                <article key={image.id} data-photo-id={image.id} className={styles.card} style={{ animationDelay: `${Math.min(index, 12) * 55}ms` }}>
                  <button type="button" className={styles.photo} onClick={() => setPreview(index)} aria-label={`Open look ${refCode(image.id)}`}>
                    <img src={thumb(image.image_url, 700)} alt={image.alt || image.title || `Look ${refCode(image.id)}`} loading="lazy" />
                    <span className={styles.shade} />
                    <span className={styles.name}>{image.title || refCode(image.id)}</span>
                  </button>
                  <span className={styles.saved} aria-hidden="true"><Heart size={14} fill="currentColor" /></span>
                  <button type="button" aria-pressed={chosen.includes(image.id)} aria-label={`Select look ${refCode(image.id)}`} onClick={() => setChosen((c) => (c.includes(image.id) ? c.filter((i) => i !== image.id) : [...c, image.id]))} style={{ position: "absolute", bottom: 8, right: 8, width: 32, height: 32, borderRadius: "50%", border: "2px solid #fff", background: chosen.includes(image.id) ? "#7b1fa2" : "rgba(0,0,0,.35)", color: "#fff", display: "grid", placeItems: "center" }}><Check size={16} /></button>
                  <button type="button" title="Remove from Favourites" aria-label={`Remove look ${refCode(image.id)} from Favourites`} onClick={() => lookbook.remove([image.id])} className={styles.remove}>
                    <X size={16} />
                  </button>
                </article>
              ))}
            </div>

            <div className={styles.foot}>
              <button
                type="button"
                className={`${styles.clear} ${confirmClear ? styles.sure : ""}`}
                onClick={() => (confirmClear ? (lookbook.remove(lookbook.ids ?? []), setConfirmClear(false)) : setConfirmClear(true))}
              >
                <Trash2 size={15} /> {confirmClear ? "Tap again to remove all favourites" : "Clear favourites"}
              </button>
            </div>
          </>
        )}
      </div>

      {preview !== null && images?.[preview] && (
        <Lightbox images={images} index={preview} onIndex={setPreview} onClose={() => setPreview(null)} protect={!settings.gallery.allowDownload} actions={(image) => <PreviewActions image={image} selected={chosen.includes(image.id)} onSelect={() => setChosen((c) => (c.includes(image.id) ? c.filter((i) => i !== image.id) : [...c, image.id]))} />} />
      )}
      {enquiry && <EnquirySheet request={enquiry} onClose={() => setEnquiry(null)} />}
    </main>
  );
}
