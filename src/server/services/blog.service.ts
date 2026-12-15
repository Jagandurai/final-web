import { cache } from "react";
import { isValidObjectId } from "mongoose";
import { connectDB } from "@/src/server/db/mongodb";
import { requireEnv } from "@/src/server/env";
import { ApiError } from "@/src/server/http/errors";
import { Setting } from "@/src/server/models";
import { Image } from "@/src/server/models/Image";
import { BlogPost } from "@/src/server/models/blog";
import { BLOG_CATEGORIES, IMAGE_PURPOSES, LANGUAGES, STATUSES, blogSlug, emptyDraft, hashText, readingMinutes, seoChecklist, type BlogDraft } from "@/src/lib/blog";
import { SITE_URL } from "@/src/lib/shared";
import { destroyAsset, ownsAsset, verifyUpload } from "./cloudinary";
import { plain, sanitizeArticle } from "./sanitize";

type Body = Record<string, unknown>;
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* ---------------- Blog settings (one document, key "blog") ---------------- */

export type BlogSettings = { enabled: boolean; showInNav: boolean; gbpUrl: string; serviceAreas: string[] };
const DEFAULT_SETTINGS: BlogSettings = { enabled: false, showInNav: false, gbpUrl: "", serviceAreas: [] };

export async function readBlogSettings(): Promise<BlogSettings> {
  await connectDB();
  const doc = await Setting.findOne({ key: "blog" }).lean();
  const d = (doc?.data ?? {}) as Partial<BlogSettings>;
  return {
    enabled: d.enabled === true,
    showInNav: d.showInNav === true,
    gbpUrl: typeof d.gbpUrl === "string" ? d.gbpUrl : "",
    serviceAreas: Array.isArray(d.serviceAreas) ? d.serviceAreas.map(String).slice(0, 20) : [],
  };
}

export const getBlogSettings = cache(async (): Promise<BlogSettings> => {
  try {
    return await readBlogSettings();
  } catch (error) {
    console.warn("Blog hidden (settings unavailable):", (error as Error).message);
    return DEFAULT_SETTINGS;
  }
});

export async function saveBlogSettings(body: Body) {
  const current = await readBlogSettings();
  const gbp = "gbpUrl" in body ? String(body.gbpUrl ?? "").trim().slice(0, 500) : current.gbpUrl;
  if (gbp && !/^https:\/\//i.test(gbp)) throw new ApiError(400, "The Google Business Profile link must start with https://");
  const next: BlogSettings = {
    enabled: "enabled" in body ? body.enabled === true : current.enabled,
    showInNav: "showInNav" in body ? body.showInNav === true : current.showInNav,
    gbpUrl: gbp,
    serviceAreas: "serviceAreas" in body ? (Array.isArray(body.serviceAreas) ? body.serviceAreas : []).map((s) => plain(s, 60)).filter(Boolean).slice(0, 20) : current.serviceAreas,
  };
  await Setting.updateOne({ key: "blog" }, { $set: { data: next } }, { upsert: true });
  return next;
}

/* ---------------- Saving the working copy ---------------- */

const CLOUD_PREFIX = () => `https://res.cloudinary.com/${requireEnv("CLOUDINARY_CLOUD_NAME")}/image/upload/`;

/** A new upload is verified against Cloudinary's signature; an existing image must already be one of ours. */
function imageRef(value: unknown, existing: { url?: string; publicId?: string }[] = []) {
  if (!value || typeof value !== "object") return null;
  const v = value as Body;
  const alt = plain(v.alt, 300);
  if (v.upload) {
    const { public_id, image_url } = verifyUpload(v.upload);
    return { url: image_url, publicId: public_id, alt };
  }
  const url = String(v.url ?? "");
  if (!url) return null;
  if (!url.startsWith(CLOUD_PREFIX()) && !existing.some((e) => e?.url === url)) throw new ApiError(400, "Image address is not allowed");
  return { url, publicId: String(v.publicId ?? "").slice(0, 300), alt };
}

/** Sanitizes, then keeps only images that live on this site's own Cloudinary account or this website. */
export function cleanArticle(html: unknown) {
  const clean = sanitizeArticle(String(html ?? ""));
  const prefix = CLOUD_PREFIX();
  return clean.replace(/<img\b[^>]*>/gi, (tag) => {
    const src = /src="([^"]*)"/i.exec(tag)?.[1] ?? "";
    return src.startsWith(prefix) || /^\/(?!\/)/.test(src) ? tag : "";
  });
}

const list = (value: unknown, max = 20, len = 80) => (Array.isArray(value) ? value : []).map((s) => plain(s, len)).filter(Boolean).slice(0, max);

function cleanDraft(body: Body, current?: Body): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const has = (k: string) => k in body;
  if (has("idea")) out.idea = plain(body.idea, 500);
  if (has("instructions")) out.instructions = plain(body.instructions, 1500);
  if (has("category")) out.category = plain(body.category, 60);
  if (has("audience")) out.audience = plain(body.audience, 100);
  if (has("language")) out.language = (LANGUAGES as readonly string[]).includes(String(body.language)) ? String(body.language) : "English";
  if (has("tone")) out.tone = plain(body.tone, 60);
  if (has("length")) out.length = ["short", "medium", "long"].includes(String(body.length)) ? String(body.length) : "medium";
  if (has("title")) out.title = plain(body.title, 200);
  if (has("slug")) out.slug = blogSlug(String(body.slug ?? ""));
  if (has("excerpt")) out.excerpt = plain(body.excerpt, 500);
  if (has("contentHtml")) out.contentHtml = cleanArticle(body.contentHtml);
  if (has("faqs")) {
    out.faqs = (Array.isArray(body.faqs) ? body.faqs : []).slice(0, 12).map((f) => ({ question: plain((f as Body)?.question, 200), answer: plain((f as Body)?.answer, 1200) })).filter((f) => f.question && f.answer);
  }
  if (has("cover")) out.cover = imageRef(body.cover, [current?.cover as never]);
  if (has("seo") && body.seo && typeof body.seo === "object") {
    const s = body.seo as Body;
    const canonical = String(s.canonical ?? "").trim();
    if (canonical && !/^https:\/\/[^\s]+$/.test(canonical)) throw new ApiError(400, "The canonical address must be a full https:// link");
    const old = (current?.seo ?? {}) as Body;
    out.seo = {
      title: plain(s.title, 120), description: plain(s.description, 320), primaryKeyword: plain(s.primaryKeyword, 100),
      secondaryKeywords: list(s.secondaryKeywords), relatedPhrases: list(s.relatedPhrases, 20, 120), canonical,
      ogTitle: plain(s.ogTitle, 120), ogDescription: plain(s.ogDescription, 320),
      ogImage: imageRef(s.ogImage, [old.ogImage as never]), noindex: s.noindex === true,
    };
  }
  if (has("imagePrompts")) {
    out.imagePrompts = (Array.isArray(body.imagePrompts) ? body.imagePrompts : []).slice(0, 12).flatMap((p) => {
      const purpose = String((p as Body)?.purpose);
      return purpose in IMAGE_PURPOSES ? [{ purpose, prompt: plain((p as Body).prompt, 3000), section: plain((p as Body).section, 120) }] : [];
    });
  }
  if (has("gbp") && body.gbp && typeof body.gbp === "object") {
    const g = body.gbp as Body;
    out.gbp = { postText: plain(g.postText, 1500), cta: plain(g.cta, 60), imagePrompt: plain(g.imagePrompt, 3000), useUtm: g.useUtm !== false };
  }
  if (has("generatedHash")) out.generatedHash = plain(body.generatedHash, 30);
  if (has("publishAt")) {
    const when = body.publishAt ? new Date(String(body.publishAt)) : null;
    if (when && Number.isNaN(when.getTime())) throw new ApiError(400, "Publication date is not valid");
    out.publishAt = when;
  }
  return out;
}

async function uniqueSlug(wanted: string, selfId?: string) {
  const base = blogSlug(wanted) || "blog-post";
  for (let n = 0; n < 50; n++) {
    const slug = n ? `${base.slice(0, 70)}-${n + 1}` : base;
    const clash = await BlogPost.exists({ _id: { $ne: selfId ?? null }, $or: [{ slug }, { "live.slug": slug }, { previousSlugs: slug }] });
    if (!clash) return slug;
  }
  throw new ApiError(409, "Could not find a free address for this blog");
}

async function assertSlugFree(slug: string, selfId?: string) {
  const clash = await BlogPost.exists({ _id: { $ne: selfId ?? null }, $or: [{ slug }, { "live.slug": slug }, { previousSlugs: slug }] });
  if (clash) throw new ApiError(409, "Another blog already uses this web address. Choose a different one.");
}

export async function savePost(id: string | null, body: Body, email: string) {
  await connectDB();
  const existing = id ? await BlogPost.findById(id) : null;
  if (id && !existing) throw new ApiError(404, "Blog not found");
  const update = cleanDraft(body, existing?.toObject());
  if (!id && !update.idea && !update.title) throw new ApiError(400, "Enter a blog idea first");
  // Auto-fill a slug from the title only when none is chosen; an explicit slug must be free.
  const slugNow = ("slug" in update ? update.slug : existing?.slug) as string | undefined;
  const title = (("title" in update ? update.title : existing?.title) as string) ?? "";
  if (slugNow) {
    if (slugNow !== existing?.slug) await assertSlugFree(slugNow, id ?? undefined);
  } else if (title) {
    update.slug = await uniqueSlug(title, id ?? undefined);
  }
  if (!update.slug) delete update.slug;
  if (existing) {
    existing.set(update);
    await existing.save();
    return summarize(existing.toObject());
  }
  const created = await BlogPost.create({ ...update, createdBy: email });
  return summarize(created.toObject());
}

/* ---------------- Admin reads ---------------- */

const publicUrl = (slug: string) => `${SITE_URL}/blog/${slug}`;
const visibleNow = (p: Body) => p.live && (p.status === "published" || (p.status === "scheduled" && p.publishAt && new Date(p.publishAt as Date) <= new Date()));

function summarize(p: Record<string, any>) {
  const draft = toDraft(p);
  const checks = seoChecklist(draft, { siteUrl: SITE_URL });
  const live = visibleNow(p);
  return {
    id: String(p._id),
    title: p.title || p.idea || "Untitled blog",
    slug: p.slug,
    category: p.category,
    status: p.status,
    effectiveStatus: p.status === "scheduled" && live ? "published" : p.status,
    cover: p.cover?.url ?? "",
    updatedAt: p.updatedAt,
    publishAt: p.publishAt,
    publishedAt: p.publishedAt,
    seoDone: checks.filter((c) => c.ok).length,
    seoTotal: checks.length,
    hasChanges: Boolean(p.live) && new Date(p.updatedAt) > new Date(p.live.snapshotAt ?? 0),
    url: p.slug ? publicUrl(p.live?.slug ?? p.slug) : "",
    live: Boolean(live),
  };
}

function toDraft(p: Record<string, any>): BlogDraft {
  const base = emptyDraft();
  return {
    ...base,
    id: String(p._id),
    idea: p.idea ?? "", instructions: p.instructions ?? "", category: p.category ?? "", audience: p.audience ?? base.audience,
    language: p.language ?? "English", tone: p.tone ?? base.tone, length: p.length ?? "medium",
    title: p.title ?? "", slug: p.slug ?? "", excerpt: p.excerpt ?? "", contentHtml: p.contentHtml ?? "",
    faqs: (p.faqs ?? []).map((f: Body) => ({ question: String(f.question), answer: String(f.answer) })),
    cover: p.cover?.url ? { url: p.cover.url, publicId: p.cover.publicId, alt: p.cover.alt ?? "" } : null,
    seo: {
      ...base.seo, ...(p.seo ?? {}),
      secondaryKeywords: [...(p.seo?.secondaryKeywords ?? [])], relatedPhrases: [...(p.seo?.relatedPhrases ?? [])],
      ogImage: p.seo?.ogImage?.url ? { url: p.seo.ogImage.url, publicId: p.seo.ogImage.publicId, alt: p.seo.ogImage.alt ?? "" } : null,
    },
    imagePrompts: (p.imagePrompts ?? []).map((i: Body) => ({ purpose: i.purpose, prompt: i.prompt, section: i.section ?? "" })) as BlogDraft["imagePrompts"],
    gbp: { ...base.gbp, ...(p.gbp ?? {}) },
    status: p.status, publishAt: p.publishAt ? new Date(p.publishAt).toISOString() : null, generatedHash: p.generatedHash ?? "",
  };
}

export async function getPost(id: string) {
  await connectDB();
  const p = await BlogPost.findById(id).lean();
  if (!p) throw new ApiError(404, "Blog not found");
  return { ...toDraft(p), summary: summarize(p) };
}

export async function listPosts(query: URLSearchParams) {
  await connectDB();
  const filter: Record<string, unknown> = {};
  const q = (query.get("q") ?? "").trim().slice(0, 100);
  if (q) filter.title = { $regex: escapeRe(q), $options: "i" };
  const category = query.get("category");
  if (category) filter.category = category;
  const status = query.get("status");
  if (status && (STATUSES as readonly string[]).includes(status)) filter.status = status;
  const from = query.get("from");
  const to = query.get("to");
  if (/^\d{4}-\d{2}-\d{2}$/.test(from ?? "") || /^\d{4}-\d{2}-\d{2}$/.test(to ?? "")) {
    filter.updatedAt = {
      ...(from && /^\d{4}-\d{2}-\d{2}$/.test(from) && { $gte: new Date(`${from}T00:00:00+05:30`) }),
      ...(to && /^\d{4}-\d{2}-\d{2}$/.test(to) && { $lte: new Date(`${to}T23:59:59+05:30`) }),
    };
  }
  const posts = await BlogPost.find(filter).select("-contentHtml -live.contentHtml").sort({ updatedAt: -1 }).limit(300).lean();
  // The list does not need article bodies, but the checklist does; fetch lengths cheaply.
  const full = await BlogPost.find({ _id: { $in: posts.map((p) => p._id) } }).select("contentHtml").lean();
  const html = new Map(full.map((f) => [String(f._id), f.contentHtml]));
  return posts.map((p) => summarize({ ...p, contentHtml: html.get(String(p._id)) ?? "" }));
}

export async function duplicatePost(id: string, email: string) {
  await connectDB();
  const p = await BlogPost.findById(id).lean();
  if (!p) throw new ApiError(404, "Blog not found");
  const { _id, live, createdAt, updatedAt, publishedAt, previousSlugs, ...rest } = p as Record<string, any>;
  void _id; void live; void createdAt; void updatedAt; void publishedAt; void previousSlugs;
  const title = `${p.title || "Untitled"} (copy)`;
  const copy = await BlogPost.create({ ...rest, title, slug: await uniqueSlug(title), status: "draft", publishAt: null, live: null, publishedAt: null, previousSlugs: [], createdBy: email });
  return summarize(copy.toObject());
}

/** Removes the blog record only. Its photographs stay in Cloudinary: they may be shared or used elsewhere. */
export async function deletePost(id: string) {
  await connectDB();
  const gone = await BlogPost.findByIdAndDelete(id);
  if (!gone) throw new ApiError(404, "Blog not found");
  return { deleted: true };
}

/* ---------------- Publishing ---------------- */

function readyToPublish(p: Record<string, any>) {
  const missing: string[] = [];
  if (!p.title?.trim()) missing.push("a title");
  if (!p.slug) missing.push("a web address");
  if (!p.excerpt?.trim()) missing.push("a short excerpt");
  if (!p.seo?.description?.trim()) missing.push("a meta description");
  if ((p.contentHtml ?? "").replace(/<[^>]+>/g, "").trim().length < 200) missing.push("the article content");
  if (!p.cover?.url) missing.push("a cover image");
  if (missing.length) throw new ApiError(400, `Before publishing, add ${missing.join(", ")}.`);
}

function snapshot(p: Record<string, any>, publishedAt: Date) {
  return {
    slug: p.slug, title: p.title, excerpt: p.excerpt, category: p.category, contentHtml: p.contentHtml,
    faqs: p.faqs ?? [], cover: p.cover ?? null, language: p.language,
    seo: JSON.parse(JSON.stringify(p.seo ?? {})), publishedAt, modifiedAt: new Date(), snapshotAt: new Date(Date.now() + 1000),
  };
}

export async function setStatus(id: string, body: Body) {
  await connectDB();
  const post = await BlogPost.findById(id);
  if (!post) throw new ApiError(404, "Blog not found");
  const action = String(body.action);
  const p = post.toObject() as Record<string, any>;
  if (action === "publish" || action === "schedule") {
    if (body.confirm !== true) throw new ApiError(400, "Publishing needs your confirmation");
    readyToPublish(p);
    let when = new Date();
    if (action === "schedule") {
      if (p.status === "published") throw new ApiError(400, "This blog is already published. Use Publish to update it.");
      when = new Date(String(body.publishAt ?? p.publishAt ?? ""));
      if (Number.isNaN(when.getTime()) || when.getTime() < Date.now() + 60_000) throw new ApiError(400, "Choose a publication time in the future");
    }
    const firstPublished = p.live?.publishedAt && p.status === "published" ? new Date(p.live.publishedAt) : when;
    const moved = p.live?.slug && p.live.slug !== p.slug ? [p.live.slug] : [];
    post.set({
      live: snapshot(p, firstPublished),
      status: action === "schedule" ? "scheduled" : "published",
      publishAt: action === "schedule" ? when : null,
      publishedAt: firstPublished,
      previousSlugs: [...new Set([...(p.previousSlugs ?? []), ...moved])].filter((s) => s !== p.slug),
    });
    post.markModified("live");
  } else if (action === "unpublish") {
    if (post.status === "draft") throw new ApiError(400, "This blog is not published");
    post.status = "unpublished";
    post.publishAt = null;
  } else {
    throw new ApiError(400, "Unknown action");
  }
  await post.save();
  return summarize(post.toObject());
}

/* ---------------- Public reads: only the live snapshot, only when visible ---------------- */

const visibleFilter = () => ({
  live: { $ne: null },
  $or: [{ status: "published" }, { status: "scheduled", publishAt: { $lte: new Date() } }],
});

export type PublicPost = ReturnType<typeof toPublic>;
function toPublic(p: Record<string, any>) {
  const l = p.live;
  return {
    id: String(p._id), slug: l.slug as string, title: l.title as string, excerpt: l.excerpt as string, category: (l.category ?? "") as string,
    contentHtml: l.contentHtml as string, faqs: (l.faqs ?? []) as { question: string; answer: string }[],
    cover: (l.cover?.url ? l.cover : null) as { url: string; alt: string } | null,
    seo: (l.seo ?? {}) as Record<string, any>,
    publishedAt: new Date(l.publishedAt ?? p.publishedAt ?? p.createdAt),
    modifiedAt: new Date(l.modifiedAt ?? p.updatedAt),
    minutes: readingMinutes(l.contentHtml ?? ""),
    language: (l.language ?? "English") as string,
  };
}

export async function publicPosts({ q = "", category = "", page = 1, limit = 9 }: { q?: string; category?: string; page?: number; limit?: number }) {
  await connectDB();
  if (!(await readBlogSettings()).enabled) return { posts: [], total: 0, pages: 0, categories: [] as string[] };
  const filter: Record<string, unknown> = { ...visibleFilter() };
  if (q) filter["live.title"] = { $regex: escapeRe(q.slice(0, 80)), $options: "i" };
  if (category) filter["live.category"] = category;
  const [rows, total, cats] = await Promise.all([
    BlogPost.find(filter).select("live status publishAt publishedAt createdAt updatedAt").sort({ publishedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    BlogPost.countDocuments(filter),
    BlogPost.distinct("live.category", visibleFilter()),
  ]);
  return { posts: rows.map(toPublic), total, pages: Math.ceil(total / limit), categories: cats.filter(Boolean) as string[] };
}

export async function publicPost(slug: string) {
  await connectDB();
  if (!(await readBlogSettings()).enabled) return null;
  const p = await BlogPost.findOne({ ...visibleFilter(), "live.slug": slug }).lean();
  return p ? toPublic(p) : null;
}

export async function movedPost(slug: string) {
  await connectDB();
  if (!(await readBlogSettings()).enabled) return null;
  const p = await BlogPost.findOne({ ...visibleFilter(), previousSlugs: slug }).select("live").lean();
  return p?.live?.slug as string | null;
}

export async function relatedPosts(post: PublicPost, limit = 3) {
  await connectDB();
  const same = await BlogPost.find({ ...visibleFilter(), "live.slug": { $ne: post.slug }, "live.category": post.category }).select("live publishedAt createdAt updatedAt").sort({ publishedAt: -1 }).limit(limit).lean();
  const need = limit - same.length;
  const more = need > 0 ? await BlogPost.find({ ...visibleFilter(), "live.slug": { $nin: [post.slug, ...same.map((s) => s.live.slug)] } }).select("live publishedAt createdAt updatedAt").sort({ publishedAt: -1 }).limit(need).lean() : [];
  return [...same, ...more].map(toPublic);
}

/** Published, indexable articles for the sitemap. Empty when the blog is switched off. */
export async function sitemapPosts() {
  await connectDB();
  if (!(await readBlogSettings()).enabled) return [];
  const rows = await BlogPost.find({ ...visibleFilter(), "live.seo.noindex": { $ne: true } }).select("live").lean();
  return rows.map((r) => ({ slug: r.live.slug as string, modifiedAt: new Date(r.live.modifiedAt ?? Date.now()), cover: r.live.cover?.url as string | undefined }));
}

/* ---------------- Cleanup of unreferenced uploads ---------------- */

/** Deletes only assets this application just created and that nothing refers to. Never touches shared or production assets. */
export async function discardAssets(ids: unknown) {
  await connectDB();
  const wanted = (Array.isArray(ids) ? ids : []).map(String).filter((id) => ownsAsset(id)).slice(0, 30);
  const removed: string[] = [];
  const settings = JSON.stringify((await Setting.find().lean()).map((s) => s.data));
  for (const id of wanted) {
    const re = escapeRe(id);
    const used =
      settings.includes(id) ||
      (await Image.exists({ public_id: id })) ||
      (await BlogPost.exists({ $or: [{ "cover.publicId": id }, { "seo.ogImage.publicId": id }, { "live.cover.publicId": id }, { contentHtml: { $regex: re } }, { "live.contentHtml": { $regex: re } }] }));
    if (used) continue;
    await destroyAsset(id);
    removed.push(id);
  }
  return { removed };
}

export { BLOG_CATEGORIES, hashText };
