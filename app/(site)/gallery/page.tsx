import Hero from "@/src/components/Gallery/Hero";
import BodyImage from "@/src/components/Gallery/BodyImage";
import { galleryFilters } from "@/src/server/services/gallery-page";
import { pageMetadata } from "@/src/server/services/seo";
import { publicAlbums, publicTransformations } from "@/src/server/services/album.service";

export const dynamic = "force-dynamic";

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  const metadata = await pageMetadata("gallery");
  // Filter combinations are for sharing, not for search engines.
  return Object.keys(await searchParams).length ? { ...metadata, robots: { index: false, follow: true } } : metadata;
}

export default async function GalleryPage() {
  const { categories, tags } = await galleryFilters();
  const [albums, transformations] = await Promise.all([publicAlbums(), publicTransformations()]).catch(() => [[], []] as const);
  return (
    <main>
      <Hero />
      <div id="gallery">
        <BodyImage categories={categories.map(({ seo: _, ...c }) => c)} tags={tags} albums={[...albums]} transformations={[...transformations]} />
      </div>
    </main>
  );
}
