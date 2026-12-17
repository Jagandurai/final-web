"use client";

import Select from "@/src/components/admin/Select";
import { toast } from "react-toastify";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  api, attempt, button, card, danger, FilterToggle, input, Modal, State, Tabs, useApi, ask } from "@/src/components/admin/ui";
import { ArrowDown, ArrowUp, Redo2, Undo2, Eye, EyeOff, LayoutGrid, List, Maximize2, Search, SlidersHorizontal, Tag as TagIcon, Pencil, RotateCcw, Square, Trash2, X as Close } from "lucide-react";
import { Banner } from "@/src/components/admin/charts";
import { BulkMetadata } from "@/src/components/admin/AiMetadata";
import BulkOrganise, { type TagRow } from "@/src/components/admin/BulkOrganise";
import { SUGGESTED_DIMENSIONS } from "@/src/content/assistantVocabulary";
import AlbumsTab from "@/src/components/admin/AlbumsTab";
import TransformationsTab from "@/src/components/admin/TransformationsTab";
import { categoryOptions, tagsFor, type Category } from "@/src/components/admin/parts";
import PhotoViewer from "@/src/components/admin/PhotoViewer";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check as Tick } from "lucide-react";
import { refCode, thumb } from "@/src/lib/shared";

// The same pin the public gallery shows.
const PIN_ICON = "https://img.icons8.com/?size=100&id=2EuI26KqYJ6b&format=png&color=000000";

type Image = {
  id: string;
  image_url: string;
  title?: string;
  description?: string;
  alt?: string;
  categories?: string[];
  tags?: string[];
  published?: boolean;
  isFeatured?: boolean;
  isPinned?: boolean;
  deletedAt?: string | null;
};
type Listing = { images: Image[]; total: number; pages: number };

export default function GalleryManagement() {
  const [tab, setTab] = useState("Images");
  const [view, setView] = useState("grid");
  const [sheet, setSheet] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({ q: "", category: "", tag: "", missing: "", status: "", sort: "newest" });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  useEffect(() => { if (selected.size === 0) setSheet(false); }, [selected]);
  const router = useRouter();
  // The list comes back as it was left after visiting a form.
  const restored = useRef(false);
  const dragged = useRef<number | null>(null);
  const deleted = tab === "Recycle bin";

  const query = useMemo(
    () => new URLSearchParams({ ...filters, status: deleted ? "deleted" : filters.status }).toString(),
    [filters, deleted],
  );
  const { data, error, loading, reload, setData } = useApi<Listing>(`images?${query}&page=${page}`);
    const categoryList = useApi<Category[]>("categories");
  const tagList = useApi<TagRow[]>("tags");
  const lastChange = useApi<{ id: string; count: number } | null>("images/undo");
  const lastUndone = useApi<{ id: string; count: number } | null>("images/redo");
  const reloadChange = lastChange.reload;
  const reloadUndone = lastUndone.reload;
  const refreshHistory = useCallback(() => { reloadChange(); reloadUndone(); }, [reloadChange, reloadUndone]);
  // Keep the Undo and Redo numbers current without a page refresh: whenever the photo list reloads,
  // when the tab is focused again, and every 15 seconds (another admin may have made a change).
  useEffect(() => { refreshHistory(); }, [data, refreshHistory]);
  useEffect(() => {
    const refresh = () => document.visibilityState === "visible" && refreshHistory();
    const timer = setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [refreshHistory]);
  const images = data?.images ?? [];
  const categories = categoryList.data ?? [];
  const tags = tagList.data ?? [];
  // Photographs just uploaded, opened for review of AI suggestions.
  const [review, setReview] = useState<string[]>([]);
  useEffect(() => {
    try {
      const ids = JSON.parse(sessionStorage.getItem("ll_review_ids") ?? "[]");
      sessionStorage.removeItem("ll_review_ids");
      if (Array.isArray(ids) && ids.length) setReview(ids);
    } catch {}
  }, []);
  const [large, setLarge] = useState<number | null>(null);
  const [tagging, setTagging] = useState(false);
  const edited = useRef(false);
  const open = (index: number, withTags = false) => { setTagging(withTags); setLarge(index); };

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("tab");
    if (wanted) setTab(wanted);
    try {
      const last = JSON.parse(sessionStorage.getItem("ll_admin_gallery") ?? "null");
      if (last) {
        setFilters(last.filters);
        setPage(last.page);
        setView(last.view);
      }
    } catch {}
    // A link from the assistant's readiness list opens the matching photographs.
    const asked = new URLSearchParams(window.location.search);
    const linked = ["category", "tag", "missing"].filter((key) => asked.has(key));
    if (linked.length) {
      setFilters({ q: "", category: "", tag: "", missing: "", status: "", sort: "newest", ...Object.fromEntries(linked.map((key) => [key, asked.get(key)!])) });
      setPage(1);
    }
    restored.current = true;
  }, []);
  useEffect(() => {
    if (restored.current) sessionStorage.setItem("ll_admin_gallery", JSON.stringify({ filters, page, view }));
  }, [filters, page, view]);

  const change = (next: Partial<typeof filters>) => {
    setFilters({ ...filters, ...next });
    setPage(1);
    setSelected(new Set());
  };
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  };
  const bulk = async (action: string, value?: string, confirm?: string) => {
    if (confirm && !(await ask(confirm))) return;
    const ids = [...selected];
    const ok = await attempt(() => api("images/bulk", "POST", { ids, action, value }), action === "delete" ? undefined : "Done");
    if (ok) {
      setSelected(new Set());
      reload();
      // A deletion only moves photographs to the recycle bin, so it can be taken back straight away.
      if (action === "delete") {
        toast.success(
          ({ closeToast }) => (
            <span className="flex items-center gap-3">
              Moved {ids.length} photograph{ids.length === 1 ? "" : "s"} to the recycle bin
              <button type="button" className="rounded-lg bg-[#f3e8fb] px-3 py-1 text-sm font-bold text-[#4a1063]" onClick={async () => { closeToast?.(); if (await attempt(() => api("images/bulk", "POST", { ids, action: "restore" }), "Restored")) reload(); }}>Undo</button>
            </span>
          ),
          { autoClose: 10000 },
        );
      }
    }
  };
  const selectAll = () => attempt(async () => setSelected(new Set((await api<{ ids: string[] }>(`images?${query}&idsOnly=1`)).ids)));

  const move = async (from: number, to: number) => {
    if (to < 0 || to >= images.length || from === to) return;
    const next = [...images];
    next.splice(to, 0, ...next.splice(from, 1));
    setData({ ...data!, images: next });
    // Order positions are global, so persist the whole custom sequence with this page rearranged.
    await attempt(async () => {
      const all = (await api<Listing>("images?sort=custom&limit=200&page=1"));
      const ids: string[] = all.images.map((i) => i.id);
      for (let p = 2; p <= all.pages; p++) ids.push(...(await api<Listing>(`images?sort=custom&limit=200&page=${p}`)).images.map((i) => i.id));
      const visible = new Set(next.map((i) => i.id));
      const slots = ids.flatMap((id, index) => (visible.has(id) ? [index] : []));
      next.forEach((image, i) => (ids[slots[i]] = image.id));
      await api("images/order", "PUT", { ids });
    }, "Order saved");
    reload();
  };
  const reorderable = filters.sort === "custom" && !deleted;
  const names = new Map(categories.map((c) => [c.id, c.name]));

  const badges = (image: Image) =>
    [image.published === false && "Draft", image.isFeatured && "Featured"].filter(Boolean).join(" · ");

  const activeFilters = [filters.category, filters.tag, filters.missing, filters.status, filters.sort !== "newest" ? filters.sort : ""].filter(Boolean).length;
  return (
    <>
      {review.length > 0 && <BulkMetadata key={review.join()} ids={review} initialOpen onClose={() => setReview([])} onApplied={() => { reload(); refreshHistory(); }} />}
      <Banner title="Gallery Management" text="Upload, organise and publish your photographs.">
        <Link className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-5 text-sm font-bold text-[#4a1063] shadow-md hover:bg-[#f6eefb]" href="/admin/gallery/upload">Upload images</Link>
      </Banner>
      <Tabs tabs={["Images", "Albums", "Before & After", "Recycle bin"]} active={tab} onChange={(t) => { setTab(t); setSelected(new Set()); setPage(1); }} />

      {tab === "Albums" && <AlbumsTab />}
      {tab === "Before & After" && <TransformationsTab />}
      {(tab === "Images" || deleted) && (
        <>
      <div className={`${card} mb-4 space-y-3`}>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8e44ad]" />
            <input className={`${input} !pl-10`} placeholder="Search title, tag or reference" aria-label="Search images" value={filters.q} onChange={(e) => change({ q: e.target.value })} />
          </div>
          <FilterToggle open={showFilters} onClick={() => setShowFilters((v) => !v)} active={activeFilters} controls="gallery-filters" />
        </div>
        <div id="gallery-filters" className={`grid-cols-2 gap-3 md:grid-cols-5 ${showFilters ? "grid" : "hidden"}`}>
        <Select className={input} aria-label="Category" value={filters.category} onChange={(e) => change({ category: e.target.value, tag: filters.tag === "none" ? "none" : "" })}>
          <option value="">All categories</option>
          <option value="none">Uncategorised</option>
          {categoryOptions(categories).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </Select>
        <Select className={input} aria-label="Tag" value={filters.tag} onChange={(e) => change({ tag: e.target.value })}>
          <option value="">All tags</option>
          <option value="none">Untagged</option>
          {tagsFor(tags, categories, filters.category && filters.category !== "none" ? [filters.category] : [], [filters.tag]).map((t) => <option key={t.id} value={t.slug}>{t.name}</option>)}
        </Select>
        <Select className={input} aria-label="Missing assistant information" value={filters.missing ?? ""} onChange={(e) => change({ missing: e.target.value })}>
          <option value="">Any completeness</option>
          <option value="any">Missing any assistant information</option>
          {SUGGESTED_DIMENSIONS.map((s) => <option key={s.dimension} value={s.dimension}>Missing {s.label.toLowerCase()}</option>)}
        </Select>
        {!deleted && (
          <Select className={input} aria-label="Status" value={filters.status} onChange={(e) => change({ status: e.target.value })}>
            <option value="">Any status</option>
            <option value="published">Published</option>
            <option value="draft">Unpublished</option>
          </Select>
        )}
        <Select className={input} aria-label="Sort" value={filters.sort} onChange={(e) => change({ sort: e.target.value })}>
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
          <option value="custom">Custom order</option>
        </Select>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="mr-auto rounded-full bg-[#eadcf5] px-3 py-1 font-semibold text-[#4a1063]">{data?.total ?? 0} images</span>
        <button type="button" className={button} onClick={() => setSelected(new Set([...selected, ...images.map((i) => i.id)]))}>Select page</button>
        <button type="button" className={button} onClick={selectAll}>Select all</button>
        <div role="group" aria-label="View" className="inline-flex rounded-xl border border-[#e4dcea] bg-white p-1 shadow-sm">
          {([["grid", "Grid view", LayoutGrid], ["large", "Large view", Square], ["list", "List view", List]] as const).map(([key, name, Icon]) => (
            <button key={key} type="button" title={name} aria-label={name} aria-pressed={view === key} onClick={() => setView(key)} className={`flex h-9 w-10 items-center justify-center rounded-lg transition ${view === key ? "bg-gradient-to-br from-[#7b1fa2] to-[#d81b60] text-white shadow" : "text-[#6a1b9a] hover:bg-[#f3e8fb]"}`}>
              <Icon size={17} aria-hidden="true" />
            </button>
          ))}
        </div>
        {!deleted && (lastChange.data || lastUndone.data) && (
          <div role="group" aria-label="Undo and redo bulk changes" className="inline-flex rounded-xl border border-[#e4dcea] bg-white p-1 shadow-sm">
            <button
              type="button"
              disabled={!lastChange.data}
              title={lastChange.data ? `Undo last bulk change (${lastChange.data.count} photo${lastChange.data.count === 1 ? "" : "s"})` : "Nothing to undo"}
              aria-label="Undo last bulk change"
              className="flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-[#6a1b9a] transition hover:bg-[#f3e8fb] disabled:opacity-35 disabled:hover:bg-transparent"
              onClick={async () => {
                const { id, count } = lastChange.data!;
                if (!(await ask(`Undo the last bulk change on ${count} photograph(s)?`, "Undo"))) return;
                if (await attempt(() => api(`images/undo/${id}`, "POST", {}), "Undone")) { reload(); refreshHistory(); }
              }}
            >
              <Undo2 size={17} aria-hidden="true" />Undo
              {lastChange.data && <span className="rounded-full bg-[#eadcf5] px-1.5 text-[11px] font-bold text-[#4a1063]">{lastChange.data.count}</span>}
            </button>
            <span aria-hidden="true" className="mx-1 my-1.5 w-px bg-[#e4dcea]" />
            <button
              type="button"
              disabled={!lastUndone.data}
              title={lastUndone.data ? `Redo (${lastUndone.data.count} photo${lastUndone.data.count === 1 ? "" : "s"})` : "Nothing to redo"}
              aria-label="Redo the change you undid"
              className="flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-[#6a1b9a] transition hover:bg-[#f3e8fb] disabled:opacity-35 disabled:hover:bg-transparent"
              onClick={async () => {
                const { id, count } = lastUndone.data!;
                if (!(await ask(`Redo the change on ${count} photograph(s)?`, "Redo"))) return;
                if (await attempt(() => api(`images/redo/${id}`, "POST", {}), "Redone")) { reload(); refreshHistory(); }
              }}
            >
              <Redo2 size={17} aria-hidden="true" />Redo
              {lastUndone.data && <span className="rounded-full bg-[#eadcf5] px-1.5 text-[11px] font-bold text-[#4a1063]">{lastUndone.data.count}</span>}
            </button>
          </div>
        )}
        {reorderable && <span className="text-xs text-gray-500">Drag images or use ↑ ↓. Turn off “Shuffle” in Settings to show this order to customers.</span>}
      </div>

      {selected.size > 0 && (
        <div className="sticky top-14 z-30 mb-3 flex items-center gap-2 rounded-2xl border border-[#d9c3ea] bg-white p-2 pl-3 shadow-xl shadow-purple-900/10 lg:top-[4.5rem]">
          <span className="flex h-9 min-w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#7b1fa2] to-[#d81b60] px-2 text-sm font-extrabold text-white">{selected.size}</span>
          <p className="min-w-0 flex-1 truncate text-sm font-bold text-[#2b0a3d]">selected</p>
          {deleted ? (
            <>
              <button type="button" className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-50 px-3 text-sm font-semibold text-emerald-700 active:scale-95" onClick={() => bulk("restore")}><RotateCcw size={16} aria-hidden="true" /><span className="hidden min-[400px]:inline">Restore</span></button>
              <button type="button" className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-50 px-3 text-sm font-semibold text-rose-600 active:scale-95" aria-label="Delete forever" onClick={() => bulk("purge", undefined, `Permanently delete ${selected.size} image(s)? This cannot be undone.`)}><Trash2 size={16} aria-hidden="true" /><span className="hidden min-[400px]:inline">Delete forever</span></button>
            </>
          ) : (
            <button type="button" className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#7b1fa2] to-[#d81b60] px-4 text-sm font-bold text-white shadow-md active:scale-95" onClick={() => setSheet(true)}><SlidersHorizontal size={16} aria-hidden="true" />Edit</button>
          )}
          <button type="button" className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-100 text-gray-700 transition hover:bg-gray-200 active:scale-95" onClick={() => { setSelected(new Set()); setSheet(false); }} aria-label="Clear selection" title="Clear selection"><Close size={18} aria-hidden="true" /></button>
        </div>
      )}

      {sheet && selected.size > 0 && !deleted && (
        <Modal title={`Edit ${selected.size} selected photograph${selected.size === 1 ? "" : "s"}`} onClose={() => setSheet(false)}>
          <div className="space-y-4 pb-3">
            <BulkOrganise
              ids={[...selected]}
              categories={categories}
              tags={tags}
              onCreated={() => {
                categoryList.reload();
                tagList.reload();
              }}
              onApplied={() => {
                setSelected(new Set());
                setSheet(false);
                reload();
                refreshHistory();
              }}
            />
            <div className="grid grid-cols-3 gap-2 border-t border-[#f1e8f7] pt-4">
              <div className="col-span-3"><BulkMetadata ids={[...selected]} onApplied={() => { setSelected(new Set()); setSheet(false); reload(); refreshHistory(); }} /></div>
              <button type="button" className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold transition active:scale-95 bg-emerald-50 text-emerald-700 hover:bg-emerald-100`} onClick={() => bulk("publish")}><Eye size={16} aria-hidden="true" />Publish</button>
              <button type="button" className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold transition active:scale-95 bg-amber-50 text-amber-800 hover:bg-amber-100`} onClick={() => bulk("unpublish")}><EyeOff size={16} aria-hidden="true" />Unpublish</button>
              <button type="button" className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold transition active:scale-95 bg-rose-50 text-rose-600 hover:bg-rose-100`} onClick={() => bulk("delete", undefined, `Move ${selected.size} image(s) to the recycle bin?`)}><Trash2 size={16} aria-hidden="true" />Delete</button>
            </div>
          </div>
        </Modal>
      )}

      <State loading={loading && !data} error={error} empty={!loading && !images.length && (deleted ? "The recycle bin is empty." : "No images match.")} />
      <div className={view === "grid" ? "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" : view === "large" ? "grid gap-4 sm:grid-cols-2 xl:grid-cols-3" : "grid grid-cols-1 gap-3 md:grid-cols-2"}>
        {images.map((image, index) => view === "list" ? (
          <div
            key={image.id}
            draggable={reorderable}
            onDragStart={() => (dragged.current = index)}
            onDragOver={(e) => reorderable && e.preventDefault()}
            onDrop={() => dragged.current !== null && move(dragged.current, index)}
            className={`flex min-w-0 items-center gap-2 rounded-2xl border-2 bg-white p-2 shadow-sm transition hover:shadow-md sm:gap-3 sm:p-3 ${selected.has(image.id) ? "border-purple-600 bg-[#fcf8ff]" : "border-[#ece6f1]"}`}
          >
            <button type="button" aria-pressed={selected.has(image.id)} onClick={() => toggle(image.id)} aria-label={`Select ${refCode(image.id)}`} className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition ${selected.has(image.id) ? "border-purple-700 bg-purple-700 text-white" : "border-[#d9c3ea] bg-white text-transparent hover:text-[#d9c3ea]"}`}>
              <Tick size={16} aria-hidden="true" />
            </button>
            <button type="button" className="relative shrink-0" onClick={() => (deleted ? toggle(image.id) : router.push(`/admin/gallery/${image.id}`))}>
              <img src={thumb(image.image_url, 200)} alt={image.alt || image.title || refCode(image.id)} loading="lazy" className="h-14 w-14 rounded-xl object-cover sm:h-16 sm:w-16" />
              {image.isPinned && <span role="img" aria-label="Pinned" title="Pinned" className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-white shadow"><img src={PIN_ICON} alt="" className="h-3 w-3" /></span>}
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[#2b0a3d]">{image.title || refCode(image.id)}</p>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                <span className="max-w-full truncate rounded-md bg-[#f3e8fb] px-1.5 py-0.5 text-[#4a1063]">{(image.categories ?? []).map((c) => names.get(c)).filter(Boolean).join(", ") || "Uncategorised"}</span>
                <span className="max-w-full truncate rounded-md bg-gray-100 px-1.5 py-0.5 text-gray-600">{(image.tags ?? []).map((t) => tags.find((x) => x.slug === t)?.name ?? t).join(", ") || "Untagged"}</span>
                {badges(image) && <span className="max-w-full truncate rounded-md bg-amber-50 px-1.5 py-0.5 text-amber-800">{badges(image)}</span>}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {reorderable && (
                <span className="hidden gap-1 sm:flex">
                  <button type="button" className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#f3e8fb] text-[#4a1063] hover:bg-[#e6d0f5]" aria-label="Move earlier" title="Move earlier" onClick={() => move(index, index - 1)}><ArrowUp size={15} aria-hidden="true" /></button>
                  <button type="button" className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#f3e8fb] text-[#4a1063] hover:bg-[#e6d0f5]" aria-label="Move later" title="Move later" onClick={() => move(index, index + 1)}><ArrowDown size={15} aria-hidden="true" /></button>
                </span>
              )}
              <button type="button" className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#f3e8fb] text-[#4a1063] transition hover:bg-[#e6d0f5]" aria-label={`Enlarge ${refCode(image.id)}`} title="Enlarge" onClick={() => open(index)}><Maximize2 size={15} aria-hidden="true" /></button>
              {!deleted && <button type="button" className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#f3e8fb] text-[#4a1063] transition hover:bg-[#e6d0f5]" aria-label={`Tags for ${refCode(image.id)}`} title="Tags" onClick={() => open(index, true)}><TagIcon size={15} aria-hidden="true" /></button>}
              {!deleted && <Link className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#f3e8fb] text-[#4a1063] transition hover:bg-[#e6d0f5]" aria-label={`Edit ${refCode(image.id)}`} title="Edit" href={`/admin/gallery/${image.id}`}><Pencil size={15} aria-hidden="true" /></Link>}
            </div>
          </div>
        ) : (
          <div
            key={image.id}
            draggable={reorderable}
            onDragStart={() => (dragged.current = index)}
            onDragOver={(e) => reorderable && e.preventDefault()}
            onDrop={() => dragged.current !== null && move(dragged.current, index)}
            className={`relative overflow-hidden rounded-2xl border-2 bg-white shadow-sm transition hover:shadow-lg ${selected.has(image.id) ? "border-purple-600" : "border-[#ece6f1]"} `}
          >
            <button type="button" aria-pressed={selected.has(image.id)} onClick={() => toggle(image.id)} aria-label={`Select ${refCode(image.id)}`} className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-white shadow-md transition ${selected.has(image.id) ? "bg-purple-700 text-white" : "bg-black/35 text-white/70"} ${view !== "list" ? "absolute left-2 top-2 z-10" : ""}`}>
              <Tick size={18} aria-hidden="true" />
            </button>
            <button type="button" className={view !== "list" ? "block w-full" : "shrink-0"} onClick={() => (deleted ? toggle(image.id) : router.push(`/admin/gallery/${image.id}`))}>
              <img src={thumb(image.image_url, view === "large" ? 900 : 400)} alt={image.alt || image.title || refCode(image.id)} loading="lazy" className={view !== "list" ? "aspect-[3/4] w-full object-cover" : "h-16 w-16 rounded-lg object-cover"} />
            </button>
            {image.isPinned && <span role="img" aria-label="Pinned" title="Pinned" className="pointer-events-none absolute right-2 top-2 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-md"><img src={PIN_ICON} alt="" className="h-5 w-5" /></span>}
            <div className="min-w-0 flex-1 p-3 text-xs">
              <p className="truncate font-semibold">{image.title || refCode(image.id)}</p>
              <p className="truncate text-gray-500">{(image.categories ?? []).map((c) => names.get(c)).filter(Boolean).join(", ") || "Uncategorised"}</p>
              <p className="truncate text-gray-500">{(image.tags ?? []).map((t) => tags.find((x) => x.slug === t)?.name ?? t).join(", ") || "Untagged"}</p>
              <p className="truncate text-purple-700">{badges(image)}</p>
              <div className="flex flex-wrap gap-x-4">
                <button type="button" className="min-h-11 font-semibold text-purple-800 underline sm:min-h-8" onClick={() => open(index)}>Enlarge</button>
                {!deleted && <button type="button" className="inline-flex min-h-11 items-center gap-1 font-semibold text-purple-800 underline sm:min-h-8" onClick={() => open(index, true)}><TagIcon size={13} aria-hidden="true" />Tags</button>}
              </div>
            </div>
            {reorderable && (
              <div className={`flex gap-1 ${view !== "list" ? "px-2 pb-2" : ""}`}>
                <button type="button" className={button} aria-label="Move earlier" onClick={() => move(index, index - 1)}>↑</button>
                <button type="button" className={button} aria-label="Move later" onClick={() => move(index, index + 1)}>↓</button>
              </div>
            )}
          </div>
        ))}
      </div>

      {data && data.pages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-3 text-sm">
          <button type="button" className={button} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page} of {data.pages}</span>
          <button type="button" className={button} disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}

      {large !== null && images[large] && (
        <PhotoViewer
          images={images}
          index={large}
          onIndex={setLarge}
          onClose={() => {
            setLarge(null);
            // Reload only now, so a filtered list does not change under the open photograph.
            if (edited.current) reload();
            edited.current = false;
          }}
          selected={selected.has(images[large].id)}
          onSelect={() => toggle(images[large].id)}
          categories={categories}
          tags={tags}
          tagging={tagging && !deleted}
          onChanged={(id, patch) => {
            edited.current = true;
            setData((current) => current && { ...current, images: current.images.map((i) => (i.id === id ? { ...i, ...patch } : i)) });
          }}
          onTagCreated={tagList.reload}
        />
      )}
        </>
      )}

    </>
  );
}
