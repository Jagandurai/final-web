"use client";

import Select from "@/src/components/admin/Select";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { api, attempt, button, input, Modal, primary, useApi } from "@/src/components/admin/ui";
import { categoryOptions, tagsFor, type Category } from "@/src/components/admin/parts";
import type { TagRow } from "@/src/components/admin/BulkOrganise";
import { preload } from "@/src/lib/imagePreload";
import { refCode, thumb } from "@/src/lib/shared";

export type ViewerImage = { id: string; image_url: string; title?: string; alt?: string; categories?: string[]; tags?: string[] };
type Patch = { tags?: string[]; categories?: string[] };

const full = (image: ViewerImage) => thumb(image.image_url, 1200);
const SWIPE = 50;

const chip = (on: boolean) =>
  `inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition active:scale-95 sm:min-h-9 ${on ? "border-transparent bg-gradient-to-r from-[#7b1fa2] to-[#d81b60] text-white shadow" : "border-[#e4dcea] bg-white text-gray-700 hover:border-purple-300"}`;

function Chips({ title, items, isOn, onToggle }: { title: string; items: { id: string; label: string }[]; isOn: (id: string) => boolean; onToggle: (id: string) => void }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-gray-500">{title}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => (
          <button key={item.id} type="button" aria-pressed={isOn(item.id)} className={chip(isOn(item.id))} onClick={() => onToggle(item.id)}>
            {isOn(item.id) && <Check size={14} aria-hidden="true" />}
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Tags and subcategories for one photograph; every tap is saved at once. */
function TagPanel({ image, categories, tags, onSave, onCreated }: { image: ViewerImage; categories: Category[]; tags: TagRow[]; onSave: (patch: Patch) => void; onCreated: () => void }) {
  const [name, setName] = useState("");
  const own = image.categories ?? [];
  const chosen = image.tags ?? [];
  const byId = new Map(categories.map((c) => [c.id, c]));
  const topOf = (id: string) => {
    let current = byId.get(id);
    for (let i = 0; current?.parent && i < categories.length; i++) current = byId.get(current.parent);
    return current;
  };
  const tops = [...new Set(own.flatMap((id) => topOf(id)?.id ?? []))];
  const label = tops.map((id) => byId.get(id)?.name).join(" & ");
  const subs = categories.filter((c) => c.parent && tops.includes(topOf(c.id)?.id ?? ""));

  // Tags of this photograph's categories come first; the set of picked ones is fixed while it is open.
  const [picked] = useState(chosen);
  // Only this category's tags, plus any already picked. An uncategorised photograph offers them all.
  const shown = own.length ? tagsFor(tags, categories, own, picked).filter((t) => t.categories?.length || picked.includes(t.slug)) : tags;
  // A new tag goes under the photograph's category, or one chosen here.
  const [pickedCategory, setPickedCategory] = useState("");
  const target = pickedCategory || own[0] || "";

  const flip = (list: string[], value: string) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  const items = (rows: TagRow[]) => rows.map((t) => ({ id: t.slug, label: t.name }));
  const toggleTag = (slug: string) => onSave({ tags: flip(chosen, slug) });

  const create = async () => {
    const wanted = name.trim();
    if (!wanted || !target) return;
    await attempt(async () => {
      const existing = tags.find((t) => t.name.toLowerCase() === wanted.toLowerCase());
      const tag = existing?.categories?.includes(target) ? existing : await api<TagRow>("tags", "POST", { name: wanted, category: target });
      if (!chosen.includes(tag.slug)) onSave({ tags: [...chosen, tag.slug] });
      setName("");
      onCreated();
    });
  };

  return (
    <div className="mt-4 space-y-4">
      <Chips title={`${label} types`} items={subs.map((c) => ({ id: c.id, label: c.name }))} isOn={(id) => own.includes(id)} onToggle={(id) => onSave({ categories: flip(own, id) })} />
      <Chips title={label ? `Tags for ${label}` : "Tags"} items={items(shown)} isOn={(id) => chosen.includes(id)} onToggle={toggleTag} />
      <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); create(); }}>
        <Select className={`${input} !w-28 shrink-0 sm:!w-44`} aria-label="Category for the new tag" value={target} onChange={(e) => setPickedCategory(e.target.value)}>
          <option value="">Choose category…</option>
          {categoryOptions(categories).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </Select>
        <input className={`${input} !w-auto min-w-0 flex-1`} value={name} onChange={(e) => setName(e.target.value)} placeholder="New tag" aria-label="New tag name" />
        <button className={`${primary} shrink-0`} disabled={!name.trim() || !target}><Plus size={16} aria-hidden="true" />Add</button>
      </form>
    </div>
  );
}

/** One large photograph with swipe, arrows and, optionally, tagging. */
export default function PhotoViewer({
  images,
  index,
  onIndex,
  onClose,
  selected,
  onSelect,
  categories,
  tags,
  tagging,
  onChanged,
  onTagCreated,
}: {
  images: ViewerImage[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
  selected: boolean;
  onSelect: () => void;
  categories: Category[];
  tags: TagRow[];
  tagging: boolean;
  onChanged: (id: string, patch: Patch) => void;
  onTagCreated: () => void;
}) {
  const image = images[index];
  const [loaded, setLoaded] = useState("");
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  // Saves run one after another, so quick taps cannot arrive out of order.
  const queue = useRef(Promise.resolve<unknown>(undefined));

  const go = (next: number) => next >= 0 && next < images.length && onIndex(next);

  useEffect(() => {
    for (const near of [images[index + 1], images[index - 1]]) if (near) preload(full(near));
  }, [images, index]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "INPUT") return;
      if (e.key === "ArrowLeft") go(index - 1);
      if (e.key === "ArrowRight") go(index + 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const save = (patch: Patch) => {
    const before: Patch = { tags: image.tags ?? [], categories: image.categories ?? [] };
    const { id } = image;
    onChanged(id, patch);
    queue.current = queue.current.then(async () => {
      if (!(await attempt(() => api(`images/${id}`, "PATCH", patch)))) onChanged(id, before);
    });
  };

  const release = (x: number) => {
    if (start.current === null) return;
    const moved = x - start.current;
    start.current = null;
    setDrag(0);
    if (Math.abs(moved) > SWIPE) go(index + (moved < 0 ? 1 : -1));
  };
  const arrow = "absolute top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white disabled:hidden";

  return (
    <Modal title={image.title || refCode(image.id)} onClose={onClose}>
      <div
        className={`relative flex touch-pan-y select-none items-center justify-center overflow-hidden rounded-xl bg-[#f3e8fb] ${tagging ? "h-[42dvh]" : "h-[60dvh]"}`}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          start.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => start.current !== null && setDrag(e.clientX - start.current)}
        onPointerUp={(e) => release(e.clientX)}
        onPointerCancel={() => { start.current = null; setDrag(0); }}
      >
        {loaded !== image.id && (
          <span role="status" className="absolute flex items-center gap-2 text-sm font-semibold text-[#4a1063]">
            <span aria-hidden="true" className="h-5 w-5 animate-spin rounded-full border-2 border-purple-200 border-t-purple-700" />
            Loading…
          </span>
        )}
        {/* A new element for each photograph: the previous one disappears at once. */}
        <img
          key={image.id}
          src={full(image)}
          alt={image.alt || refCode(image.id)}
          draggable={false}
          onLoad={() => setLoaded(image.id)}
          onError={() => setLoaded(image.id)}
          style={{ transform: `translateX(${drag}px)` }}
          className={`max-h-full max-w-full object-contain ${loaded === image.id ? "opacity-100" : "opacity-0"}`}
        />
        <button type="button" className={`${arrow} left-2`} aria-label="Previous photograph" disabled={index <= 0} onClick={() => go(index - 1)}><ChevronLeft aria-hidden="true" /></button>
        <button type="button" className={`${arrow} right-2`} aria-label="Next photograph" disabled={index >= images.length - 1} onClick={() => go(index + 1)}><ChevronRight aria-hidden="true" /></button>
      </div>
      <p className="mt-2 text-center text-xs text-gray-600">
        {index + 1} of {images.length} · {[
          ...(image.categories ?? []).map((id) => categories.find((c) => c.id === id)?.name),
          ...(image.tags ?? []).map((slug) => tags.find((t) => t.slug === slug)?.name ?? slug),
        ].filter(Boolean).join(", ") || "No categories or tags"}
      </p>
      {tagging && <TagPanel key={image.id} image={image} categories={categories} tags={tags} onSave={save} onCreated={onTagCreated} />}
      <div className="mt-4 grid grid-cols-3 gap-2 pb-2">
        <button type="button" className={button} disabled={index <= 0} onClick={() => go(index - 1)}>Previous</button>
        <button type="button" className={button} aria-pressed={selected} onClick={onSelect}>{selected ? "Selected ✓" : "Select"}</button>
        <button type="button" className={button} disabled={index >= images.length - 1} onClick={() => go(index + 1)}>Next</button>
      </div>
    </Modal>
  );
}
