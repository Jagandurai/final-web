"use client";

import Select from "@/src/components/admin/Select";

import { useState } from "react";
import Wizard from "@/src/components/admin/Wizard";
import Picker, { type PickedImage } from "@/src/components/admin/Picker";
import { api, attempt, Check, Field, input, State, useApi } from "@/src/components/admin/ui";
import { Chips, FileButton, names, PhotoStrip, tagOptions, tagsFor, uploadPhoto, usePhotoUrls, yesNo, type Category, type Tag } from "@/src/components/admin/parts";
import { refCode, slugify } from "@/src/lib/shared";

type Album = {
  id: string;
  name: string;
  slug: string;
  description: string;
  coverId: string | null;
  imageIds: string[];
  categories: string[];
  tags: string[];
  transformationId: string | null;
  published: boolean;
};

function Form({ album }: { album: Partial<Album> }) {
  const categories = useApi<Category[]>("categories").data ?? [];
  const tags = useApi<Tag[]>("tags").data ?? [];
  const comparisons = useApi<{ id: string; title: string }[]>("transformations").data ?? [];
  const [start] = useState(() => ({
    name: album.name ?? "",
    slug: album.slug ?? "",
    description: album.description ?? "",
    coverId: album.coverId ?? null,
    imageIds: album.imageIds ?? [],
    categories: album.categories ?? [],
    tags: album.tags ?? [],
    transformationId: album.transformationId ?? "",
    published: album.published ?? false,
  }));
  const [form, setForm] = useState(start);
  const { urls, remember } = usePhotoUrls(start.imageIds);
  const [busy, setBusy] = useState(false);
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));
  const options = categories.map((c) => ({ id: c.id, label: c.name }));
  const address = `/gallery/album/${slugify(form.slug || form.name)}`;

  const toggle = (image: PickedImage) => {
    remember(image);
    setForm((f) => ({ ...f, imageIds: f.imageIds.includes(image.id) ? f.imageIds.filter((i) => i !== image.id) : [...f.imageIds, image.id] }));
  };
  const upload = async (files: File[]) => {
    setBusy(true);
    for (const file of files) {
      await attempt(async () => toggle(await uploadPhoto(file, form.name || "album", { categories: form.categories, tags: form.tags })));
    }
    setBusy(false);
  };

  return (
    <Wizard
      title={album.id ? "Edit album" : "New album"}
      backHref="/admin/gallery?tab=Albums"
      dirty={JSON.stringify(form) !== JSON.stringify(start)}
      busy={busy}
      onSubmit={() => attempt(() => api(album.id ? `albums/${album.id}` : "albums", album.id ? "PATCH" : "POST", form), "Album saved")}
      steps={[
        {
          title: "Details",
          validate: () => (!form.name.trim() ? "Enter an album name" : slugify(form.slug || form.name) ? "" : "The name or URL slug needs letters or numbers"),
          summary: [["Album name", form.name], ["Page address", address], ["Description", form.description]],
          content: (
            <>
              <Field label="Album name" required><input className={input} value={form.name} onChange={(e) => set({ name: e.target.value })} /></Field>
              <Field label="URL slug" hint={address}><input className={input} value={form.slug} placeholder={slugify(form.name)} onChange={(e) => set({ slug: e.target.value })} /></Field>
              <Field label="Short description (optional)"><textarea className={input} rows={3} maxLength={500} value={form.description} onChange={(e) => set({ description: e.target.value })} /></Field>
            </>
          ),
        },
        {
          title: "Organise",
          summary: [
            ["Categories", names(options, form.categories)],
            ["Tags", names(tagOptions(tags), form.tags)],
            ["Before and after", comparisons.find((c) => c.id === form.transformationId)?.title ?? (form.transformationId ? refCode(form.transformationId) : "None")],
          ],
          content: (
            <>
              <Chips label="Categories" options={options} value={form.categories} onChange={(v) => set({ categories: v })} />
              <Chips label="Tags" options={tagOptions(tagsFor(tags, categories, form.categories, form.tags))} value={form.tags} onChange={(v) => set({ tags: v })} />
              {comparisons.length > 0 && (
                <Field label="Before and after (optional)">
                  <Select className={input} value={form.transformationId} onChange={(e) => set({ transformationId: e.target.value })}>
                    <option value="">None</option>
                    {comparisons.map((c) => <option key={c.id} value={c.id}>{c.title || refCode(c.id)}</option>)}
                  </Select>
                </Field>
              )}
            </>
          ),
        },
        {
          title: "Photos",
          validate: () => (form.published && !form.imageIds.length ? "A published album needs at least one photograph" : ""),
          summary: [["Photos", `${form.imageIds.length} selected`]],
          content: (
            <>
              <PhotoStrip ids={form.imageIds} urls={urls} cover={form.coverId} onChange={(imageIds) => set({ imageIds })} onCover={(coverId) => set({ coverId })} />
              <FileButton label={busy ? "Uploading…" : "Upload more photos"} multiple disabled={busy} onFiles={upload} />
              <Picker chosen={form.imageIds} onToggle={toggle} />
            </>
          ),
        },
        {
          title: "Publishing",
          summary: [["Published", yesNo(form.published)]],
          validate: () => (form.published && !form.imageIds.length ? "A published album needs at least one photograph" : ""),
          content: <Check label="Published" checked={form.published} onChange={(published) => set({ published })} />,
        },
      ]}
    />
  );
}

export default function AlbumForm({ id }: { id: string }) {
  const { data, error } = useApi<Album[]>("albums");
  const found = data?.find((a) => a.id === id);
  if (id === "new") return <Form album={{}} />;
  if (!found) return <State loading={!data && !error} error={error || (data ? "Album not found" : "")} />;
  return <Form album={found} />;
}
