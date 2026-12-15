// Shared by server and browser: blog constants and small pure helpers.
export const BLOG_CATEGORIES = ["Bridal Makeup", "Bridal Hairstyles", "Skin Care", "Hair Care", "Party & Occasion", "Makeup Tips", "Salon Services", "Beauty Guides"];
export const AUDIENCES = ["Brides-to-be", "Wedding guests", "Women preparing for an occasion", "First-time salon visitors", "General customers"];
export const LANGUAGES = ["English", "Tamil"] as const;
export const TONES = ["Warm and friendly", "Professional", "Elegant", "Simple and conversational"];
export const LENGTHS = [
  ["short", "Short (about 600 words)"],
  ["medium", "Medium (about 1000 words)"],
  ["long", "Long (about 1500 words)"],
] as const;

export const IMAGE_PURPOSES = {
  cover: { label: "Blog cover", width: 1600, height: 900, ratio: "16:9" },
  article: { label: "Article image", width: 1200, height: 800, ratio: "3:2" },
  social: { label: "Social preview", width: 1200, height: 630, ratio: "1200:630" },
  gbp: { label: "Google Business Profile", width: 1200, height: 900, ratio: "4:3" },
} as const;
export type ImagePurpose = keyof typeof IMAGE_PURPOSES;

export const STATUSES = ["draft", "published", "scheduled", "unpublished"] as const;
export type BlogStatus = (typeof STATUSES)[number];

export type BlogImage = { url: string; publicId?: string; alt: string };
export type BlogSeo = {
  title: string; description: string; primaryKeyword: string; secondaryKeywords: string[]; relatedPhrases: string[];
  canonical: string; ogTitle: string; ogDescription: string; ogImage: BlogImage | null; noindex: boolean;
};
export type ImagePrompt = { purpose: ImagePurpose; prompt: string; section?: string };
export type BlogDraft = {
  id?: string;
  idea: string; instructions: string; category: string; audience: string; language: string; tone: string; length: string;
  title: string; slug: string; excerpt: string; contentHtml: string; faqs: { question: string; answer: string }[];
  cover: BlogImage | null;
  seo: BlogSeo;
  imagePrompts: ImagePrompt[];
  gbp: { postText: string; cta: string; imagePrompt: string; useUtm: boolean };
  status: BlogStatus;
  publishAt: string | null;
  /** The text the AI last wrote, so manual edits can be detected before anything is replaced. */
  generatedHash: string;
};

export const emptySeo = (): BlogSeo => ({ title: "", description: "", primaryKeyword: "", secondaryKeywords: [], relatedPhrases: [], canonical: "", ogTitle: "", ogDescription: "", ogImage: null, noindex: false });
export const emptyDraft = (): BlogDraft => ({
  idea: "", instructions: "", category: BLOG_CATEGORIES[0], audience: AUDIENCES[0], language: "English", tone: TONES[0], length: "medium",
  title: "", slug: "", excerpt: "", contentHtml: "", faqs: [], cover: null, seo: emptySeo(), imagePrompts: [],
  gbp: { postText: "", cta: "", imagePrompt: "", useUtm: true }, status: "draft", publishAt: null, generatedHash: "",
});

export const blogSlug = (value: string) =>
  value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");

export const htmlToText = (html: string) =>
  html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<\/(p|h[1-6]|li|tr|div|figcaption|br)>/gi, " ").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();

export const wordCount = (html: string) => (htmlToText(html).match(/\S+/g) ?? []).length;
export const readingMinutes = (html: string) => Math.max(1, Math.round(wordCount(html) / 200));

export const hashText = (text: string) => {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return String(h);
};

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Adds ids to H2/H3 headings and returns a table of contents. Expects sanitized, attribute-free headings. */
export function withHeadingIds(html: string) {
  const toc: { id: string; text: string; level: number }[] = [];
  const used = new Set<string>();
  const out = html.replace(/<h([23])>([\s\S]*?)<\/h\1>/gi, (_, level: string, inner: string) => {
    const text = htmlToText(inner);
    let id = blogSlug(text) || `section-${toc.length + 1}`;
    while (used.has(id)) id += "-2";
    used.add(id);
    toc.push({ id, text, level: Number(level) });
    return `<h${level} id="${id}">${inner}</h${level}>`;
  });
  return { html: out, toc };
}

/** Practical checks only: a guide for the editor, never a ranking score. */
export function seoChecklist(d: BlogDraft, opts: { siteUrl: string }) {
  const text = htmlToText(d.contentHtml);
  const h2 = (d.contentHtml.match(/<h2[\s>]/gi) ?? []).length;
  const h1 = (d.contentHtml.match(/<h1[\s>]/gi) ?? []).length;
  const links = (d.contentHtml.match(/<a\s[^>]*href="(\/|https?:\/\/)/gi) ?? []).length;
  const internal = new RegExp(`<a\\s[^>]*href="(/(?!/)|${opts.siteUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "i").test(d.contentHtml);
  const imgs = d.contentHtml.match(/<img\b[^>]*>/gi) ?? [];
  const missingAlt = imgs.filter((i) => !/alt="[^"]+"/i.test(i)).length + (d.cover && !d.cover.alt.trim() ? 1 : 0);
  const title = d.seo.title || d.title;
  const desc = d.seo.description;
  const canonicalOk = !d.seo.canonical || /^https:\/\/[^\s]+$/.test(d.seo.canonical);
  return [
    { label: "Meaningful blog title", ok: d.title.trim().length >= 15 },
    { label: "Unique meta description written", ok: desc.trim().length >= 70 },
    { label: "Descriptive URL", ok: d.slug.length >= 8 && d.slug.split("-").length >= 2 },
    { label: "Primary keyword chosen and used in the title or headings", ok: Boolean(d.seo.primaryKeyword.trim()) && new RegExp(d.seo.primaryKeyword.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(`${title} ${d.contentHtml}`) },
    { label: "Clear heading structure (H2 sections, no extra H1)", ok: h2 >= 2 && h1 === 0 },
    { label: "Links to your services or other pages", ok: internal && links > 0 },
    { label: "Every image has descriptive ALT text", ok: missingAlt === 0 && (imgs.length > 0 || Boolean(d.cover)) },
    { label: "Canonical address is valid (or left automatic)", ok: canonicalOk },
    { label: "Indexing allows search engines", ok: !d.seo.noindex },
    { label: "Useful, original article content", ok: text.split(" ").length >= 400 },
  ];
}

import { thumb } from "./shared";

/** Responsive, lazy-loaded article images. Expects sanitized HTML. */
export function enhanceArticleHtml(html: string) {
  return html.replace(/<img\b([^>]*?)src="([^"]+)"([^>]*)>/gi, (_m, a: string, src: string, b: string) =>
    `<img${a}src="${thumb(src, 1200)}" srcset="${thumb(src, 600)} 600w, ${thumb(src, 1200)} 1200w" sizes="(max-width: 768px) 100vw, 768px" loading="lazy" decoding="async"${b}>`,
  );
}
