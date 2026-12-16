"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Check, Download, Heart, MessageCircleQuestion } from "lucide-react";
import styles from "./BodyImage.module.scss";
import EnquirySheet from "@/src/components/Enquiry/EnquirySheet";
import { createShareLink } from "@/src/components/Enquiry/share";
import LookbookButton from "@/src/components/Lookbook/LookbookButton";
import ShareActions from "@/src/components/Share/ShareActions";
import { useFavorites } from "@/src/context/FavoritesContext";
import { useSettings } from "@/src/context/SettingsContext";
import { publicUrl, type ShareTarget } from "@/src/lib/sharing";
import { cld, type GalleryImage } from "@/src/lib/shared";

function photoTarget(image: GalleryImage): ShareTarget {
  const slug = /\/([A-Za-z0-9_-]+)(?:\.[A-Za-z0-9]+)?$/.exec(image.image_url)?.[1];
  const stable = slug && /\/gallery\/[^/]+$/.test(image.image_url);
  const base = { kind: "photo" as const, title: image.title ?? "", images: [image.image_url], ref: image.id };
  return stable ? { ...base, url: publicUrl(`/look/${slug}`) } : { ...base, resolveUrl: () => createShareLink([image.id]) };
}

/** The buttons under a photograph, the same wherever it is previewed. */
export default function PreviewActions({
  image,
  selected,
  onSelect,
  category,
}: {
  image: GalleryImage;
  selected?: boolean;
  /** Given only where photographs can be ticked. */
  onSelect?: () => void;
  category?: string;
}) {
  const favorites = useFavorites();
  const settings = useSettings();
  const [enquire, setEnquire] = useState(false);
  const liked = favorites.has(image.id);
  const likeLabel = liked ? "Remove from Favourites" : "Add to Favourites";

  return (
    <>
      <button type="button" className={`${styles.iconButton} ${liked ? styles.likeActive : styles.likeIcon}`} onClick={() => favorites.toggle(image.id)} aria-label={likeLabel} title={likeLabel}>
        <Heart size={22} fill={liked ? "currentColor" : "none"} />
      </button>
      <LookbookButton imageId={image.id} variant="lightbox" previews={[image.image_url]} />
      <ShareActions variant="lightbox" target={photoTarget(image)} />
      {onSelect && (
        <button type="button" className={styles.iconButton} onClick={onSelect} aria-pressed={selected} aria-label="Select this look" title="Select this look" style={selected ? { background: "#7b1fa2", color: "#fff" } : { color: "#4a1063" }}>
          <Check size={22} strokeWidth={3} />
        </button>
      )}
      <button type="button" className={styles.iconButton} onClick={() => setEnquire(true)} aria-label="Enquire with the salon on WhatsApp" title="Enquire with the salon" style={{ color: "#a8690a" }}>
        <MessageCircleQuestion size={22} strokeWidth={2.4} />
      </button>
      {settings.gallery.allowDownload && (
        <a className={styles.iconButton} href={cld(image.image_url, "fl_attachment")} aria-label="Download" style={{ color: "#4a1063" }}>
          <Download size={22} strokeWidth={2.4} />
        </a>
      )}
      {enquire &&
        createPortal(
          <EnquirySheet request={{ template: settings.messages.photo, imageIds: [image.id], images: [image.image_url], category }} onClose={() => setEnquire(false)} />,
          document.body,
        )}
    </>
  );
}
