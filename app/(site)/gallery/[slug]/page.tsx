import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import BodyImage from "@/src/components/Gallery/BodyImage";
import JsonLd from "@/src/components/JsonLd";
import GalleryLinks from "@/src/components/Gallery/GalleryLinks";
import { movedSlug } from "@/src/server/services/category.service";
import { firstPhotos, galleryFilters } from "@/src/server/services/gallery-page";
import { breadcrumbJsonLd, buildMetadata, collectionJsonLd } from "@/src/server/services/seo";
import { publicAlbums, publicTransformations } from "@/src/server/services/album.service";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

async function find(slug: string) {
  const filters = await galleryFilters();
  return { ...filters, category: filters.categories.find((c) => c.slug === slug) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await find((await params).slug);
  if (!category) return {};
  return buildMetadata(
    `/gallery/${category.slug}`,
    { ...category.seo, noindex: category.seo.noindex || category.count === 0 },
    {
      title: `${category.name} in Sholinghur | Lovely Looks`,
      description: category.description || `Explore real ${category.name} photographs from Lovely Looks Beauty Salon in Sholinghur.`,
      image: category.cover,
    },
  );
}

export default async function CategoryPage({ params }: Props) {
  const { slug } = await params;
  const { category, categories, tags } = await find(slug);
  if (!category) {
    const current = await movedSlug(slug).catch(() => null);
    if (current) permanentRedirect(`/gallery/${current}`);
    notFound();
  }
  const trail = [category];
  for (let parent = category.parent; parent && trail.length <= categories.length; ) {
    const found = categories.find((c) => c.id === parent);
    if (!found) break;
    trail.unshift(found);
    parent = found.parent;
  }
  const crumbs = [{ name: "Gallery", path: "/gallery" }, ...trail.map((c) => ({ name: c.name, path: `/gallery/${c.slug}` }))];
  const { seo: _, ...current } = category;
  const [albums, transformations] = await Promise.all([publicAlbums(), publicTransformations()]);
  const initial = await firstPhotos(category.slug);

  return (
    <main className="bg-[#fffefe] pt-16">
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <JsonLd data={collectionJsonLd(`/gallery/${category.slug}`, `${category.name} in Sholinghur`, initial?.data ?? [])} />
      <header className="mx-auto max-w-3xl px-4 pt-6 text-center">
        <nav aria-label="Breadcrumb" className="text-xs text-[#6a6270]">
          {crumbs.slice(0, -1).map((c) => (
            <span key={c.path}>
              <Link href={c.path} className="underline">{c.name}</Link> /{" "}
            </span>
          ))}
          <span>{category.name}</span>
        </nav>
        <h1 className="mt-2 text-3xl font-extrabold text-[#4f235d]">{category.name} in Sholinghur</h1>
        {category.description && <p className="mt-2 text-sm leading-7 text-[#5f5866]">{category.description}</p>}
      </header>
      <BodyImage initial={initial} key={category.id} category={current} categories={categories.map(({ seo: _, ...c }) => c)} tags={tags} albums={albums} transformations={transformations} />
      <GalleryLinks parent={category.id} title={`More in ${category.name}`} />
    </main>
  );
}
