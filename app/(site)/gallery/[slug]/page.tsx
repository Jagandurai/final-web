import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import BodyImage from "@/src/components/Gallery/BodyImage";
import JsonLd from "@/src/components/JsonLd";
import { SITE_URL } from "@/src/lib/shared";
import { movedSlug } from "@/src/server/services/category.service";
import { galleryFilters } from "@/src/server/services/gallery-page";
import { buildMetadata } from "@/src/server/services/seo";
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
      title: `${category.name} | Lovely Looks`,
      description: category.description || `${category.name} photographs by Lovely Looks.`,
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

  return (
    <main className="bg-[#fffefe] pt-16">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: `${SITE_URL}${c.path}` })),
        }}
      />
      <header className="mx-auto max-w-3xl px-4 pt-6 text-center">
        <nav aria-label="Breadcrumb" className="text-xs text-[#6a6270]">
          {crumbs.slice(0, -1).map((c) => (
            <span key={c.path}>
              <Link href={c.path} className="underline">{c.name}</Link> /{" "}
            </span>
          ))}
          <span>{category.name}</span>
        </nav>
        <h1 className="mt-2 text-3xl font-extrabold text-[#4f235d]">{category.name}</h1>
        {category.description && <p className="mt-2 text-sm leading-7 text-[#5f5866]">{category.description}</p>}
      </header>
      <BodyImage key={category.id} category={current} categories={categories.map(({ seo: _, ...c }) => c)} tags={tags} albums={albums} transformations={transformations} />
    </main>
  );
}
