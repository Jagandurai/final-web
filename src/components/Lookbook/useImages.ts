"use client";

import { useEffect, useState } from "react";
import type { GalleryImage } from "@/src/lib/shared";

/** Loads photographs by id for Lookbook cards. Unpublished or deleted ones are simply not returned. */
export function useImages(ids: string[] | null) {
  const [byId, setById] = useState<Map<string, GalleryImage>>(new Map());
  const [loading, setLoading] = useState(true);
  const key = ids?.join() ?? null;
  useEffect(() => {
    if (key === null) return;
    let current = true;
    const list = key ? key.split(",") : [];
    (async () => {
      const found: GalleryImage[] = [];
      for (let i = 0; i < list.length; i += 100) {
        const res = await fetch(`/api/gallery?ids=${list.slice(i, i + 100)}&limit=100`, { cache: "no-store" });
        if (res.ok) found.push(...(await res.json()).data);
      }
      if (current) {
        setById(new Map(found.map((f) => [f.id, f])));
        setLoading(false);
      }
    })().catch(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [key]);
  return { byId, loading };
}
