"use client";

import { useEffect, useState } from "react";
import { api } from "@/src/components/admin/ui";
import { ACCEPT, fileProblem, hashFile, uploadToCloud } from "@/src/components/admin/upload";
import type { PickedImage } from "@/src/components/admin/Picker";
import { button } from "@/src/components/admin/ui";
import { refCode, thumb } from "@/src/lib/shared";

export type Option = { id: string; label: string };
export type Category = { id: string; name: string; parent: string | null; enabled: boolean };
export type Tag = { id: string; name: string; slug: string; categories?: string[] };

/** "Parent / Child" labels in tree order. */
export function categoryOptions(categories: Category[]) {
  const walk = (parent: string | null, prefix: string): Option[] =>
    categories
      .filter((c) => c.parent === parent)
      .flatMap((c) => [{ id: c.id, label: prefix + c.name }, ...walk(c.id, `${prefix}${c.name} / `)]);
  return walk(null, "");
}
export const tagOptions = (tags: Tag[]) => tags.map((t) => ({ id: t.slug, label: t.name }));

/**
 * Tags that belong to the chosen categories, their parents or their subcategories.
 * With no category chosen all are offered. Tags already picked, or with no category, always stay.
 */
export function tagsFor<T extends Tag>(tags: T[], categories: Category[], chosen: string[], picked: string[] = []) {
  if (!chosen.length) return tags;
  const byId = new Map(categories.map((c) => [c.id, c]));
  const line = (id: string) => {
    const ids = [id];
    for (let c = byId.get(id); c?.parent && ids.length <= categories.length; c = byId.get(c.parent)) ids.push(c.parent);
    return ids;
  };
  const above = new Set(chosen.flatMap(line));
  return tags.filter(
    (t) => !t.categories?.length || picked.includes(t.slug) || t.categories.some((id) => above.has(id) || line(id).some((x) => chosen.includes(x))),
  );
}
export const names = (options: Option[], chosen: string[]) =>
  options.filter((o) => chosen.includes(o.id)).map((o) => o.label).join(", ");
export const yesNo = (value: boolean) => (value ? "Yes" : "No");

export function Chips({ label, options, value, onChange }: { label: string; options: Option[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-2 text-sm font-semibold text-gray-700">{label}</p>
      <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto">
        {options.map((o) => {
          const on = value.includes(o.id);
          return (
            <button key={o.id} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((v) => v !== o.id) : [...value, o.id])} className={`min-h-10 rounded-full border px-4 text-sm font-medium transition ${on ? "border-purple-700 bg-purple-700 text-white" : "border-[#e4dcea] bg-white text-gray-700 hover:border-purple-300"}`}>
              {o.label}
            </button>
          );
        })}
        {!options.length && <span className="text-sm text-gray-500">None yet. Add them under Categories &amp; Tags.</span>}
      </div>
    </div>
  );
}

/** Thumbnails for photographs a record already holds. */
export function usePhotoUrls(ids: string[]) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [initial] = useState(() => ids.slice(0, 100).join(","));
  useEffect(() => {
    if (!initial) return;
    fetch(`/api/gallery?ids=${initial}&limit=100`)
      .then((r) => r.json())
      .then((r) => setUrls((u) => ({ ...u, ...Object.fromEntries(r.data.map((i: PickedImage) => [i.id, i.image_url])) })));
  }, [initial]);
  const remember = (image: PickedImage) => image.image_url && setUrls((u) => ({ ...u, [image.id]: image.image_url }));
  /** Loads thumbnails for photographs added in bulk, 100 at a time. */
  const ensure = (wanted: string[]) => {
    for (let i = 0; i < wanted.length; i += 100) {
      fetch(`/api/gallery?ids=${wanted.slice(i, i + 100).join(",")}&limit=100`)
        .then((r) => r.json())
        .then((r) => setUrls((u) => ({ ...u, ...Object.fromEntries(r.data.map((x: PickedImage) => [x.id, x.image_url])) })))
        .catch(() => {});
    }
  };
  return { urls, remember, ensure };
}

/** Chosen photographs: order, cover and removal. */
export function PhotoStrip({ ids, urls, cover, onChange, onCover }: { ids: string[]; urls: Record<string, string>; cover: string | null; onChange: (ids: string[]) => void; onCover: (id: string) => void }) {
  if (!ids.length) return null;
  const move = (index: number, step: number) => {
    const next = [...ids];
    if (index + step < 0 || index + step >= next.length) return;
    next.splice(index + step, 0, ...next.splice(index, 1));
    onChange(next);
  };
  const control = "flex h-9 flex-1 items-center justify-center rounded-lg bg-gray-100 font-semibold";
  return (
    <div>
      <p className="mb-2 text-sm font-semibold">{ids.length} photo(s) chosen · order, cover and removal</p>
      <div className="flex gap-3 overflow-x-auto pb-2">
        {ids.map((id, index) => (
          <div key={id} className="w-32 shrink-0 text-xs">
            {urls[id] ? <img src={thumb(urls[id], 300)} alt={refCode(id)} className="aspect-square w-full rounded-xl object-cover" /> : <div className="flex aspect-square items-center justify-center rounded-xl bg-gray-100">{refCode(id)}</div>}
            <div className="mt-1 flex gap-1">
              <button type="button" className={control} aria-label="Move left" onClick={() => move(index, -1)}>←</button>
              <button type="button" className={`${control} text-red-700`} aria-label="Remove" onClick={() => onChange(ids.filter((i) => i !== id))}>✕</button>
              <button type="button" className={control} aria-label="Move right" onClick={() => move(index, 1)}>→</button>
            </div>
            <button type="button" aria-pressed={cover === id} className={`mt-1 h-9 w-full rounded-lg font-semibold ${cover === id ? "bg-purple-700 text-white" : "bg-gray-100"}`} onClick={() => onCover(id)}>Cover</button>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Uploads through the existing signed flow and returns the new gallery record. */
export async function uploadPhoto(file: File, name: string, extra: object): Promise<PickedImage> {
  const problem = fileProblem(file);
  if (problem) throw new Error(problem);
  const hash = await hashFile(file);
  const [existing] = await api<string[]>("images/duplicates", "POST", { hashes: [hash] });
  if (existing) throw new Error("This photograph is already in the gallery. Select it from the list instead.");
  const upload = await uploadToCloud(file, name, () => {});
  return api<PickedImage>("images", "POST", { upload, hash, ...extra });
}

export function FileButton({ label, multiple, disabled, onFiles }: { label: string; multiple?: boolean; disabled?: boolean; onFiles: (files: File[]) => void }) {
  return (
    <label className={`${button} w-full cursor-pointer`}>
      {label}
      <input
        type="file"
        accept={ACCEPT}
        multiple={multiple}
        disabled={disabled}
        className="sr-only"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
    </label>
  );
}
