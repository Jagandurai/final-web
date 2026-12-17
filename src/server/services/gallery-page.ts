import type { GalleryImage } from "@/src/lib/shared";
import { listTags, publicCategories } from "./category.service";
import { listImages } from "./gallery.service";

/** The first page of photographs, so they are in the server's HTML. Same order rules as the browser. */
export async function firstPhotos(category?: string): Promise<{ data: GalleryImage[]; total: number; hasMore: boolean; seed: string } | undefined> {
  try {
    const seed = Math.random().toString(36).slice(2, 10);
    const query = new URLSearchParams({ sort: "latest", page: "1", limit: "18", ...(category && { category }), seed });
    const { data, pagination } = await listImages(query);
    const images: GalleryImage[] = JSON.parse(JSON.stringify(data));
    return { data: images, total: pagination.total, hasMore: pagination.hasNextPage, seed };
  } catch (error) {
    console.warn("Gallery photographs unavailable:", (error as Error).message);
  }
}

/** Filter data for the gallery pages; an unreachable database leaves the grid usable. */
export async function galleryFilters() {
  try {
    const [categories, tags] = await Promise.all([publicCategories(), listTags()]);
    return { categories, tags: tags.map(({ name, slug, dimension, categories }) => ({ name, slug, dimension, categories })) };
  } catch (error) {
    console.warn("Gallery filters unavailable:", (error as Error).message);
    return { categories: [], tags: [] };
  }
}
