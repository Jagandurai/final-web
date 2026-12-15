"use client";

import { useEffect, useState, type ReactNode } from "react";
import { isPending, previewOf } from "../pendingImages";
import { api, Field, input } from "../ui";
import { enhanceArticleHtml, hashText, readingMinutes, type BlogDraft, type BlogImage } from "@/src/lib/blog";
import { SITE_URL, ogImage as ogCrop, thumb } from "@/src/lib/shared";

export type Ctx = { links: { name: string; path: string }[]; gbpUrl: string; serviceAreas: string[]; business: { name: string; address: string; phone: string }; siteUrl: string };
export type Settings = { enabled: boolean; showInNav: boolean };
export type Server = BlogDraft & { summary: { hasChanges: boolean; live: boolean; url: string } };
export type SetDraft = (change: Partial<BlogDraft>) => void;

export const textList = (v: string) => v.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
export const contentKey = (d: BlogDraft) => hashText(`${d.title}|${d.excerpt}|${d.contentHtml}`);

/** A picture to show: a local preview for a not-yet-saved photograph, otherwise the saved one resized. */
export const imgSrc = (i: BlogImage | null | undefined, w = 800) => (i?.url ? (isPending(i.url) ? previewOf(i.url) : thumb(i.url, w)) : "");

export function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: readonly (string | readonly [string, string])[] }) {
  return (
    <Field label={label}>
      <select className={input} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (typeof o === "string" ? <option key={o}>{o}</option> : <option key={o[0]} value={o[0]}>{o[1]}</option>))}
      </select>
    </Field>
  );
}

export function Counter({ text, ideal }: { text: string; ideal: number }) {
  return (
    <span className={`mt-1 block text-xs font-medium ${text.length > ideal ? "text-amber-700" : "text-emerald-700"}`}>
      {text.length} characters{text.length > ideal ? ` · over about ${ideal}: Google may shorten it` : ""}
    </span>
  );
}

export function SocialPreview({ draft }: { draft: BlogDraft }) {
  const image = draft.seo.ogImage ?? draft.cover;
  const src = image?.url ? (isPending(image.url) ? previewOf(image.url) : ogCrop(image.url)) : "";
  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white" aria-label="Social sharing preview">
      {src ? <img src={src} alt="" className="aspect-[1200/630] w-full object-cover" /> : <div className="flex aspect-[1200/630] items-center justify-center bg-gray-100 text-xs text-gray-400">No sharing picture</div>}
      <div className="p-3">
        <p className="text-xs uppercase text-gray-500">{new URL(SITE_URL).host}</p>
        <p className="line-clamp-2 text-sm font-bold">{draft.seo.ogTitle || draft.seo.title || draft.title}</p>
        <p className="line-clamp-2 text-xs text-gray-600">{draft.seo.ogDescription || draft.seo.description || draft.excerpt}</p>
      </div>
    </div>
  );
}

/** The article as visitors would read it. The text is cleaned by the server first. */
export function ArticlePreview({ draft }: { draft: BlogDraft }): ReactNode {
  const [html, setHtml] = useState("");
  const [failed, setFailed] = useState("");
  useEffect(() => {
    let live = true;
    // Photographs not saved yet travel as harmless relative paths, then are swapped for their local previews.
    const safe = draft.contentHtml.replace(/pending:([a-f0-9]{16})/g, "/__pending/$1");
    api<{ html: string }>("blog/sanitize", "POST", { html: safe }).then(
      (r) => live && setHtml(enhanceArticleHtml(r.html).replace(/\/__pending\/([a-f0-9]{16})/g, (_m, id: string) => previewOf(`pending:${id}`))),
      (e: Error) => live && setFailed(e.message),
    );
    return () => { live = false; };
  }, [draft.contentHtml]);
  return (
    <article className="mx-auto max-w-2xl pb-6">
      {draft.cover?.url && <img src={imgSrc(draft.cover, 1200)} alt={draft.cover.alt} className="aspect-video w-full rounded-2xl object-cover" />}
      <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-purple-700">{draft.category} · {readingMinutes(draft.contentHtml)} min read</p>
      <h1 className="mt-1 text-3xl font-extrabold leading-tight text-[#2b0a3d]">{draft.title || "Untitled"}</h1>
      {failed ? <p className="mt-4 text-sm text-red-700">{failed}</p> : <div className="blog-article mt-4 text-[15px] leading-7" dangerouslySetInnerHTML={{ __html: html }} />}
      {draft.faqs.length > 0 && (
        <section className="mt-6">
          <h2 className="text-xl font-extrabold text-[#2b0a3d]">Frequently asked questions</h2>
          {draft.faqs.map((f, i) => (
            <div key={i} className="mt-3">
              <h3 className="font-bold">{f.question}</h3>
              <p className="text-sm text-gray-700">{f.answer}</p>
            </div>
          ))}
        </section>
      )}
    </article>
  );
}
