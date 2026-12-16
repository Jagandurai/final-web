import Hero from "@/src/components/Gallery/Hero";
import BodyImage from "@/src/components/Gallery/BodyImage";
import GalleryLinks from "@/src/components/Gallery/GalleryLinks";
import JsonLd from "@/src/components/JsonLd";
import { firstPhotos, galleryFilters } from "@/src/server/services/gallery-page";
import { breadcrumbJsonLd, collectionJsonLd, pageMetadata } from "@/src/server/services/seo";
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
  const initial = await firstPhotos();
  return (
    <main>
      <JsonLd data={breadcrumbJsonLd([{ name: "Gallery", path: "/gallery" }])} />
      <JsonLd data={collectionJsonLd("/gallery", "Makeup and hairstyle gallery in Sholinghur", initial?.data ?? [])} />
      <Hero />
      <div id="gallery">
        <BodyImage initial={initial} categories={categories.map(({ seo: _, ...c }) => c)} tags={tags} albums={[...albums]} transformations={[...transformations]} />
      </div>
      <GalleryLinks title="Browse gallery categories" />
    </main>
  );
}
