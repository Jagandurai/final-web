"use client";

import Select from "@/src/components/admin/Select";

import { useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, FolderPlus, Plus, Minus, X, Tag, Folder, Check } from "lucide-react";
import { api, attempt, input, Modal, portalRoot, primary } from "@/src/components/admin/ui";
import { categoryOptions, type Category } from "@/src/components/admin/parts";
import { SUGGESTED_DIMENSIONS } from "@/src/content/assistantVocabulary";
import { thumb } from "@/src/lib/shared";

export type TagRow = { id: string; name: string; slug: string; dimension?: string; categories?: string[] };
type Changes = { addCategories: string[]; removeCategories: string[]; addTags: string[]; removeTags: string[] };

const none: Changes = { addCategories: [], removeCategories: [], addTags: [], removeTags: [] };
const LINES = [
  ["addCategories", "Add category"],
  ["removeCategories", "Remove category"],
  ["addTags", "Add tag"],
  ["removeTags", "Remove tag"],
] as const;

/** Collects several changes for the selected photographs and applies them after a review. */
export default function BulkOrganise({
  ids,
  urls,
  categories,
  tags,
  onCreated,
  onApplied,
}: {
  ids: string[];
  /** Thumbnails of the selected photographs that have been shown on screen. */
  urls: string[];
  categories: Category[];
  tags: TagRow[];
  onCreated: () => void;
  onApplied: () => void;
}) {
  const [changes, setChanges] = useState<Changes>(none);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [create, setCreate] = useState({ kind: "tag", name: "", dimension: "", parent: "" });

  const categoryLabels = categoryOptions(categories);
  const tagLabels = tags.map((t) => ({ id: t.slug, label: t.name }));
  const options = (key: keyof Changes) => (key.endsWith("Tags") ? tagLabels : categoryLabels);
  const label = (key: keyof Changes, id: string) => options(key).find((o) => o.id === id)?.label ?? id;
  const chosen = LINES.flatMap(([key, verb]) => changes[key].map((id) => ({ key, verb, id })));

  const add = (key: keyof Changes, id: string) => {
    // Adding and removing the same thing cancel each other.
    const opposite = (key.startsWith("add") ? key.replace("add", "remove") : key.replace("remove", "add")) as keyof Changes;
    setChanges((c) => ({ ...c, [key]: [...new Set([...c[key], id])], [opposite]: c[opposite].filter((v) => v !== id) }));
  };
  const drop = (key: keyof Changes, id: string) => setChanges((c) => ({ ...c, [key]: c[key].filter((v) => v !== id) }));

  const createNew = async () => {
    const { kind, name, dimension, parent } = create;
    if (!name.trim() || (kind === "tag" && !parent)) return;
    await attempt(async () => {
      if (kind === "tag") {
        const tag = await api<TagRow>("tags", "POST", { name, dimension, category: parent });
        add("addTags", tag.slug);
      } else {
        const category = await api<{ id: string }>("categories", "POST", { name, dimension, parent: parent || null, published: true, enabled: true });
        add("addCategories", category.id);
      }
      setCreate({ ...create, name: "" });
      onCreated();
    }, `Created “${name.trim()}”`);
  };

  const apply = async () => {
    setBusy(true);
    const ok = await attempt(() => api("images/bulk", "POST", { ids, action: "organise", ...changes }), "Changes applied. You can undo them below.");
    setBusy(false);
    if (ok) {
      setChanges(none);
      setReview(false);
      onApplied();
    }
  };

  const sel = (add: boolean) => `${input} !w-full !pr-8 ${add ? "!border-emerald-200 !bg-emerald-50/60" : "!border-rose-200 !bg-rose-50/60"}`;
  return (
    <div className="w-full space-y-3">
      <div className="grid grid-cols-1 gap-2 min-[480px]:grid-cols-2 lg:grid-cols-4">
        {LINES.map(([key, verb]) => {
          const adding = key.startsWith("add");
          const Icon = key.endsWith("Tags") ? Tag : Folder;
          return (
            <label key={key} className="block">
              <span className={`mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide ${adding ? "text-emerald-700" : "text-rose-600"}`}>
                {adding ? <Plus size={12} aria-hidden="true" /> : <Minus size={12} aria-hidden="true" />}
                <Icon size={12} aria-hidden="true" />
                {verb}
              </span>
              <Select className={sel(adding)} aria-label={verb} value="" onChange={(e) => e.target.value && add(key, e.target.value)}>
                <option value="">Choose…</option>
                {options(key).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </Select>
            </label>
          );
        })}
      </div>

      <details className="group rounded-xl border border-[#eadcf5] bg-[#faf6fd]">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm font-semibold text-[#6a1b9a] [&::-webkit-details-marker]:hidden">
          <FolderPlus size={16} aria-hidden="true" />
          Create a new tag or category
          <ChevronDown size={16} aria-hidden="true" className="ml-auto transition group-open:rotate-180" />
        </summary>
        <div className="grid gap-2 border-t border-[#eadcf5] p-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select className={`${input} !w-full`} aria-label="What to create" value={create.kind} onChange={(e) => setCreate({ ...create, kind: e.target.value })}>
            <option value="tag">Tag</option>
            <option value="category">Category</option>
          </Select>
          <input className={`${input} !w-full sm:col-span-1 lg:col-span-1`} aria-label="Name" placeholder="Name" value={create.name} onChange={(e) => setCreate({ ...create, name: e.target.value })} />
          <Select className={`${input} !w-full`} aria-label="Assistant question" value={create.dimension} onChange={(e) => setCreate({ ...create, dimension: e.target.value })}>
            <option value="">Not used by the assistant</option>
            {SUGGESTED_DIMENSIONS.map((s) => <option key={s.dimension} value={s.dimension}>{s.label}</option>)}
          </Select>
          <Select className={`${input} !w-full`} aria-label={create.kind === "tag" ? "Category for the tag" : "Inside"} value={create.parent} onChange={(e) => setCreate({ ...create, parent: e.target.value })}>
            <option value="">{create.kind === "tag" ? "Choose category…" : "Top level"}</option>
            {categoryLabels.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </Select>
          <button type="button" className={`${primary} !w-full sm:col-span-2 lg:col-span-4`} disabled={!create.name.trim() || (create.kind === "tag" && !create.parent)} onClick={createNew}><Plus size={16} aria-hidden="true" />Create and add</button>
        </div>
      </details>

      {chosen.length > 0 && (
        <div className="rounded-xl border border-[#eadcf5] bg-white p-3">
          <p className="mb-2 text-xs font-semibold text-gray-500">Pending changes</p>
          <div className="flex flex-wrap gap-2">
            {chosen.map(({ key, verb, id }) => {
              const adding = verb.startsWith("Add");
              return (
                <button key={key + id} type="button" onClick={() => drop(key, id)} aria-label={`Cancel: ${verb} ${label(key, id)}`} className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${adding ? "bg-emerald-50 text-emerald-800 hover:bg-emerald-100" : "bg-rose-50 text-rose-700 hover:bg-rose-100"}`}>
                  {adding ? <Plus size={13} aria-hidden="true" /> : <Minus size={13} aria-hidden="true" />}
                  <span className="truncate">{label(key, id)}</span>
                  <X size={13} aria-hidden="true" className="shrink-0 opacity-60" />
                </button>
              );
            })}
          </div>
          <button type="button" className={`${primary} mt-3 !w-full sm:!w-auto`} onClick={() => setReview(true)}><Check size={16} aria-hidden="true" />Review changes</button>
        </div>
      )}
      {/* Outside the sticky toolbar, or the phone navigation covers the dialog. */}
      {review && createPortal(
        <Modal title="Review before applying" onClose={() => setReview(false)}>
          <p className="mb-2 text-sm font-semibold">{ids.length} photograph{ids.length > 1 ? "s" : ""} will change:</p>
          <ul className="mb-3 list-disc pl-5 text-sm">
            {chosen.map(({ key, verb, id }) => <li key={key + id}>{verb}: <strong>{label(key, id)}</strong></li>)}
          </ul>
          <p className="mb-3 text-xs text-gray-500">Other categories, tags, titles and favourites stay as they are.</p>
          <div className="mb-4 grid grid-cols-4 gap-2 sm:grid-cols-6">
            {urls.slice(0, 60).map((url) => <img key={url} src={thumb(url, 200)} alt="" loading="lazy" className="aspect-square w-full rounded-lg object-cover" />)}
          </div>
          {ids.length > Math.min(urls.length, 60) && <p className="mb-3 text-xs text-gray-500">…and {ids.length - Math.min(urls.length, 60)} more not shown here.</p>}
          <button type="button" className={`${primary} w-full`} disabled={busy} onClick={apply}>Apply changes</button>
        </Modal>,
        portalRoot(),
      )}
    </div>
  );
}
