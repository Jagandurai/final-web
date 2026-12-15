import type { Metadata } from "next";
import Link from "next/link";
import { isValidObjectId } from "mongoose";
import { notFound } from "next/navigation";
import BeforeAfter from "@/src/components/Gallery/BeforeAfter";
import { publicTransformations } from "@/src/server/services/album.service";
import { buildMetadata } from "@/src/server/services/seo";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

/** Only a published comparison with the client's consent can be opened here. */
async function find(id: string) {
  if (!isValidObjectId(id)) return null;
  return (await publicTransformations({ _id: id }))[0] ?? null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = await find((await params).id);
  if (!item) return {};
  const title = item.title || "Before & After";
  return buildMetadata(
    `/gallery/transformation/${item.id}`,
    // A shared comparison is for friends, not for search results.
    { noindex: true },
    { title: `${title} | Lovely Looks`, description: `See the before and after: ${title} by Lovely Looks.`, image: item.after, imageAlt: `${title}: after` },
  );
}

export default async function TransformationPage({ params }: Props) {
  const item = await find((await params).id);
  if (!item) notFound();
  return (
    <main className="bg-[#fffefe] px-3 pb-16 pt-24">
      <div className="mx-auto max-w-sm">
        <Link href="/gallery" className="text-xs text-[#6a6270] underline">Gallery</Link>
        <h1 className="mb-4 mt-2 text-2xl font-extrabold text-[#4f235d]">{item.title || "Before & after"}</h1>
        <BeforeAfter item={item} />
      </div>
    </main>
  );
}
