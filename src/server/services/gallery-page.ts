import { listTags, publicCategories } from "./category.service";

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
