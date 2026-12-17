"use client";

import Select from "@/src/components/admin/Select";

import { useState } from "react";
import { Search } from "lucide-react";
import { api, attempt, button, FilterToggle, input, State, useApi } from "@/src/components/admin/ui";
import { categoryOptions, tagOptions, type Category, type Tag } from "@/src/components/admin/parts";
import { refCode, thumb } from "@/src/lib/shared";

export type PickedImage = { id: string; image_url: string };
type Image = PickedImage;

/**
 * Searchable gallery. Filters by text or reference, category (including sub-categories) and tag.
 * `onToggleMany` enables "select this page" and "select all matching".
 */
export default function Picker({
  chosen,
  onToggle,
  onToggleMany,
}: {
  chosen: string[];
  onToggle: (image: Image) => void;
  onToggleMany?: (images: Image[], add: boolean) => void;
}) {
  const [q, setQ] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [category, setCategory] = useState("");
  const [tag, setTag] = useState("");
  const [page, setPage] = useState(1);
  const categories = useApi<Category[]>("categories").data ?? [];
  const tags = useApi<Tag[]>("tags").data ?? [];
  const filters = { q, category, tag, status: "published" };
  const { data, loading } = useApi<{ images: Image[]; pages: number; total: number }>(
    `images?${new URLSearchParams({ ...filters, page: String(page), limit: "24" })}`,
  );
  const visible = data?.images ?? [];
  const allOnPage = visible.length > 0 && visible.every((i) => chosen.includes(i.id));
  const change = (set: (v: string) => void) => (e: { target: { value: string } }) => { set(e.target.value); setPage(1); };

  const selectAllMatching = async () => {
    await attempt(async () => {
      const { ids } = await api<{ ids: string[] }>(`images?${new URLSearchParams({ ...filters, idsOnly: "1" })}`);
      onToggleMany?.(ids.map((id) => ({ id, image_url: "" })), true);
    });
  };

  return (
    <div>
      <div className="mb-2 space-y-2">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8e44ad]" />
            <input className={`${input} !pl-10`} placeholder="Search or reference" aria-label="Search images" value={q} onChange={change(setQ)} />
          </div>
          <FilterToggle open={showFilters} onClick={() => setShowFilters((v) => !v)} active={[category, tag].filter(Boolean).length} controls="picker-filters" />
        </div>
        <div id="picker-filters" className={`grid-cols-2 gap-2 ${showFilters ? "grid" : "hidden"}`}>
        <Select className={input} aria-label="Category" value={category} onChange={change(setCategory)}>
          <option value="">All categories and sub-categories</option>
          {categoryOptions(categories).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </Select>
        <Select className={input} aria-label="Tag" value={tag} onChange={change(setTag)}>
          <option value="">All tags</option>
          {tagOptions(tags).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </Select>
        </div>
      </div>
      {onToggleMany && (
        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
          <button type="button" className={button} disabled={!visible.length} onClick={() => onToggleMany(visible, !allOnPage)}>
            {allOnPage ? "Deselect this page" : "Select this page"}
          </button>
          <button type="button" className={button} disabled={!data?.total} onClick={selectAllMatching}>Select all {data?.total ?? 0} matching</button>
          <span className="text-gray-500">{chosen.length} selected</span>
        </div>
      )}
      <div className="grid max-h-96 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4 md:grid-cols-6">
        {visible.map((image) => (
          <button key={image.id} type="button" aria-pressed={chosen.includes(image.id)} onClick={() => onToggle(image)} className={`relative overflow-hidden rounded-lg border-4 ${chosen.includes(image.id) ? "border-purple-600" : "border-transparent"}`}>
            <img src={thumb(image.image_url, 200)} alt={refCode(image.id)} loading="lazy" className="aspect-square w-full object-cover" />
            {chosen.includes(image.id) && <span className="absolute right-1 top-1 rounded-full bg-purple-700 px-1.5 text-[10px] font-bold text-white">✓</span>}
          </button>
        ))}
      </div>
      <State loading={loading && !data} empty={data && !visible.length && "No photographs match these filters."} />
      {data && data.pages > 1 && (
        <div className="mt-2 flex items-center justify-center gap-2 text-xs">
          <button type="button" className={button} disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Newer</button>
          {page} / {data.pages}
          <button type="button" className={button} disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Older ›</button>
        </div>
      )}
    </div>
  );
}
