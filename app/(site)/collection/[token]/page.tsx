import type { Metadata } from "next";
import Link from "next/link";
import CollectionView from "./CollectionView";
import { buildMetadata } from "@/src/server/services/seo";
import { openCollection } from "@/src/server/services/collection.service";

export const dynamic = "force-dynamic";

/**
 * Built from the collection record. Never includes the private customer reference.
 * Personalised links stay out of search engines.
 */
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const c = await openCollection(token);
  const fallback = { title: "Selected looks | Lovely Looks", description: "A selection of bridal makeup and hairstyle looks from Lovely Looks." };
  const meta = buildMetadata(`/collection/${token}`, { noindex: true, title: c?.shareTitle || undefined, description: c?.shareDescription || c?.description || (c?.name ? `${c.name}: ${c.images.length} makeup and hairstyle looks selected at Lovely Looks.` : undefined) }, {
    title: c?.name ? `${c.name} | Lovely Looks` : fallback.title,
    description: fallback.description,
    image: c?.cover || undefined,
    imageAlt: c?.coverAlt || c?.name || "Lovely Looks",
  });
  return { ...meta, robots: { index: false, follow: false } };
}

export default async function CollectionPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const collection = await openCollection(token);
  if (!collection?.images.length) {
    return (
      <div className="px-6 py-40 text-center text-[#4f235d]">
        <p className="font-semibold">This collection is no longer available.</p>
        <Link href="/gallery" className="mt-3 inline-block underline">Browse the gallery</Link>
      </div>
    );
  }
  return <CollectionView token={token} name={collection.name} description={collection.description} images={collection.images} />;
}
