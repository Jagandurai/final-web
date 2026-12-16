import type { SiteSettings } from "@/src/content/defaults";

/** Google links shown to visitors, built from the business settings. */
export function googleLinks(business: SiteSettings["business"]) {
  const destination = encodeURIComponent(`${business.googleName || business.name}, ${business.address}`);
  return [
    { label: "Get Directions", href: `https://www.google.com/maps/dir/?api=1&destination=${destination}` },
    { label: "View on Google Maps", href: business.mapsUrl },
    { label: "Google Reviews", href: business.reviewsUrl || business.googleBusinessUrl },
    { label: "Google Business Profile", href: business.googleBusinessUrl },
  ].filter((link) => link.href);
}
