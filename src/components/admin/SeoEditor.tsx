"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, ChevronDown, EyeOff, Wand2 } from "lucide-react";
import SearchPreview from "./SearchPreview";
import { ImageInput } from "./SettingsForm";
import { saveWithImages } from "./pendingImages";
import { api, ask, attempt, button, card, Check, Field, input, primary, State, useApi } from "./ui";
import { PAGE_SEO } from "@/src/content/pageSeo";
import { SITE_URL, thumb } from "@/src/lib/shared";
import type { SiteSettings } from "@/src/content/defaults";

type Key = keyof typeof PAGE_SEO;
type Seo = SiteSettings["seo"]["home"];

/** Character count with advice in words; long text is cut off by Google, not rejected. */
function Length({ text, best }: { text: string; best: number }) {
  if (!text) return <span className="mt-1 block text-xs text-gray-500">Empty: ready-made text is used.</span>;
  const long = text.length > best;
  return (
    <span className={`mt-1 block text-xs font-medium ${long ? "text-amber-700" : "text-emerald-700"}`}>
      {text.length}/{best} · {long ? "may be cut off" : "good length"}
    </span>
  );
}

/** Search and sharing text for one page, written for someone who has never heard of SEO. */
export default function SeoEditor({ page }: { page: Key }) {
  const { data, error, loading, reload } = useApi<{ settings: SiteSettings }>("settings");
  const [value, setValue] = useState<Seo | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data) setValue(data.settings.seo[page]);
  }, [data, page]);

  if (!data || !value) return <State loading={loading} error={error} />;

  const ready = PAGE_SEO[page];
  const { defaults } = data.settings.seo;
  // The same fallbacks the website itself uses, so the previews are truthful.
  const title = value.title || ready.title;
  const description = value.description || ready.description || defaults.description;
  const image = value.ogImage || defaults.ogImage || data.settings.content.heroImage;
  const own = Boolean(value.title || value.description);
  const set = (change: Partial<Seo>) => setValue({ ...value, ...change });

  return (
    <form
      className="grid grid-cols-[minmax(0,1fr)] items-start gap-3 xl:grid-cols-[minmax(0,1fr)_24rem]"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        if (await attempt(() => saveWithImages({ seo: { [page]: value } }, (body) => api("settings/seo", "PATCH", body)), "Saved. The website is updated.")) reload();
        setBusy(false);
      }}
    >
      <div className="min-w-0 space-y-3">
        <section className={`${card} space-y-4`}>
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold">Google search text</h2>
              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${value.noindex ? "bg-amber-100 text-amber-800" : own ? "bg-purple-100 text-purple-800" : "bg-emerald-100 text-emerald-800"}`}>
                {value.noindex ? <EyeOff size={12} aria-hidden="true" /> : <CheckCircle2 size={12} aria-hidden="true" />}
                {value.noindex ? "Hidden from Google" : own ? "Your own text" : "Ready-made text"}
              </span>
            </div>
          </div>
          <div>
            <Field label="Headline">
              <input className={input} value={value.title} placeholder={ready.title} onChange={(e) => set({ title: e.target.value })} />
            </Field>
            <Length text={value.title} best={60} />
          </div>
          <div>
            <Field label="Description">
              <textarea className={input} rows={2} value={value.description} placeholder={defaults.description || ready.description} onChange={(e) => set({ description: e.target.value })} />
            </Field>
            <Length text={value.description} best={160} />
          </div>
          <div className="flex flex-wrap gap-2">
            {!own && (
              <button type="button" className={button} onClick={() => set({ title, description })}>
                <Wand2 size={15} aria-hidden="true" /> Use ready-made text
              </button>
            )}
            {own && (
              <button type="button" className={button} onClick={async () => (await ask("Clear your text and use the ready-made text?", "Clear")) && set({ title: "", description: "" })}>
                Reset to ready-made
              </button>
            )}
          </div>
          <Check label="Show this page on Google" checked={!value.noindex} onChange={(shown) => set({ noindex: !shown })} />
        </section>

        <details className={`${card} group`}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
            <span><span className="block text-base font-bold">Link sharing (WhatsApp, Facebook)</span><span className="text-xs text-gray-500">Optional. Empty uses the Google text.</span></span>
            <ChevronDown size={18} aria-hidden="true" className="shrink-0 transition group-open:rotate-180" />
          </summary>
          <div className="mt-4 space-y-4">
          <Field label="Photo">
            <ImageInput value={value.ogImage} onChange={(ogImage) => set({ ogImage })} />
          </Field>
          <Field label="Sharing headline">
            <input className={input} value={value.ogTitle} placeholder={title} onChange={(e) => set({ ogTitle: e.target.value })} />
          </Field>
          <Field label="Sharing description">
            <textarea className={input} rows={2} value={value.ogDescription} placeholder={description} onChange={(e) => set({ ogDescription: e.target.value })} />
          </Field>
          </div>
        </details>

        <button className={`${primary} w-full sm:w-auto`} disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
      </div>

      <aside className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 xl:sticky xl:top-20 xl:grid-cols-1">
        <div className={card}>
          <h2 className="mb-2 text-sm font-bold">Preview on Google</h2>
          <SearchPreview path={ready.path} title={title} description={description} />
        </div>
        <div className={card}>
          <h2 className="mb-2 text-sm font-bold">Preview on WhatsApp</h2>
          <div className="rounded-2xl bg-[#d9fdd3] p-2">
            <div className="overflow-hidden rounded-xl bg-white/70">
              {image && <img src={image.startsWith("http") ? thumb(image, 600) : `/${image.replace(/^\//, "")}`} alt="" className="aspect-[1.91/1] w-full object-cover" />}
              <div className="p-2.5">
                <p className="line-clamp-2 text-sm font-semibold text-gray-900">{value.ogTitle || title}</p>
                <p className="line-clamp-2 text-xs text-gray-600">{value.ogDescription || description}</p>
                <p className="mt-1 truncate text-[11px] text-gray-400">{SITE_URL.replace(/^https?:\/\//, "")}</p>
              </div>
            </div>
          </div>
                  </div>
      </aside>
    </form>
  );
}
