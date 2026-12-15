"use client";

import { BookImage, Check } from "lucide-react";
import { useLookbook } from "@/src/context/LookbookContext";
import styles from "./Lookbook.module.scss";

/**
 * The Lookbook icon for one photograph. Its active state depends only on Lookbook membership
 * (never on Favourites), and clicking it always opens the dialog so membership is managed, not wiped.
 */
export default function LookbookButton({ imageId, variant = "card", previews }: { imageId: string; variant?: "card" | "lightbox"; previews?: string[] }) {
  const lookbook = useLookbook();
  const inBook = lookbook.has(imageId);
  const label = inBook ? "Manage Lookbooks" : "Add to Lookbook";
  return (
    <button
      type="button"
      className={`${styles.iconBtn} ${styles[variant]} ${inBook ? styles.active : ""}`}
      title={label}
      aria-label={label}
      aria-pressed={inBook}
      onClick={(e) => {
        e.stopPropagation();
        lookbook.pick([imageId], previews);
      }}
    >
      <BookImage size={variant === "card" ? 18 : 22} />
      {inBook && <span className={styles.tick} aria-hidden="true"><Check size={9} strokeWidth={4} /></span>}
    </button>
  );
}
