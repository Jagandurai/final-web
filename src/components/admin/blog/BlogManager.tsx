"use client";

import DateInput from "@/src/components/DateInput";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronDown, Copy, MoreHorizontal, ExternalLink, EyeOff, FilePlus2, MessageCircle, Pencil, Search, Send, Trash2 } from "lucide-react";
import { Banner } from "../charts";
import { api, ask, attempt, button, card, Check, danger, Field, input, primary, State, useApi } from "../ui";
import { STATUS_STYLE, copy, dateText } from "./helpers";
import { BLOG_CATEGORIES, STATUSES } from "@/src/lib/blog";
import { thumb, whatsappLink } from "@/src/lib/shared";

type Post = {
  id: string; title: string; slug: string; category: string; status: string; effectiveStatus: string; cover: string; updatedAt: string;
  publishAt: string | null; publishedAt: string | null; seoDone: number; seoTotal: number; hasChanges: boolean; url: string; live: boolean;
};
type Settings = { enabled: boolean; showInNav: boolean; gbpUrl: string; serviceAreas: string[] };

function SettingsCard({ settings, reload }: { settings: Settings; reload: () => void }) {
  const [value, setValue] = useState(settings);
  const [busy, setBusy] = useState(false);
  const [areas, setAreas] = useState(settings.serviceAreas.join(", "));
  useEffect(() => { setValue(settings); setAreas(settings.serviceAreas.join(", ")); }, [settings]);
  const changed = JSON.stringify({ ...value, serviceAreas: areas.split(",").map((s) => s.trim()).filter(Boolean) }) !== JSON.stringify(settings);

  const save = async () => {
    if (settings.enabled && !value.enabled && !(await ask("Switch the whole Blog off? Every blog page will disappear from your website and from the sitemap. Google may already know these pages, so removing them can affect your search visibility. Your blogs stay saved.", "Switch off"))) return;
    setBusy(true);
    if (await attempt(() => api("blog/settings", "PATCH", { ...value, serviceAreas: areas.split(",").map((s) => s.trim()).filter(Boolean) }), "Blog settings saved.")) reload();
    setBusy(false);
  };

  return (
    <details className={`${card} group`} aria-label="Blog settings">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-base font-bold [&::-webkit-details-marker]:hidden">
        <span>Blog settings <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-semibold ${value.enabled ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{value.enabled ? "On" : "Off"}</span></span>
        <ChevronDown size={18} aria-hidden="true" className="transition group-open:rotate-180" />
      </summary>
      <div className="mt-3 space-y-3">
      <Check label="Enable Blog" checked={value.enabled} onChange={(enabled) => setValue({ ...value, enabled })} />
      <Check label="Show Blog in website menu" checked={value.showInNav} onChange={(showInNav) => setValue({ ...value, showInNav })} />
      {value.enabled && !value.showInNav && <p className="text-xs text-gray-500">Published blogs can still be opened by their link, even though the menu does not show Blog.</p>}
      {!value.enabled && <p className="text-xs text-amber-700">While the Blog is off, the blog page and every article return &quot;not found&quot; and leave the sitemap. Nothing is deleted.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Google Business Profile link" hint="Optional.">
          <input className={input} value={value.gbpUrl} placeholder="https://" onChange={(e) => setValue({ ...value, gbpUrl: e.target.value })} />
        </Field>
        <Field label="Areas you really serve" hint="Separate places with commas.">
          <input className={input} value={areas} onChange={(e) => setAreas(e.target.value)} />
        </Field>
      </div>
      <button type="button" className={`${primary} w-full sm:w-auto`} onClick={save} disabled={busy || !changed}>{busy ? "Saving…" : "Save blog settings"}</button>
      </div>
    </details>
  );
}

export default function BlogManager() {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [tick, setTick] = useState(0);
  const [debounced, setDebounced] = useState("");
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 300); return () => clearTimeout(t); }, [q]);
  const query = useMemo(() => new URLSearchParams(Object.entries({ q: debounced, category, status, from, to }).filter(([, v]) => v)).toString(), [debounced, category, status, from, to]);
  const posts = useApi<Post[]>(`blog/posts?${query}${query ? "&" : ""}_=${tick}`);
  const settings = useApi<Settings>(`blog/settings?_=${tick}`);
  const reload = () => setTick((t) => t + 1);
  const [working, setWorking] = useState("");

  const run = async (id: string, action: () => Promise<unknown>, message: string) => {
    setWorking(id);
    if (await attempt(action, message)) reload();
    setWorking("");
  };

  return (
    <>
      <Link href="/admin/content" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-purple-800"><ArrowLeft size={15} aria-hidden="true" /> Website Content</Link>
      <Banner title="Blog Management" text="Write, check and publish helpful articles." />
      <div className="mt-3">{settings.data ? <SettingsCard settings={settings.data} reload={reload} /> : <State loading={settings.loading} error={settings.error} />}</div>

      <div className="mt-4 space-y-2">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Link href="/admin/content/blog/new" className={`${primary} !h-11 justify-center sm:shrink-0`}><FilePlus2 size={16} aria-hidden="true" /> Create Blog</Link>
          <div className="relative min-w-0 flex-1">
            <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input className={`${input} !pl-9`} placeholder="Search by title" aria-label="Search blogs by title" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        <details className="group rounded-xl border border-gray-200 bg-white px-3 py-2 sm:border-0 sm:bg-transparent sm:p-0">
          <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-purple-800 sm:hidden [&::-webkit-details-marker]:hidden">
            Filters{(category || status || from || to) ? " (on)" : ""} <ChevronDown size={16} aria-hidden="true" className="transition group-open:rotate-180" />
          </summary>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:mt-0 sm:flex sm:flex-wrap sm:items-end">
            <select className={`${input} sm:!w-auto`} aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All categories</option>
              {[...new Set([...BLOG_CATEGORIES, ...(posts.data ?? []).map((p) => p.category)])].filter(Boolean).map((c) => <option key={c}>{c}</option>)}
            </select>
            <select className={`${input} sm:!w-auto`} aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {STATUSES.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
            </select>
            <label className="text-xs text-gray-500">From <DateInput  className={`${input} sm:!w-auto`} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
            <label className="text-xs text-gray-500">To <DateInput  className={`${input} sm:!w-auto`} value={to} onChange={(e) => setTo(e.target.value)} /></label>
          </div>
        </details>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        {!posts.data ? <State loading={posts.loading} error={posts.error} /> : posts.data.length === 0 ? (
          <p className={`${card} text-center text-sm text-gray-500 lg:col-span-2`}>{query ? "No blogs match these filters." : "No blogs yet. Press Create Blog and type an idea to begin."}</p>
        ) : posts.data.map((p) => (
          <article key={p.id} className={`${card} flex gap-3`}>
            {p.cover ? <img src={thumb(p.cover, 320)} alt="" className="h-24 w-24 shrink-0 rounded-xl object-cover sm:h-28 sm:w-32" /> : <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl bg-[#f3eef7] text-center text-[10px] text-gray-400 sm:h-28 sm:w-32 sm:text-xs">No cover</div>}
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_STYLE[p.effectiveStatus]}`}>{p.effectiveStatus}</span>
                {p.status === "scheduled" && <span className="text-xs text-sky-800">{p.live ? "Went live" : "Goes live"} {dateText(p.publishAt)}</span>}
                {p.hasChanges && <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs font-semibold text-purple-800">Unpublished changes</span>}
              </div>
              <h3 className="line-clamp-2 break-words text-sm font-bold leading-snug text-gray-900 sm:text-base">{p.title}</h3>
              <p className="truncate text-xs text-gray-500">{p.category || "No category"} · {dateText(p.updatedAt)} · SEO {p.seoDone}/{p.seoTotal}</p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Link className={button} href={`/admin/content/blog/${p.id}`}><Pencil size={14} aria-hidden="true" /> Edit</Link>
                {(p.status === "published" || p.status === "scheduled") ? (
                  <button type="button" className={button} disabled={working === p.id} onClick={async () => (await ask("Unpublish this blog? It leaves the website but stays saved.", "Unpublish")) && run(p.id, () => api(`blog/posts/${p.id}/status`, "POST", { action: "unpublish" }), "Unpublished.")}><EyeOff size={14} aria-hidden="true" /> Unpublish</button>
                ) : (
                  <button type="button" className={button} disabled={working === p.id} onClick={async () => (await ask("Publish this blog now? It becomes visible on your website.", "Publish")) && run(p.id, () => api(`blog/posts/${p.id}/status`, "POST", { action: "publish", confirm: true }), "Published.")}><Send size={14} aria-hidden="true" /> Publish</button>
                )}
                <details className="relative">
                  <summary className={`${button} cursor-pointer list-none [&::-webkit-details-marker]:hidden`} aria-label="More actions"><MoreHorizontal size={16} aria-hidden="true" /></summary>
                  <div className="absolute left-0 z-20 mt-1 flex w-44 flex-col gap-1 rounded-xl border border-gray-200 bg-white p-2 shadow-lg sm:left-auto sm:right-0">
                    <Link className={button} href={`/admin/content/blog/${p.id}?step=6`}>Preview</Link>
                    <button type="button" className={button} disabled={working === p.id} onClick={() => run(p.id, () => api(`blog/posts/${p.id}/duplicate`, "POST", {}), "Duplicated as a new draft.")}><Copy size={14} aria-hidden="true" /> Duplicate</button>
                    {p.live && <button type="button" className={button} onClick={() => copy(p.url, "Blog link copied")}><Copy size={14} aria-hidden="true" /> Copy link</button>}
                    {p.live && <a className={button} href={whatsappLink(`${p.title}\n${p.url}`)} target="_blank" rel="noopener noreferrer"><MessageCircle size={14} aria-hidden="true" /> WhatsApp</a>}
                    {p.live && <a className={button} href={`/blog/${p.slug}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} aria-hidden="true" /> View</a>}
                    <button type="button" className={danger} disabled={working === p.id} onClick={async () => (await ask(`Delete “${p.title}”? The blog text is removed. Its photographs stay in your photo storage.`, "Delete")) && run(p.id, () => api(`blog/posts/${p.id}`, "DELETE"), "Blog deleted.")}><Trash2 size={14} aria-hidden="true" /> Delete</button>
                  </div>
                </details>
              </div>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
