import type { GalleryImage } from "@/src/lib/shared";
import { listTags, publicCategories } from "./category.service";
import { listImages } from "./gallery.service";
import { getSettings } from "./settings.service";

/** The first page of photographs, so they are in the server's HTML. Same order rules as the browser. */
export async function firstPhotos(category?: string): Promise<{ data: GalleryImage[]; total: number; hasMore: boolean } | undefined> {
  try {
    const query = new URLSearchParams({ sort: "latest", page: "1", limit: "18", ...(category && { category }) });
    const [{ data, pagination }, { gallery }] = await Promise.all([listImages(query), getSettings()]);
    const images: GalleryImage[] = JSON.parse(JSON.stringify(data));
    if (gallery.shuffle) {
      const rest = images.filter((i) => !i.isPinned);
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [rest[i], rest[j]] = [rest[j], rest[i]];
      }
      images.splice(0, images.length, ...images.filter((i) => i.isPinned), ...rest);
    }
    return { data: images, total: pagination.total, hasMore: pagination.hasNextPage };
  } catch (error) {
    console.warn("Gallery photographs unavailable:", (error as Error).message);
  }
}

/** Filter data for the gallery pages; an unreachable database leaves the grid usable. */
export async function galleryFilters() {
  try {
    const [categories, tags] = await Promise.all([publicCategories(), listTags()]);
    return { categories, tags: tags.map(({ name, slug, dimension }) => ({ name, slug, dimension })) };
  } catch (error) {
    console.warn("Gallery filters unavailable:", (error as Error).message);
    return { categories: [], tags: [] };
  }
}
