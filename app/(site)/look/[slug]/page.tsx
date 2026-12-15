import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { preload } from "react-dom";
import { SITE_URL, refCode } from "@/src/lib/shared";
import { imgSrcSet, imgUrl, variant } from "@/src/lib/images";
import { getPublicLook } from "@/src/server/services/gallery.service";
import LookActions from "./LookActions";

type Props = { params: Promise<{ slug: string }> };

const SIZES = "(max-width: 768px) 100vw, 640px";
const WIDTHS = [480, 768, 1080, 1600] as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const look = await getPublicLook(slug).catch(() => null);
  const pageUrl = `${SITE_URL}/look/${slug}`;
  const title = look?.title ? `${look.title} | Lovely Looks` : "Lovely Looks | Makeup & Hairstyle";
  const description = look?.description || "Check out this look from Lovely Looks.";
  // Photographs predating the database record keep working through the original Cloudinary path.
  const cloud = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || "ddkcbd93v";
  const image = variant.social(look?.image_url ?? `https://res.cloudinary.com/${cloud}/image/upload/v1/gallery/${slug}`);
  return {
    title,
    description,
    alternates: { canonical: pageUrl },
    robots: { index: false, follow: true },
    openGraph: { title, description, url: pageUrl, siteName: "Lovely Looks", type: "website", images: [{ url: image, secureUrl: image, width: 1200, height: 630, alt: look?.alt || look?.title || "Lovely Looks makeup and hairstyle" }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function LookPage({ params }: Props) {
  const { slug } = await params;
  const look = await getPublicLook(slug).catch(() => null);
  // Unknown or unpublished: the gallery explains it, exactly as before.
  if (!look) redirect(`/gallery?look=${encodeURIComponent(slug)}`);

  const src = imgUrl(look.image_url, 1080);
  const srcSet = imgSrcSet(look.image_url, WIDTHS);
  // Discoverable in the first HTML chunk, ahead of the rest of the page.
  preload(src, { as: "image", imageSrcSet: srcSet, imageSizes: SIZES, fetchPriority: "high" });
  const alt = look.alt || look.title || `Look ${refCode(look.id)}`;

  return (
    <main className="min-h-screen bg-[#fffefe] px-4 pb-16 pt-24">
      <div className="mx-auto max-w-xl text-center">
        {look.title && <h1 className="mb-3 text-2xl font-extrabold text-[#4f235d]">{look.title}</h1>}
        <div className="mx-auto overflow-hidden rounded-3xl shadow-lg" style={{ minHeight: "min(60vh, 420px)", background: `#efe6f3 url(${variant.blur(look.image_url)}) center/cover` }}>
          <img src={src} srcSet={srcSet} sizes={SIZES} alt={alt} fetchPriority="high" decoding="async" className="block h-auto w-full" />
        </div>
        {look.description && <p className="mt-4 text-sm leading-7 text-[#5f5866]">{look.description}</p>}
        <p className="mt-2 text-xs text-[#6a6270]">{refCode(look.id)}</p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <LookActions slug={slug} id={look.id} title={look.title} imageUrl={look.image_url} />
        </div>
        <Link href="/gallery" className="mt-6 inline-block rounded-full bg-[#7b1fa2] px-6 py-3 text-sm font-semibold text-white">View More Looks</Link>
      </div>
    </main>
  );
}
