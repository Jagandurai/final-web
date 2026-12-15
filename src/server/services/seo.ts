import type { Metadata } from "next";
import { PAGE_SEO } from "@/src/content/pageSeo";
import { OG_SIZE, SITE_URL, ogImage } from "@/src/lib/shared";
import type { SiteSettings } from "@/src/content/defaults";
import { getSettings } from "./settings.service";

export type SeoFields = Partial<SiteSettings["seo"]["home"]>;

export function buildMetadata(path: string, seo: SeoFields, fallback: { title: string; description: string; image?: string; imageAlt?: string }): Metadata {
  const title = seo.title || fallback.title;
  const description = seo.description || fallback.description;
  const image = seo.ogImage || fallback.image;
  const images = image ? [{ url: ogImage(image), secureUrl: ogImage(image), ...OG_SIZE, alt: fallback.imageAlt || title }] : undefined;
  const social = { title: seo.ogTitle || title, description: seo.ogDescription || description };
  return {
    title,
    description,
    alternates: { canonical: `${SITE_URL}${path}` },
    ...(seo.noindex && { robots: { index: false, follow: true } }),
    openGraph: { ...social, url: `${SITE_URL}${path}`, siteName: "Lovely Looks", type: "website", images },
    twitter: { card: images ? "summary_large_image" : "summary", ...social, images: images?.map((i) => i.url) },
  };
}

export async function pageMetadata(key: keyof typeof PAGE_SEO) {
  const settings = await getSettings();
  const page = PAGE_SEO[key];
  return buildMetadata(page.path, settings.seo[key], {
    title: page.title,
    description: settings.seo.defaults.description || page.description,
    image: settings.seo.defaults.ogImage || settings.content.heroImage,
  });
}

export async function businessJsonLd() {
  const { business } = await getSettings();
  const links = [business.facebook, business.instagram, business.twitter, business.pinterest].filter((url) => {
    // A bare network home page is not this business's profile.
    try {
      return new URL(url).pathname.length > 1;
    } catch {
      return false;
    }
  });
  return {
    "@context": "https://schema.org",
    "@type": "BeautySalon",
    name: business.name,
    url: SITE_URL,
    telephone: business.phone,
    email: business.email,
    address: { "@type": "PostalAddress", streetAddress: business.address, addressCountry: "IN" },
    image: `${SITE_URL}/footer-logo.png`,
    ...(links.length && { sameAs: links }),
  };
}
