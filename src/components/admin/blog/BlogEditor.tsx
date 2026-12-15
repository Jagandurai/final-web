"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check as Tick, Eye, Save, Send } from "lucide-react";
import { toast } from "react-toastify";
import type { EditorHandle } from "../RichTextEditor";
import SearchPreview from "../SearchPreview";
import { isPending, resolvePending, saveWithImages, uploadPending } from "../pendingImages";
import { api, ask, attempt, button, card, Field, input, Modal, primary, State, useApi } from "../ui";
import { ArticlePreview, SocialPreview, imgSrc, type Ctx, type Server, type SetDraft, type Settings } from "./BlogParts";
import { ContentStep, IdeaStep, ImagesStep, SeoStep } from "./BlogSteps";
import { STATUS_STYLE, blogUrl, dateText, fromLocalInput, toLocalInput } from "./helpers";
import { BLOG_CATEGORIES, emptyDraft, htmlToText, readingMinutes, seoChecklist, wordCount, type BlogDraft, type BlogImage, type BlogSeo } from "@/src/lib/blog";
import { SITE_URL } from "@/src/lib/shared";

const STEPS = ["Blog Idea", "AI Content", "Blog Images", "SEO Optimization", "Publishing Settings", "Review & Publish"];

export default function BlogEditor({ id }: { id?: string }) {
  const { data, error, loading } = useApi<Server | { ok: true }>(id ? `blog/posts/${id}` : "blog/settings");
  if (!data) return <State loading={loading} error={error} />;
  return <Editor key={id ?? "new"} initial={id ? (data as Server) : null} />;
}

function Editor({ initial }: { initial: Server | null }) {
  const router = useRouter();
  const start = useMemo<BlogDraft>(() => (initial ? { ...emptyDraft(), ...initial } : emptyDraft()), [initial]);
  const [draft, setDraft] = useState<BlogDraft>(start);
  const [baseline, setBaseline] = useState(JSON.stringify(start));
  const [postId, setPostId] = useState<string | undefined>(initial?.id);
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(initial ? 5 : 0);
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [hasLive, setHasLive] = useState(Boolean(initial?.summary.live));
  const [fullPreview, setFullPreview] = useState(false);
  const [mode, setMode] = useState<"now" | "schedule">(initial?.status === "scheduled" ? "schedule" : "now");
  const editor = useRef<EditorHandle>(null);
  const top = useRef<HTMLDivElement>(null);
  const dirty = JSON.stringify(draft) !== baseline;

  const set = useCallback<SetDraft>((change) => setDraft((d) => ({ ...d, ...change })), []);
  const setSeo = useCallback((change: Partial<BlogSeo>) => setDraft((d) => ({ ...d, seo: { ...d.seo, ...change } })), []);

  useEffect(() => {
    api<Ctx>("blog/context").then(setCtx).catch(() => {});
    api<Settings>("blog/settings").then(setSettings).catch(() => {});
    const wanted = Number(new URLSearchParams(window.location.search).get("step"));
    if (wanted >= 1 && wanted <= 6) {
      setStep(wanted - 1);
      setReached(5);
    }
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  /* ---------- saving: pending photographs are uploaded here, and only here ---------- */

  const toPayload = async (d: BlogDraft, created: string[]) => {
    const image = async (i: BlogImage | null) => {
      if (!i?.url) return null;
      if (isPending(i.url)) return { upload: await uploadPending(i.url, created), alt: i.alt };
      return { url: i.url, publicId: i.publicId, alt: i.alt };
    };
    return { ...d, cover: await image(d.cover), seo: { ...d.seo, ogImage: await image(d.seo.ogImage) }, contentHtml: await resolvePending(d.contentHtml, created) };
  };

  /** Saves the working copy (the live article is untouched). Returns the saved id, or null. */
  const save = async (): Promise<string | null> => {
    if (!draft.idea.trim() && !draft.title.trim()) {
      setStep(0);
      setProblem("Enter a blog idea first.");
      return null;
    }
    setBusy("save");
    let savedId: string | null = null;
    const ok = await attempt(async () => {
      const result = await saveWithImages(draft, (payload) => api<{ id: string }>(postId ? `blog/posts/${postId}` : "blog/posts", postId ? "PATCH" : "POST", payload), toPayload);
      savedId = result.id;
      const fresh = await api<Server>(`blog/posts/${result.id}`);
      const next = { ...emptyDraft(), ...fresh };
      setDraft(next);
      setBaseline(JSON.stringify(next));
      setPostId(result.id);
      setHasLive(Boolean(fresh.summary.live));
      if (!postId) window.history.replaceState(null, "", `/admin/content/blog/${result.id}`);
    });
    setBusy("");
    return ok ? savedId : null;
  };

  const leave = async () => {
    if (dirty && !(await ask("Leave without saving your changes?", "Leave"))) return;
    router.push("/admin/content/blog");
  };
  const saveExit = async () => {
    if (await save()) {
      toast.success("Saved as a draft. You can continue later.");
      router.push("/admin/content/blog");
    }
  };

  /* ---------- steps ---------- */

  const validate = (i: number): string => {
    if (i === 0 && !draft.idea.trim() && !draft.title.trim()) return "Enter your blog idea to continue.";
    if (i === 1) {
      if (!draft.title.trim()) return "The blog needs a title.";
      if (htmlToText(draft.contentHtml).length < 200) return "Write or generate the article first.";
    }
    if (i === 2 && draft.cover?.url && !draft.cover.alt.trim()) return "Describe the cover photograph (ALT text) so it works for Google Images and screen readers.";
    if (i === 3) {
      if (!draft.slug.trim()) return "The blog needs a web address (URL slug).";
      if (!draft.seo.title.trim() && !draft.title.trim()) return "Add an SEO title.";
      if (!draft.seo.description.trim()) return "Add a meta description: the short text Google may show under the title.";
      if (draft.seo.canonical && !/^https:\/\/\S+$/.test(draft.seo.canonical)) return "The canonical address must be a full link starting with https://";
    }
    if (i === 4 && mode === "schedule" && (!draft.publishAt || new Date(draft.publishAt).getTime() < Date.now() + 60_000)) return "Choose a publication date and time in the future.";
    return "";
  };

  const show = (n: number) => {
    setProblem("");
    setStep(n);
    setReached((r) => Math.max(r, n));
    top.current?.scrollIntoView({ block: "start" });
  };
  const fail = (p: string) => {
    setProblem(p);
    toast.warning(p, { toastId: p });
  };
  const next = () => {
    const p = validate(step);
    if (p) return fail(p);
    show(step + 1);
  };
  /** Jumping forward checks the step being left; going back is always allowed. */
  const jump = (n: number) => {
    if (n > step) {
      const p = validate(step);
      if (p) return fail(p);
    }
    show(n);
  };

  const publish = async () => {
    for (let i = 0; i < 5; i++) {
      const p = validate(i);
      if (p) {
        show(i);
        return fail(p);
      }
    }
    const scheduling = mode === "schedule";
    const message = scheduling
      ? `Schedule this blog to go live on ${dateText(draft.publishAt)}?`
      : hasLive ? "Publish your changes? The public article will be replaced with this version." : "Publish this blog now? It becomes visible on your website.";
    if (!(await ask(message, scheduling ? "Schedule" : "Publish"))) return;
    const savedId = await save();
    if (!savedId) return;
    setBusy("publish");
    const ok = await attempt(() => api(`blog/posts/${savedId}/status`, "POST", { action: scheduling ? "schedule" : "publish", confirm: true, publishAt: draft.publishAt }), scheduling ? "Scheduled." : "Published.");
    setBusy("");
    if (ok) router.push("/admin/content/blog");
  };

  const working = Boolean(busy);

  return (
    <div ref={top} className="mx-auto max-w-4xl scroll-mt-20">
      <div className="mb-4 flex items-center gap-3">
        <button type="button" className={`${button} !w-11 !px-0`} aria-label="Back to blogs" onClick={leave} disabled={working}><ArrowLeft size={18} /></button>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-extrabold tracking-tight text-gray-900 sm:text-2xl">{draft.title || draft.idea || "New blog"}</h1>
          <p className="text-xs text-gray-500">
            <span className={`rounded-full px-2 py-0.5 font-semibold ${STATUS_STYLE[draft.status]}`}>{draft.status}</span>
            {dirty && <span className="ml-2 font-semibold text-amber-700">Unsaved changes</span>}
          </p>
        </div>
      </div>

      <nav aria-label="Progress" className="mb-4">
        <p className="mb-2 text-xs font-semibold text-gray-500 sm:hidden">Step {step + 1} of {STEPS.length} · {STEPS[step]}</p>
        <ol className="flex items-start">
          {STEPS.map((name, i) => (
            <li key={name} className="flex flex-1 flex-col items-center gap-1.5">
              <div className="flex w-full items-center">
                <span className={`h-1 flex-1 rounded-full ${i === 0 ? "invisible" : i <= step ? "bg-purple-600" : "bg-[#e4dcea]"}`} />
                <button type="button" disabled={working || i > reached} onClick={() => jump(i)} aria-current={i === step ? "step" : undefined} aria-label={`Step ${i + 1}: ${name}`}
                  className={`mx-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold transition ${i === step ? "border-purple-700 bg-purple-700 text-white ring-4 ring-purple-100" : i < step ? "border-purple-600 bg-white text-purple-700" : "border-[#e4dcea] bg-white text-gray-400"}`}>
                  {i < step ? <Tick size={16} aria-hidden="true" /> : i + 1}
                </button>
                <span className={`h-1 flex-1 rounded-full ${i === STEPS.length - 1 ? "invisible" : i < step ? "bg-purple-600" : "bg-[#e4dcea]"}`} />
              </div>
              <span className={`hidden text-center text-xs font-semibold lg:block ${i === step ? "text-purple-800" : "text-gray-500"}`}>{name}</span>
            </li>
          ))}
        </ol>
      </nav>

      {problem && <p role="alert" className="mb-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{problem}</p>}

      <section className={card} aria-label={STEPS[step]}>
        <h2 className="text-lg font-bold">{STEPS[step]}</h2>
        <div className="mt-4 space-y-4">
          {step === 0 && <IdeaStep draft={draft} set={set} />}
          {step === 1 && <ContentStep draft={draft} set={set} editor={editor} setBusy={setBusy} busy={busy} ctx={ctx} />}
          {step === 2 && <ImagesStep draft={draft} set={set} setSeo={setSeo} setBusy={setBusy} busy={busy} />}
          {step === 3 && <SeoStep draft={draft} set={set} setSeo={setSeo} setBusy={setBusy} busy={busy} ctx={ctx} />}
          {step === 4 && <PublishStep draft={draft} set={set} mode={mode} setMode={setMode} settings={settings} hasLive={hasLive} />}
          {step === 5 && <ReviewStep draft={draft} settings={settings} mode={mode} onPreview={() => setFullPreview(true)} goTo={show} />}
        </div>
      </section>

      <div className="sticky bottom-0 z-20 -mx-4 mt-4 flex flex-wrap items-center gap-2 border-t border-[#ece6f1] bg-white/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_24px_rgba(60,20,80,0.06)] backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:px-4">
        <button type="button" className={`${button} !h-11`} onClick={() => show(step - 1)} disabled={step === 0 || working} aria-label="Previous step">
          <ArrowLeft size={16} aria-hidden="true" /> <span className="hidden sm:inline">Previous</span>
        </button>
        <button type="button" className={`${button} !h-11 sm:ml-auto`} onClick={saveExit} disabled={working}>
          <Save size={16} aria-hidden="true" /> {busy === "save" ? "Saving…" : "Save & Exit"}
        </button>
        {step === 5 ? (
          <>
            <button type="button" className={`${button} !h-11`} onClick={save} disabled={working}>Save Draft</button>
            <button type="button" className={`${button} !h-11`} onClick={() => setFullPreview(true)} disabled={working}><Eye size={16} aria-hidden="true" /> Preview</button>
            <button type="button" className={`${primary} !h-11 !px-6`} onClick={publish} disabled={working}>
              <Send size={16} aria-hidden="true" /> {busy === "publish" ? "Working…" : mode === "schedule" ? "Schedule Publication" : hasLive ? "Publish changes" : "Publish"}
            </button>
          </>
        ) : (
          <button type="button" className={`${primary} !h-11 !px-6`} onClick={next} disabled={working}>Next <ArrowRight size={16} aria-hidden="true" /></button>
        )}
      </div>

      {fullPreview && <Modal title="Preview" onClose={() => setFullPreview(false)}><ArticlePreview draft={draft} /></Modal>}
    </div>
  );
}

/* ====================== Step 5: publishing ====================== */

function PublishStep({ draft, set, mode, setMode, settings, hasLive }: { draft: BlogDraft; set: SetDraft; mode: "now" | "schedule"; setMode: (m: "now" | "schedule") => void; settings: Settings | null; hasLive: boolean }) {
  return (
    <>
      <p className="text-sm">
        Status: <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_STYLE[draft.status]}`}>{draft.status}</span>
        {hasLive && <span className="ml-2 text-xs text-gray-500">Visitors keep seeing the last published version until you publish your changes.</span>}
      </p>
      {settings && !settings.enabled && <p className="rounded-2xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">The Blog is switched off in Blog Management, so no blog is visible to visitors yet. You can still prepare and publish; switch it on when you are ready.</p>}
      {settings?.enabled && !settings.showInNav && <p className="rounded-2xl bg-sky-50 p-3 text-sm text-sky-800">Blog is not shown in the website menu. Published blogs can still be opened by their link.</p>}
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">When should it go live?</legend>
        <label className="flex items-center gap-2 text-sm"><input type="radio" name="when" className="accent-purple-700" checked={mode === "now"} onChange={() => setMode("now")} /> {hasLive ? "Update the live article when I press Publish" : "As soon as I confirm on the last step"}</label>
        <label className="flex items-center gap-2 text-sm"><input type="radio" name="when" className="accent-purple-700" checked={mode === "schedule"} onChange={() => setMode("schedule")} disabled={draft.status === "published"} /> On a date and time I choose</label>
      </fieldset>
      {mode === "schedule" && (
        <Field label="Publication date and time (India time)" hint="The website publishes it at this time. You do not need to keep this page open.">
          <input type="datetime-local" className={input} value={toLocalInput(draft.publishAt)} onChange={(e) => set({ publishAt: fromLocalInput(e.target.value) })} />
        </Field>
      )}
      <Field label="Category">
        <select className={input} value={draft.category} onChange={(e) => set({ category: e.target.value })}>
          {[...new Set([draft.category, ...BLOG_CATEGORIES])].filter(Boolean).map((c) => <option key={c}>{c}</option>)}
        </select>
      </Field>
      <p className="text-xs text-gray-500">AI-written articles are never published automatically. You always confirm on the last step.</p>
    </>
  );
}

/* ====================== Step 6: review ====================== */

function ReviewStep({ draft, settings, mode, onPreview, goTo }: { draft: BlogDraft; settings: Settings | null; mode: "now" | "schedule"; onPreview: () => void; goTo: (n: number) => void }) {
  const checks = seoChecklist(draft, { siteUrl: SITE_URL });
  const missing = [!draft.cover?.url && "a cover photograph", !draft.excerpt && "an excerpt", !draft.seo.description && "a meta description"].filter(Boolean);
  const Row = ({ label, children, step }: { label: string; children: ReactNode; step: number }) => (
    <div className="grid gap-1 border-b border-[#f0ebf4] py-2 text-sm sm:grid-cols-[11rem_1fr]">
      <dt className="flex items-center gap-2 text-gray-500">{label}<button type="button" className="text-xs font-semibold text-purple-700 underline" onClick={() => goTo(step)}>Edit</button></dt>
      <dd className="min-w-0 break-words font-medium">{children || "—"}</dd>
    </div>
  );
  return (
    <>
      {missing.length > 0 && <p className="rounded-2xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">Before publishing you still need {missing.join(", ")}.</p>}
      {settings && !settings.enabled && <p className="rounded-2xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">The Blog is switched off, so this will not be visible until you switch it on.</p>}
      <button type="button" className={button} onClick={onPreview}><Eye size={15} aria-hidden="true" /> Open full preview</button>
      <div className="grid gap-4 md:grid-cols-[1fr_16rem]">
        <dl>
          <Row label="Title" step={1}>{draft.title}</Row>
          <Row label="Address" step={3}>{blogUrl(draft.slug)}</Row>
          <Row label="Category" step={4}>{draft.category}</Row>
          <Row label="Cover" step={2}>{draft.cover?.url && <img src={imgSrc(draft.cover, 400)} alt={draft.cover.alt} className="h-20 rounded-lg" />}</Row>
          <Row label="Length" step={1}>{wordCount(draft.contentHtml)} words · {readingMinutes(draft.contentHtml)} min</Row>
          <Row label="SEO title" step={3}>{draft.seo.title || draft.title}</Row>
          <Row label="Meta description" step={3}>{draft.seo.description}</Row>
          <Row label="Search phrases" step={3}>{[draft.seo.primaryKeyword, ...draft.seo.secondaryKeywords].filter(Boolean).join(", ")}</Row>
          <Row label="Indexing" step={3}>{draft.seo.noindex ? "Hidden from search engines" : "Allowed"}</Row>
          <Row label="Publication" step={4}>{mode === "schedule" ? `Scheduled for ${dateText(draft.publishAt)}` : "Publishes when you confirm"}</Row>
          <Row label="Google Business post" step={3}><span className="whitespace-pre-line">{draft.gbp.postText}</span></Row>
        </dl>
        <div className="space-y-3">
          <SearchPreview path={`/blog/${draft.slug}`} title={draft.seo.title || draft.title} description={draft.seo.description || draft.excerpt} />
          <SocialPreview draft={draft} />
          <p className="text-xs text-gray-500">Checklist: {checks.filter((c) => c.ok).length} of {checks.length} done (a guide, not a Google score).</p>
        </div>
      </div>
    </>
  );
}
