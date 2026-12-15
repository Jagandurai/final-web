"use client";

import ShareActions from "@/src/components/Share/ShareActions";
import { publicUrl } from "@/src/lib/sharing";

export default function LookActions({ slug, id, title, imageUrl }: { slug: string; id: string; title: string; imageUrl: string }) {
  return <ShareActions variant="light" target={{ kind: "photo", title, images: [imageUrl], url: publicUrl(`/look/${slug}`), ref: id }} />;
}
