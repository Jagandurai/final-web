"use client";

import { Copy } from "lucide-react";
import { toast } from "react-toastify";
import { button } from "../ui";
import { SITE_URL } from "@/src/lib/shared";

export const blogUrl = (slug: string) => `${SITE_URL}/blog/${slug || "your-blog-address"}`;
export const utmUrl = (slug: string) => `${blogUrl(slug)}?utm_source=google_business_profile&utm_medium=organic&utm_campaign=blog_${slug || "post"}`;

export async function copy(text: string, done = "Copied") {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error("Copying is not allowed in this browser. Select the text and copy it by hand.");
  }
}

export const CopyButton = ({ text, label = "Copy", done }: { text: string; label?: string; done?: string }) => (
  <button type="button" className={button} disabled={!text} onClick={() => copy(text, done)}>
    <Copy size={14} aria-hidden="true" /> {label}
  </button>
);

export const STATUS_STYLE: Record<string, string> = {
  draft: "bg-gray-100 text-gray-700",
  published: "bg-emerald-100 text-emerald-800",
  scheduled: "bg-sky-100 text-sky-800",
  unpublished: "bg-amber-100 text-amber-800",
};

export const dateText = (value?: string | Date | null) =>
  value ? new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "—";

/** datetime-local value (India time) from an ISO string, and back. */
export const toLocalInput = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(0, 16) : "");
export const fromLocalInput = (v: string) => (v ? new Date(`${v}:00+05:30`).toISOString() : null);
