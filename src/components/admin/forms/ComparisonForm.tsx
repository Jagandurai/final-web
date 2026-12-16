"use client";

import { useState } from "react";
import Wizard from "@/src/components/admin/Wizard";
import Picker, { type PickedImage } from "@/src/components/admin/Picker";
import BeforeAfter from "@/src/components/Gallery/BeforeAfter";
import { api, attempt, button, Check, Field, input, State, useApi } from "@/src/components/admin/ui";
import { Chips, FileButton, names, tagOptions, tagsFor, uploadPhoto, yesNo, type Category, type Tag } from "@/src/components/admin/parts";
import { thumb } from "@/src/lib/shared";

type Item = {
  id: string;
  title: string;
  beforeId: string;
  afterId: string;
  before: string;
  after: string;
  categories: string[];
  tags: string[];
  consent: boolean;
  published: boolean;
};

function Form({ item }: { item: Partial<Item> }) {
  const categories = useApi<Category[]>("categories").data ?? [];
  const tags = useApi<Tag[]>("tags").data ?? [];
  const [start] = useState(() => ({
    title: item.title ?? "",
    beforeId: item.beforeId ?? "",
    afterId: item.afterId ?? "",
    categories: item.categories ?? [],
    tags: item.tags ?? [],
    consent: item.consent ?? false,
    published: item.published ?? false,
  }));
  const [form, setForm] = useState(start);
  const [urls, setUrls] = useState({ before: item.before ?? "", after: item.after ?? "" });
  const [choosing, setChoosing] = useState<"before" | "after" | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));
  const options = categories.map((c) => ({ id: c.id, label: c.name }));

  const choose = (side: "before" | "after", image: PickedImage) => {
    set({ [`${side}Id`]: image.id });
    setUrls((u) => ({ ...u, [side]: image.image_url }));
    setChoosing(null);
  };
  const upload = async (side: "before" | "after", file: File) => {
    setBusy(true);
    // Stored for this comparison only; it never appears in the gallery.
    await attempt(async () => choose(side, await uploadPhoto(file, `${side}-look`, { comparisonOnly: true })), "Uploaded");
    setBusy(false);
  };
  const preview = urls.before && urls.after ? (
    <div className="mx-auto max-w-64">
      <BeforeAfter item={{ id: "preview", title: form.title, ...urls }} />
    </div>
  ) : null;

  return (
    <Wizard
      title={item.id ? "Edit comparison" : "New comparison"}
      backHref="/admin/gallery?tab=Before+%26+After"
      dirty={JSON.stringify(form) !== JSON.stringify(start)}
      busy={busy}
      onSubmit={() => attempt(() => api(item.id ? `transformations/${item.id}` : "transformations", item.id ? "PATCH" : "POST", form), "Saved")}
      steps={[
        {
          title: "Photos",
          hint: "For a good comparison use two photographs with the same framing.",
          validate: () =>
            !form.beforeId || !form.afterId ? "Choose both a before and an after photograph" : form.beforeId === form.afterId ? "Before and after must be different photographs" : "",
          summary: [["Comparison", preview]],
          content: (
            <>
              <div className="grid grid-cols-2 gap-3">
                {(["before", "after"] as const).map((side) => (
                  <div key={side} className="space-y-2 text-center text-sm">
                    <p className="font-semibold capitalize">{side}</p>
                    {urls[side] ? <img src={thumb(urls[side], 300)} alt={side} className="aspect-[4/5] w-full rounded-xl object-cover" /> : <div className="aspect-[4/5] rounded-xl bg-gray-100" />}
                    <button type="button" className={`${button} w-full`} onClick={() => setChoosing(side)}>Select {side}</button>
                    <FileButton label={`Upload ${side}`} disabled={busy} onFiles={([file]) => upload(side, file)} />
                  </div>
                ))}
              </div>
              {choosing && <Picker chosen={[form[`${choosing}Id`]]} onToggle={(image) => choose(choosing, image)} />}
              {preview}
            </>
          ),
        },
        {
          title: "Details",
          summary: [["Title", form.title], ["Categories", names(options, form.categories)], ["Tags", names(tagOptions(tags), form.tags)]],
          content: (
            <>
              <Field label="Title (optional)"><input className={input} maxLength={100} value={form.title} onChange={(e) => set({ title: e.target.value })} /></Field>
              <Chips label="Categories" options={options} value={form.categories} onChange={(v) => set({ categories: v })} />
              <Chips label="Tags" options={tagOptions(tagsFor(tags, categories, form.categories, form.tags))} value={form.tags} onChange={(v) => set({ tags: v })} />
            </>
          ),
        },
        {
          title: "Permission",
          validate: () => (form.published && !form.consent ? "Confirm you have permission to publish these photographs" : ""),
          summary: [["Customer permission", yesNo(form.consent)], ["Published", yesNo(form.published)]],
          content: (
            <>
              <Check label="I have the customer's permission to publish these photographs" checked={form.consent} onChange={(consent) => set({ consent })} />
              <Check label="Published" checked={form.published} onChange={(published) => set({ published })} />
            </>
          ),
        },
      ]}
    />
  );
}

export default function ComparisonForm({ id }: { id: string }) {
  const { data, error } = useApi<Item[]>("transformations");
  const found = data?.find((c) => c.id === id);
  if (id === "new") return <Form item={{}} />;
  if (!found) return <State loading={!data && !error} error={error || (data ? "Comparison not found" : "")} />;
  return <Form item={found} />;
}
