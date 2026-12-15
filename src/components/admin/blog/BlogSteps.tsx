"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Plus, RefreshCw, Sparkles, Trash2, Wand2 } from "lucide-react";
import { toast } from "react-toastify";
import PhotoInput from "../PhotoInput";
import RichTextEditor, { type EditorHandle } from "../RichTextEditor";
import SearchPreview from "../SearchPreview";
import { api, ask, attempt, button, Check, danger, Field, input, Modal, primary } from "../ui";
import { CopyButton, blogUrl, utmUrl } from "./helpers";
import { Counter, Select, SocialPreview, contentKey, textList, type Ctx, type SetDraft } from "./BlogParts";
import {
  AUDIENCES, BLOG_CATEGORIES, IMAGE_PURPOSES, LANGUAGES, LENGTHS, TONES, blogSlug, htmlToText, readingMinutes, seoChecklist, wordCount,
  type BlogDraft, type BlogSeo, type ImagePurpose,
} from "@/src/lib/blog";
import { SITE_URL } from "@/src/lib/shared";

type SetSeo = (change: Partial<BlogSeo>) => void;

/* ====================== Step 1: idea ====================== */

export function IdeaStep({ draft, set }: { draft: BlogDraft; set: SetDraft }) {
  return (
    <>
      <Field label="Blog idea or topic" hint="Only this is required. Example: Skin care before wedding">
        <textarea className={input} rows={2} value={draft.idea} onChange={(e) => set({ idea: e.target.value })} placeholder="e.g. Bridal makeup preparation" maxLength={500} />
      </Field>
      <Field label="Extra instructions (optional)" hint="Anything the writer should include or avoid.">
        <textarea className={input} rows={2} value={draft.instructions} onChange={(e) => set({ instructions: e.target.value })} maxLength={1500} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label="Category" value={draft.category} onChange={(category) => set({ category })} options={[...new Set([draft.category, ...BLOG_CATEGORIES])].filter(Boolean)} />
        <Select label="Target audience" value={draft.audience} onChange={(audience) => set({ audience })} options={[...new Set([draft.audience, ...AUDIENCES])].filter(Boolean)} />
        <Select label="Writing language" value={draft.language} onChange={(language) => set({ language })} options={LANGUAGES} />
        <Select label="Writing tone" value={draft.tone} onChange={(tone) => set({ tone })} options={[...new Set([draft.tone, ...TONES])].filter(Boolean)} />
        <Select label="Article length" value={draft.length} onChange={(length) => set({ length })} options={LENGTHS} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Main search phrase (optional)" hint="The AI suggests one if you leave this empty.">
          <input className={input} value={draft.seo.primaryKeyword} onChange={(e) => set({ seo: { ...draft.seo, primaryKeyword: e.target.value } })} />
        </Field>
        <Field label="Other search phrases (optional)" hint="Separate with commas.">
          <input className={input} key={draft.seo.secondaryKeywords.join("|")} defaultValue={draft.seo.secondaryKeywords.join(", ")} onBlur={(e) => set({ seo: { ...draft.seo, secondaryKeywords: textList(e.target.value) } })} />
        </Field>
      </div>
    </>
  );
}

/* ====================== Step 2: content ====================== */

const TOOLS = [["rewrite", "Rewrite"], ["readability", "Improve readability"], ["shorten", "Shorten"], ["expand", "Expand"], ["grammar", "Improve grammar"]] as const;

export function ContentStep({ draft, set, editor, busy, setBusy, ctx }: { draft: BlogDraft; set: SetDraft; editor: React.RefObject<EditorHandle | null>; busy: string; setBusy: (b: string) => void; ctx: Ctx | null }) {
  const [result, setResult] = useState<{ html: string; whole: boolean } | null>(null);
  const hasText = htmlToText(draft.contentHtml).length > 0;
  const edited = hasText && Boolean(draft.generatedHash) && contentKey(draft) !== draft.generatedHash;

  const generate = async () => {
    if (!draft.idea.trim()) return void toast.warning("Add a blog idea in step 1 first.");
    if (hasText && !(await ask(edited || !draft.generatedHash ? "This will replace the article, including anything you wrote or changed by hand. Continue?" : "Write a new article and replace the current one?", "Replace"))) return;
    setBusy("generate");
    await attempt(async () => {
      const r = await api<{ title: string; slug: string; excerpt: string; contentHtml: string; faqs: BlogDraft["faqs"]; seo: Partial<BlogSeo>; gbp: { postText: string; cta: string } }>("blog/ai/generate", "POST", {
        idea: draft.idea, instructions: draft.instructions, category: draft.category, audience: draft.audience, language: draft.language, tone: draft.tone, length: draft.length,
        primaryKeyword: draft.seo.primaryKeyword, secondaryKeywords: draft.seo.secondaryKeywords,
      });
      const generated = { ...draft, title: r.title, excerpt: r.excerpt, contentHtml: r.contentHtml };
      set({
        title: r.title, excerpt: r.excerpt, contentHtml: r.contentHtml, faqs: r.faqs,
        // A web address you already chose is kept: it may already be shared or published.
        slug: draft.slug || blogSlug(r.slug),
        generatedHash: contentKey(generated),
        // Search details already written are kept; only empty ones are filled.
        seo: {
          ...draft.seo,
          title: draft.seo.title || r.seo.title || "", description: draft.seo.description || r.seo.description || "",
          primaryKeyword: draft.seo.primaryKeyword || r.seo.primaryKeyword || "",
          secondaryKeywords: draft.seo.secondaryKeywords.length ? draft.seo.secondaryKeywords : r.seo.secondaryKeywords ?? [],
          relatedPhrases: draft.seo.relatedPhrases.length ? draft.seo.relatedPhrases : r.seo.relatedPhrases ?? [],
        },
        gbp: { ...draft.gbp, postText: draft.gbp.postText || r.gbp.postText, cta: draft.gbp.cta || r.gbp.cta },
      });
    }, "Article written. Please read it and edit anything you like.");
    setBusy("");
  };

  const tool = async (action: string) => {
    const selected = editor.current?.getSelection() ?? "";
    const whole = !selected;
    if (whole && !hasText) return void toast.warning("There is no article yet.");
    setBusy(`tool:${action}`);
    await attempt(async () => {
      const r = await api<{ html: string }>("blog/ai/rewrite", "POST", { action, html: whole ? draft.contentHtml : selected, language: draft.language });
      setResult({ html: r.html, whole });
    });
    setBusy("");
  };

  const faq = (i: number, c: Partial<BlogDraft["faqs"][number]>) => set({ faqs: draft.faqs.map((f, j) => (j === i ? { ...f, ...c } : f)) });

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={primary} onClick={generate} disabled={Boolean(busy)}>
          <Sparkles size={16} aria-hidden="true" /> {busy === "generate" ? "Writing… this can take a minute" : hasText ? "Regenerate article" : "Generate complete article"}
        </button>
        {edited && <span className="text-xs font-semibold text-amber-700">You have edited this article. Nothing is replaced without asking you.</span>}
      </div>

      <Field label="Title"><input className={input} value={draft.title} onChange={(e) => set({ title: e.target.value })} maxLength={200} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Web address (URL slug)" hint={blogUrl(draft.slug)}>
          <input className={input} value={draft.slug} onChange={(e) => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-") })} onBlur={() => set({ slug: blogSlug(draft.slug) })} />
        </Field>
        <Field label="Short excerpt" hint="Shown on the blog list and as a fallback description.">
          <textarea className={input} rows={2} value={draft.excerpt} onChange={(e) => set({ excerpt: e.target.value })} maxLength={500} />
        </Field>
      </div>

      <div>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold">Article</span>
          <span className="text-xs text-gray-500">{wordCount(draft.contentHtml)} words · about {readingMinutes(draft.contentHtml)} min read</span>
        </div>
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <Wand2 size={15} aria-hidden="true" className="text-purple-700" />
          {TOOLS.map(([key, label]) => (
            <button key={key} type="button" className={`${button} !min-h-9 !px-3 text-xs`} onClick={() => tool(key)} disabled={Boolean(busy)}>
              {busy === `tool:${key}` ? "Working…" : label}
            </button>
          ))}
          <span className="text-xs text-gray-500">Select text first to change only that part.</span>
        </div>
        <RichTextEditor ref={editor} value={draft.contentHtml} onChange={(contentHtml) => set({ contentHtml })} />
        {ctx && <p className="mt-2 text-xs text-gray-500">Pages you can link to: {ctx.links.map((l) => l.path).join(", ")}</p>}
      </div>

      <div className="space-y-2">
        <p className="text-sm font-semibold">Frequently asked questions <span className="font-normal text-gray-500">(optional; only add useful ones)</span></p>
        {draft.faqs.map((f, i) => (
          <div key={i} className="space-y-2 rounded-2xl border border-[#e8def0] bg-[#fbf9fd] p-3">
            <input className={input} aria-label={`Question ${i + 1}`} placeholder="Question" value={f.question} onChange={(e) => faq(i, { question: e.target.value })} />
            <textarea className={input} aria-label={`Answer ${i + 1}`} rows={2} placeholder="Answer" value={f.answer} onChange={(e) => faq(i, { answer: e.target.value })} />
            <button type="button" className={danger} onClick={() => set({ faqs: draft.faqs.filter((_, j) => j !== i) })}><Trash2 size={14} aria-hidden="true" /> Remove</button>
          </div>
        ))}
        <button type="button" className={`${button} w-full !border-dashed`} onClick={() => set({ faqs: [...draft.faqs, { question: "", answer: "" }] })}><Plus size={14} aria-hidden="true" /> Add question</button>
      </div>

      {result && (
        <Modal title={result.whole ? "Suggested new article text" : "Suggested replacement"} onClose={() => setResult(null)}>
          <p className="mb-3 text-sm text-gray-600">{result.whole ? "This would replace the whole article." : "This would replace only the text you selected."} Nothing changes until you press Use this.</p>
          <div className="blog-article rounded-2xl border border-[#e8def0] p-4 text-[15px] leading-7" dangerouslySetInnerHTML={{ __html: result.html }} />
          <div className="mt-4 grid grid-cols-2 gap-3 pb-2">
            <button type="button" className={button} onClick={() => setResult(null)}>Discard</button>
            <button type="button" className={primary} onClick={() => { editor.current?.replace(result.html, result.whole); setResult(null); }}>Use this</button>
          </div>
        </Modal>
      )}
    </>
  );
}

/* ====================== Step 3: images ====================== */

function PromptCard({ purpose, draft, set, busy, setBusy, section }: { purpose: ImagePurpose; draft: BlogDraft; set: SetDraft; busy: string; setBusy: (b: string) => void; section?: string }) {
  const spec = IMAGE_PURPOSES[purpose];
  const existing = draft.imagePrompts.find((p) => p.purpose === purpose && (purpose !== "article" || (p.section ?? "") === (section ?? "")));
  const generate = async () => {
    setBusy(`prompt:${purpose}`);
    await attempt(async () => {
      const r = await api<{ prompt: string }>("blog/ai/image-prompt", "POST", { purpose, section, title: draft.title, idea: draft.idea, category: draft.category, language: draft.language, excerpt: draft.excerpt, contentHtml: draft.contentHtml });
      set({ imagePrompts: [...draft.imagePrompts.filter((p) => p !== existing), { purpose, prompt: r.prompt, section: section ?? "" }] });
    });
    setBusy("");
  };
  return (
    <div className="space-y-2 rounded-2xl border border-[#e8def0] bg-[#fbf9fd] p-3">
      <p className="text-sm font-bold text-[#4a1063]">{spec.label} <span className="font-normal text-gray-500">· {spec.width} × {spec.height} px · {spec.ratio}</span></p>
      {existing && (
        <textarea className={input} rows={9} value={existing.prompt} aria-label={`${spec.label} image prompt`} onChange={(e) => set({ imagePrompts: draft.imagePrompts.map((p) => (p === existing ? { ...p, prompt: e.target.value } : p)) })} />
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={generate} disabled={Boolean(busy)}>
          {existing ? <RefreshCw size={14} aria-hidden="true" /> : <Sparkles size={14} aria-hidden="true" />} {busy === `prompt:${purpose}` ? "Writing…" : existing ? "Regenerate Prompt" : "Generate Image Prompt"}
        </button>
        {existing && <CopyButton text={existing.prompt} label="Copy Prompt" done="Prompt copied. Paste it into ChatGPT." />}
        {existing && <a className={button} href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer"><ExternalLink size={14} aria-hidden="true" /> Open ChatGPT</a>}
      </div>
    </div>
  );
}

export function ImagesStep({ draft, set, setSeo, busy, setBusy }: { draft: BlogDraft; set: SetDraft; setSeo: SetSeo; busy: string; setBusy: (b: string) => void }) {
  const [purpose, setPurpose] = useState<ImagePurpose>("article");
  const [section, setSection] = useState("");
  const asked = useRef(false);

  const coverPrompt = useCallback(async () => {
    setBusy("prompt:cover");
    try {
      const r = await api<{ prompt: string }>("blog/ai/image-prompt", "POST", { purpose: "cover", title: draft.title, idea: draft.idea, category: draft.category, language: draft.language, excerpt: draft.excerpt, contentHtml: draft.contentHtml });
      set({ imagePrompts: [...draft.imagePrompts.filter((p) => p.purpose !== "cover"), { purpose: "cover", prompt: r.prompt, section: "" }] });
    } catch {
      // The button below still works; a failed automatic attempt should not interrupt the admin.
    }
    setBusy("");
  }, [draft, set, setBusy]);

  // A cover prompt is prepared once, automatically, when there is an article to base it on.
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    if (!draft.imagePrompts.some((p) => p.purpose === "cover") && htmlToText(draft.contentHtml).length > 200) void coverPrompt();
  }, [draft.imagePrompts, draft.contentHtml, coverPrompt]);

  return (
    <>
      <p className="rounded-2xl bg-[#f6effa] p-3 text-sm text-[#4a1063]">
        No picture is created automatically. Copy a prompt into ChatGPT, save the picture it makes, then upload it here. Pictures made this way are illustrations: do not present them as real Lovely Looks customers or completed salon work.
      </p>

      <PromptCard purpose="cover" draft={draft} set={set} busy={busy} setBusy={setBusy} />
      <Field label="Blog cover photograph" hint="16:9, 1600 × 900 px recommended. It stays on your computer until you save.">
        <PhotoInput value={draft.cover?.url ?? ""} onChange={(url) => set({ cover: url ? { url, alt: draft.cover?.alt ?? "", publicId: undefined } : null })} aspect={16 / 9} recommended={{ width: 1600, height: 900 }} label="Cover photograph" />
      </Field>
      {draft.cover?.url && (
        <Field label="Cover ALT text" hint="Describe what the picture shows, in plain words.">
          <input className={input} value={draft.cover.alt} onChange={(e) => set({ cover: { ...draft.cover!, alt: e.target.value } })} maxLength={300} />
        </Field>
      )}

      <div className="space-y-3 rounded-2xl border border-dashed border-[#d9cce6] p-3">
        <p className="text-sm font-bold">More image prompts <span className="font-normal text-gray-500">(optional)</span></p>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Image is for">
            <select className={input} value={purpose} onChange={(e) => setPurpose(e.target.value as ImagePurpose)}>
              {(Object.keys(IMAGE_PURPOSES) as ImagePurpose[]).filter((k) => k !== "cover").map((k) => <option key={k} value={k}>{IMAGE_PURPOSES[k].label}</option>)}
            </select>
          </Field>
          {purpose === "article" && (
            <Field label="Article section">
              <input className={input} placeholder="e.g. Choosing a bridal look" value={section} onChange={(e) => setSection(e.target.value)} />
            </Field>
          )}
        </div>
        <PromptCard key={`${purpose}-${section}`} purpose={purpose} section={purpose === "article" ? section : undefined} draft={draft} set={set} busy={busy} setBusy={setBusy} />
        {purpose === "article" && <p className="text-xs text-gray-500">Add finished article pictures with the picture button in the article toolbar (step 2).</p>}
        {purpose === "social" && (
          <Field label="Social preview photograph" hint="1200 × 630 px. Used when the link is shared on WhatsApp or Facebook.">
            <PhotoInput value={draft.seo.ogImage?.url ?? ""} onChange={(url) => setSeo({ ogImage: url ? { url, alt: draft.seo.ogImage?.alt ?? draft.cover?.alt ?? "", publicId: undefined } : null })} aspect={1200 / 630} recommended={{ width: 1200, height: 630 }} label="Social photograph" />
          </Field>
        )}
        {purpose === "gbp" && <p className="text-xs text-gray-500">Google Business Profile pictures are posted by hand. Copy the prompt, then upload the finished picture to your profile yourself.</p>}
      </div>
    </>
  );
}

/* ====================== Step 4: SEO ====================== */

export function SeoStep({ draft, set, setSeo, busy, setBusy, ctx }: { draft: BlogDraft; set: SetDraft; setSeo: SetSeo; busy: string; setBusy: (b: string) => void; ctx: Ctx | null }) {
  const { seo } = draft;
  const title = seo.title || draft.title;
  const description = seo.description || draft.excerpt;
  const checks = seoChecklist(draft, { siteUrl: SITE_URL });
  const url = blogUrl(draft.slug);

  const plainSuggestion = () => {
    const text = htmlToText(draft.contentHtml);
    return { title: draft.title.slice(0, 60), description: (draft.excerpt || text).slice(0, 155), slug: blogSlug(draft.title), primaryKeyword: "", secondaryKeywords: [] as string[], relatedPhrases: [] as string[], ogTitle: draft.title.slice(0, 70), ogDescription: (draft.excerpt || text).slice(0, 160), coverAlt: "" };
  };

  const suggest = async () => {
    setBusy("seo");
    await attempt(async () => {
      let r: ReturnType<typeof plainSuggestion>;
      try {
        r = await api("blog/ai/seo", "POST", { title: draft.title, excerpt: draft.excerpt, contentHtml: draft.contentHtml, primaryKeyword: seo.primaryKeyword, language: draft.language });
      } catch {
        r = plainSuggestion();
        toast.info("The AI was unavailable, so simple suggestions were made from your text.");
      }
      const keep = (mine: string, theirs: string) => mine.trim() || theirs;
      setSeo({
        title: keep(seo.title, r.title), description: keep(seo.description, r.description), primaryKeyword: keep(seo.primaryKeyword, r.primaryKeyword),
        secondaryKeywords: seo.secondaryKeywords.length ? seo.secondaryKeywords : r.secondaryKeywords,
        relatedPhrases: seo.relatedPhrases.length ? seo.relatedPhrases : r.relatedPhrases,
        ogTitle: keep(seo.ogTitle, r.ogTitle), ogDescription: keep(seo.ogDescription, r.ogDescription),
      });
      if (!draft.slug && r.slug) set({ slug: r.slug });
      if (draft.cover?.url && !draft.cover.alt.trim() && r.coverAlt) set({ cover: { ...draft.cover, alt: r.coverAlt } });
    }, "Suggestions added to empty fields. Anything you wrote was kept.");
    setBusy("");
  };

  const gbp = async () => {
    setBusy("gbp");
    await attempt(async () => {
      const base = { title: draft.title, excerpt: draft.excerpt, contentHtml: draft.contentHtml, language: draft.language };
      const post = await api<{ postText: string; cta: string }>("blog/ai/gbp", "POST", base);
      const img = await api<{ prompt: string }>("blog/ai/image-prompt", "POST", { ...base, purpose: "gbp", idea: draft.idea, category: draft.category }).catch(() => null);
      set({ gbp: { ...draft.gbp, postText: post.postText, cta: post.cta, imagePrompt: img?.prompt ?? draft.gbp.imagePrompt } });
    }, "Google Business Profile post written.");
    setBusy("");
  };
  const link = draft.gbp.useUtm ? utmUrl(draft.slug) : url;
  const fullPost = `${draft.gbp.postText}\n\n${link}`.trim();

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={primary} onClick={suggest} disabled={Boolean(busy)}><Sparkles size={16} aria-hidden="true" /> {busy === "seo" ? "Working…" : "Suggest from my article"}</button>
        <span className="text-xs text-gray-500">Only empty fields are filled.</span>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-4">
          <Field label="SEO title" hint="What Google may show as the blue title. Clear and natural; about 60 characters works well.">
            <input className={input} value={seo.title} placeholder={draft.title} onChange={(e) => setSeo({ title: e.target.value })} />
            <Counter text={title} ideal={60} />
          </Field>
          <Field label="Meta description" hint="A short, honest summary. About 120–155 characters works well.">
            <textarea className={input} rows={3} value={seo.description} placeholder={draft.excerpt} onChange={(e) => setSeo({ description: e.target.value })} />
            <Counter text={description} ideal={160} />
          </Field>
          <Field label="Web address (URL slug)" hint={url}>
            <input className={input} value={draft.slug} onChange={(e) => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-") })} onBlur={() => set({ slug: blogSlug(draft.slug) })} />
          </Field>
          {draft.status !== "draft" && <p className="-mt-2 text-xs text-amber-700">If you change the address of a published blog, the old address redirects to the new one.</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Main search phrase"><input className={input} value={seo.primaryKeyword} onChange={(e) => setSeo({ primaryKeyword: e.target.value })} /></Field>
            <Field label="Other search phrases" hint="Commas between phrases.">
              <input className={input} key={seo.secondaryKeywords.join("|")} defaultValue={seo.secondaryKeywords.join(", ")} onBlur={(e) => setSeo({ secondaryKeywords: textList(e.target.value) })} />
            </Field>
          </div>
          <Field label="Related searches people make" hint="Commas between phrases. They guide your editing; they are not a Google ranking setting.">
            <input className={input} key={seo.relatedPhrases.join("|")} defaultValue={seo.relatedPhrases.join(", ")} onBlur={(e) => setSeo({ relatedPhrases: textList(e.target.value) })} />
          </Field>
          <Field label="Canonical address (only if needed)" hint="Leave empty: the blog's own address is used automatically.">
            <input className={input} value={seo.canonical} onChange={(e) => setSeo({ canonical: e.target.value })} placeholder={url} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Sharing title"><input className={input} value={seo.ogTitle} placeholder={title} onChange={(e) => setSeo({ ogTitle: e.target.value })} /></Field>
            <Field label="Sharing description"><input className={input} value={seo.ogDescription} placeholder={description} onChange={(e) => setSeo({ ogDescription: e.target.value })} /></Field>
          </div>
          <Field label="Sharing photograph" hint="Optional. The cover photograph is used when this is empty. 1200 × 630 px.">
            <PhotoInput value={seo.ogImage?.url ?? ""} onChange={(u) => setSeo({ ogImage: u ? { url: u, alt: seo.ogImage?.alt ?? draft.cover?.alt ?? "", publicId: undefined } : null })} aspect={1200 / 630} recommended={{ width: 1200, height: 630 }} label="Sharing photograph" compact />
          </Field>
          <Check label="Allow search engines to index this blog" checked={!seo.noindex} onChange={(v) => setSeo({ noindex: !v })} />
        </div>

        <div className="space-y-4 lg:sticky lg:top-20">
          <div><p className="mb-1 text-xs font-bold text-gray-600">How it may look on Google</p><SearchPreview path={`/blog/${draft.slug || "…"}`} title={title || "Your title"} description={description || "Your description"} /></div>
          <div><p className="mb-1 text-xs font-bold text-gray-600">When shared on WhatsApp or Facebook</p><SocialPreview draft={draft} /></div>
          <div className="rounded-2xl border border-[#e8def0] bg-[#fbf9fd] p-3">
            <p className="text-sm font-bold">Checklist <span className="font-normal text-gray-500">{checks.filter((c) => c.ok).length}/{checks.length}</span></p>
            <ul className="mt-2 space-y-1 text-xs">
              {checks.map((c) => <li key={c.label} className={c.ok ? "text-emerald-700" : "text-gray-600"}>{c.ok ? "✓" : "○"} {c.label}</li>)}
            </ul>
            <p className="mt-2 text-xs text-gray-500">This is an editing guide. It is not a Google score and promises no ranking.</p>
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-[#d9cce6] bg-[#fbf9fd] p-4">
        <div>
          <h3 className="font-bold text-[#4a1063]">Google Business Profile post</h3>
          <p className="text-xs text-gray-500">Copy this and post it yourself on your Google Business Profile. Nothing is posted automatically. A post does not guarantee a better Google Maps position.</p>
        </div>
        <button type="button" className={button} onClick={gbp} disabled={Boolean(busy)}><Sparkles size={14} aria-hidden="true" /> {busy === "gbp" ? "Writing…" : draft.gbp.postText ? "Regenerate post" : "Generate post"}</button>
        <Field label="Post text">
          <textarea className={input} rows={5} maxLength={1500} value={draft.gbp.postText} onChange={(e) => set({ gbp: { ...draft.gbp, postText: e.target.value } })} />
          <span className="mt-1 block text-xs text-gray-500">{draft.gbp.postText.length}/1500</span>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Button to choose on Google">
            <select className={input} value={draft.gbp.cta} onChange={(e) => set({ gbp: { ...draft.gbp, cta: e.target.value } })}>{["", "Book", "Learn more", "Call now"].map((c) => <option key={c} value={c}>{c || "None"}</option>)}</select>
          </Field>
          <div className="pt-6"><Check label="Add tracking to the link (UTM)" checked={draft.gbp.useUtm} onChange={(useUtm) => set({ gbp: { ...draft.gbp, useUtm } })} /></div>
        </div>
        <p className="break-all rounded-xl bg-white p-2 text-xs text-gray-700">{link}</p>
        <Field label="Image prompt for the post (1200 × 900 px, 4:3)"><textarea className={input} rows={4} value={draft.gbp.imagePrompt} onChange={(e) => set({ gbp: { ...draft.gbp, imagePrompt: e.target.value } })} /></Field>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={fullPost} label="Copy Post Content" done="Post copied, with the link" />
          <CopyButton text={link} label="Copy Blog Link" done="Link copied" />
          <CopyButton text={draft.gbp.imagePrompt} label="Copy Image Prompt" done="Prompt copied" />
          <a className={button} href={ctx?.gbpUrl || "https://business.google.com/"} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} aria-hidden="true" /> Open Google Business Profile</a>
        </div>
        {!ctx?.gbpUrl && <p className="text-xs text-gray-500">Add your profile link in Blog Management → Settings to open it directly.</p>}
      </div>
    </>
  );
}
