// Small helpers shared by server and browser code.
import { imgUrl } from "./images";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.lovelylooks.in").replace(/\/$/, "");

export const slugify = (value: string) =>
  value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

/** Short reference customers can quote; derived from the id, so nothing extra is stored. */
export const refCode = (id: string) => `LL-${id.slice(-6).toUpperCase()}`;

/** Cloudinary delivery transformation; other URLs are returned unchanged. */
export const cld = (url: string, transform: string) =>
  url.includes("res.cloudinary.com") && /\/upload\/v\d+\//.test(url)
    ? url.replace("/upload/", `/upload/${transform}/`)
    : url;

/** Width snaps to a fixed ladder (see lib/images.ts) so the CDN reuses variants. */
export const thumb = (url: string, width = 600) => imgUrl(url, width);

/** 1200 x 630 social preview: padded, not cropped, so faces and hair stay whole. The original asset is untouched. */
export const OG_SIZE = { width: 1200, height: 630 } as const;
export const ogImage = (url: string) => {
  const out = cld(url, `c_pad,b_auto,w_${OG_SIZE.width},h_${OG_SIZE.height},q_auto,f_jpg`);
  return /^https:\/\//.test(out) ? out : out.startsWith("/") ? SITE_URL + out : out;
};

/** Message text for sharing. {name} {title} {category} {count} {description} {business} and {url}/{collectionUrl} are filled in; the link is appended if the text has no place for it. */
export function buildMessage(
  template: string,
  v: { url: string; name?: string; title?: string; category?: string; count?: number; description?: string; business?: string },
) {
  const filled = template
    .replaceAll("{name}", v.name ?? v.title ?? "")
    .replaceAll("{title}", v.title ?? v.name ?? "")
    .replaceAll("{category}", v.category ?? v.name ?? "")
    .replaceAll("{count}", String(v.count ?? ""))
    .replaceAll("{description}", v.description ?? "")
    .replaceAll("{business}", v.business ?? "Lovely Looks")
    .replaceAll("{collectionUrl}", v.url)
    .replaceAll("{url}", v.url)
    // A variable left empty must not leave double spaces or stacked blank lines behind.
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return /\{(collectionUrl|url)\}/.test(template) ? filled : `${filled}\n${v.url}`;
}

/** Adds a harmless version parameter so WhatsApp fetches a fresh preview. The token is unchanged. */
export const withPreviewVersion = (url: string) => `${url}${url.includes("?") ? "&" : "?"}v=${Date.now().toString(36)}`;

export const fillTemplate = (template: string, link: string, name = "") =>
  `${template.replaceAll("{name}", name)}\n${link}`;

/** WhatsApp and phones only turn a link into a tappable one when it has a real, public host; localhost never works. */
export const isPublicUrl = (url: string) => {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && hostname.includes(".") && !/^(localhost|127\.|192\.168\.|10\.)/.test(hostname);
  } catch {
    return false;
  }
};

export const whatsappLink = (text: string, number = "") =>
  `https://wa.me/${number.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

/** Lightweight event counter; failures are irrelevant to the visitor. */
export function track(type: string, ref = "") {
  try {
    void fetch("/api/events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type, ref }),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

export type GalleryImage = {
  id: string;
  image_url: string;
  title?: string;
  description?: string;
  alt?: string;
  isPinned?: boolean;
  isFeatured?: boolean;
};

export type PublicCategory = {
  id: string;
  name: string;
  slug: string;
  parent: string | null;
  description: string;
  cover: string;
  count: number;
  dimension: string;
};

export type PublicTag = { name: string; slug: string; dimension: string; categories?: string[] };

/** Today in India, where the business operates, as yyyy-mm-dd. */
export const businessToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export const niceDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
