import type { SiteSettings } from "@/src/content/defaults";
import { buildMessage, track } from "./shared";

/**
 * One place for everything about sharing content with a friend: which public address is shared,
 * what the message says, and what is counted. Enquiries to the business are a separate thing
 * (see Enquiry/EnquirySheet): they go to the salon's own WhatsApp number, these go to whoever the visitor picks.
 */

export type ShareKind = "photo" | "category" | "collection" | "lookbook" | "album" | "recommendation" | "blog";
export type ShareAction = "share" | "copy" | "whatsapp";

export type ShareTarget = {
  kind: ShareKind;
  /** The headline: photograph title, category name, article title… Empty when there is none. */
  title: string;
  name?: string;
  category?: string;
  count?: number;
  description?: string;
  /** Photographs that may also be sent as files where the device supports it. */
  images?: string[];
  /** A public address that already exists. */
  url?: string;
  /** Otherwise: creates it when the visitor asks (a collection for a selection). */
  resolveUrl?: () => Promise<{ url: string; token?: string }>;
  /** Recorded with the analytics event: an id or token, never a name. */
  ref?: string;
};

type Messages = SiteSettings["messages"];

const TEMPLATE: Record<ShareKind, keyof Messages> = {
  photo: "sharePhoto",
  category: "shareCategory",
  collection: "shareCollection",
  lookbook: "shareLookbook",
  album: "shareAlbum",
  recommendation: "shareRecommendation",
  blog: "shareBlog",
};

/**
 * The website address customers are sent to. A configured address wins; otherwise the address the
 * page is open on, so a development copy never hands out links to the live site's records.
 */
export function publicOrigin() {
  const configured = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
  if (configured) return configured;
  return typeof window === "undefined" ? "" : window.location.origin;
}

export const publicUrl = (path: string) => `${publicOrigin()}${path.startsWith("/") ? path : `/${path}`}`;

/** The message for a target, from the admin's template for that kind of content. */
export function shareMessage(target: ShareTarget, url: string, messages: Messages, business: string) {
  return buildMessage(messages[TEMPLATE[target.kind]], {
    url,
    title: target.title,
    name: target.name ?? target.title,
    category: target.category,
    count: target.count,
    description: target.description,
    business,
  });
}

/** Counts a share without claiming it was delivered; only ids and tokens are sent as the reference. */
export function trackShare(action: ShareAction, kind: ShareKind, ref = "") {
  const valid = /^[a-f0-9]{24}$/i.test(ref) || /^[\w-]{10,40}$/.test(ref);
  track(`share_${action}_${kind}`, valid ? ref : "");
}

/** The device's own share sheet suits phones and tablets; on a computer our compact menu is clearer. */
export function canNativeShare() {
  if (typeof navigator === "undefined" || !("share" in navigator)) return false;
  return typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
}

/** Copies text; falls back to a hidden field, then to a prompt, so it works without the Clipboard API. */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {}
  try {
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(field);
    field.select();
    const ok = document.execCommand("copy");
    field.remove();
    if (ok) return true;
  } catch {}
  window.prompt("Copy this link", text);
  return false;
}
