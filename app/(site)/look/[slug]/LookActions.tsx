"use client";

import PreviewActions from "@/src/components/Gallery/PreviewActions";
import styles from "@/src/components/Gallery/BodyImage.module.scss";
import type { GalleryImage } from "@/src/lib/shared";

export default function LookActions({ id, title, imageUrl }: { id: string; title: string; imageUrl: string }) {
  return (
    <div className={`${styles.previewActions} rounded-full bg-[#2a1d33]`}>
      <PreviewActions image={{ id, title, image_url: imageUrl } as GalleryImage} />
    </div>
  );
}
