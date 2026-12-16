import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound, permanentRedirect } from "next/navigation";
import JsonLd from "@/src/components/JsonLd";
import AlbumView from "./AlbumView";
import { movedAlbum, openAlbum } from "@/src/server/services/album.service";
import { breadcrumbJsonLd, buildMetadata, collectionJsonLd } from "@/src/server/services/seo";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const album = await openAlbum((await params).slug);
  if (!album) return {};
  return buildMetadata(
    `/gallery/album/${album.slug}`,
    // A single photograph without a description is too thin to index.
    { noindex: album.images.length < 2 && !album.description },
    {
      title: `${album.name} | Lovely Looks, Sholinghur`,
      description: album.description || `${album.name}: a complete look by Lovely Looks Beauty Salon, Sholinghur.`,
      image: album.cover,
    },
  );
}

export default async function AlbumPage({ params }: Props) {
  const { slug } = await params;
  const album = await openAlbum(slug);
  if (!album) {
    const current = await movedAlbum(slug);
    if (current) permanentRedirect(`/gallery/album/${current}`);
    notFound();
  }
  return (
    <main className="bg-[#fffefe] px-3 pb-16 pt-24">
      <JsonLd data={breadcrumbJsonLd([{ name: "Gallery", path: "/gallery" }, { name: album.name, path: `/gallery/album/${album.slug}` }])} />
      <JsonLd data={collectionJsonLd(`/gallery/album/${album.slug}`, album.name, album.images)} />
      <header className="mx-auto max-w-3xl text-center">
        <Link href="/gallery" aria-label="Back to gallery" className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[#e3c6ec] bg-white px-4 py-2 text-sm font-semibold text-[#6d227f] shadow-sm hover:bg-[#f8eefb]"><ArrowLeft size={16} aria-hidden="true" /> Back to gallery</Link>
        <h1 className="mt-2 text-3xl font-extrabold text-[#4f235d]">{album.name}</h1>
        {album.description && <p className="mt-2 text-sm leading-7 text-[#5f5866]">{album.description}</p>}
      </header>
      <AlbumView album={album} />
    </main>
  );
}
