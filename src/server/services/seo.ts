import type { Metadata } from "next";
import { PAGE_SEO } from "@/src/content/pageSeo";
import { OG_SIZE, SITE_URL, ogImage } from "@/src/lib/shared";
import { imgUrl } from "@/src/lib/images";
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
    openGraph: { ...social, url: `${SITE_URL}${path}`, siteName: "Lovely Looks", type: "website", locale: "en_IN", images },
    twitter: { card: images ? "summary_large_image" : "summary", ...social, images: images?.map((i) => i.url) },
  };
}

export async function pageMetadata(key: keyof typeof PAGE_SEO) {
  const settings = await getSettings();
  const page = PAGE_SEO[key];
  return buildMetadata(page.path, settings.seo[key], {
    title: page.title,
    description: page.description || settings.seo.defaults.description,
    image: settings.seo.defaults.ogImage || settings.content.heroImage,
  });
}

export const BUSINESS_ID = `${SITE_URL}/#business`;
/** Services the website already lists outside the editable makeup services. */
const SALON_SERVICES = ["Haircuts & Styling", "Hair Spa", "Bridal Hairstyle"];

/** "10:00 AM" -> "10:00". */
const clock = (hour: string, minute: string | undefined, half: string) =>
  `${String((Number(hour) % 12) + (half.toUpperCase() === "PM" ? 12 : 0)).padStart(2, "0")}:${minute ?? "00"}`;

/** Only a plain "10:00 AM to 8:00 PM" is understood; anything else is left out rather than guessed. */
function openingHours(hours: string, workingDays: Record<string, boolean>) {
  const m = /^\s*(\d{1,2})(?::(\d\d))?\s*([AP]M)\s*(?:to|-|–)\s*(\d{1,2})(?::(\d\d))?\s*([AP]M)\s*$/i.exec(hours);
  if (!m) return undefined;
  const days = Object.entries(workingDays).filter(([, open]) => open).map(([day]) => day[0].toUpperCase() + day.slice(1));
  return { "@type": "OpeningHoursSpecification", dayOfWeek: days, opens: clock(m[1], m[2], m[3]), closes: clock(m[4], m[5], m[6]) };
}

export async function businessJsonLd() {
  const { business, content, availability } = await getSettings();
  const profiles = [business.facebook, business.instagram, business.twitter, business.pinterest].filter((url) => {
    // A bare network home page is not this business's profile.
    try {
      return new URL(url).pathname.length > 1;
    } catch {
      return false;
    }
  });
  const links = [business.googleBusinessUrl, ...profiles].filter(Boolean);
  const hours = openingHours(business.hours, availability.workingDays);
  const postalCode = /\b\d{6}\b/.exec(business.address)?.[0];
  const [latitude, longitude] = [Number(business.latitude), Number(business.longitude)];
  return {
    "@context": "https://schema.org",
    "@type": ["BeautySalon", "LocalBusiness"],
    "@id": BUSINESS_ID,
    name: business.googleName || business.name,
    alternateName: [business.name, "சோளிங்கர் பியூட்டி பார்லர்"],
    description: PAGE_SEO.home.description,
    url: SITE_URL,
    telephone: business.phone,
    email: business.email,
    address: {
      "@type": "PostalAddress",
      streetAddress: business.address,
      ...(/shol/i.test(business.address) && { addressLocality: "Sholinghur" }),
      ...(/tamil ?nadu/i.test(business.address) && { addressRegion: "Tamil Nadu" }),
      ...(postalCode && { postalCode }),
      addressCountry: "IN",
    },
    logo: `${SITE_URL}/footer-logo.png`,
    image: ogImage(content.heroImage),
    ...(hours && { openingHoursSpecification: hours }),
    ...(business.latitude && business.longitude && Number.isFinite(latitude) && Number.isFinite(longitude) && { geo: { "@type": "GeoCoordinates", latitude, longitude } }),
    ...(business.mapsUrl && { hasMap: business.mapsUrl }),
    ...(links.length && { sameAs: links }),
    areaServed: { "@type": "City", name: "Sholinghur", alternateName: "Sholingur" },
    makesOffer: [...content.services.map((service) => service.title), ...SALON_SERVICES].map((name) => ({
      "@type": "Offer",
      itemOffered: { "@type": "Service", name },
    })),
  };
}

export const websiteJsonLd = () => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  url: SITE_URL,
  name: "Lovely Looks",
  publisher: { "@id": BUSINESS_ID },
});

export const breadcrumbJsonLd = (crumbs: { name: string; path: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [{ name: "Home", path: "" }, ...crumbs].map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: `${SITE_URL}${c.path}` })),
});

type Photo = { image_url: string; title?: string; alt?: string; description?: string };

export const imageJsonLd = (photo: Photo, fallback: string) => ({
  "@type": "ImageObject",
  contentUrl: imgUrl(photo.image_url, 1280),
  thumbnailUrl: imgUrl(photo.image_url, 480),
  name: photo.title || photo.alt || fallback,
  ...((photo.description || photo.alt) && { description: photo.description || photo.alt }),
});

export const collectionJsonLd = (path: string, name: string, photos: Photo[]) => ({
  "@context": "https://schema.org",
  "@type": "CollectionPage",
  url: `${SITE_URL}${path}`,
  name,
  isPartOf: { "@id": `${SITE_URL}/#website` },
  mainEntity: {
    "@type": "ItemList",
    itemListElement: photos.map((photo, i) => ({ "@type": "ListItem", position: i + 1, item: imageJsonLd(photo, name) })),
  },
});
