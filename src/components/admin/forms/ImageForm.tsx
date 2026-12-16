"use client";

import { useState } from "react";
import { GenerateButton } from "@/src/components/admin/AiMetadata";
import Wizard from "@/src/components/admin/Wizard";
import { api, attempt, Check, Field, input, State, useApi, ask } from "@/src/components/admin/ui";
import { hashFile, uploadToCloud } from "@/src/components/admin/upload";
import { categoryOptions, Chips, FileButton, names, tagOptions, tagsFor, yesNo, type Category, type Tag } from "@/src/components/admin/parts";
import { refCode, thumb } from "@/src/lib/shared";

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
};

function Form({ image }: { image: Image }) {
  const categories = useApi<Category[]>("categories").data ?? [];
  const tags = useApi<Tag[]>("tags").data ?? [];
  const [start] = useState(() => ({
    title: image.title ?? "",
    description: image.description ?? "",
    alt: image.alt ?? "",
    categories: image.categories ?? [],
    tags: image.tags ?? [],
    published: image.published !== false,
    isFeatured: Boolean(image.isFeatured),
    isPinned: Boolean(image.isPinned),
  }));
  const [form, setForm] = useState(start);
  const [url, setUrl] = useState(image.image_url);
  const [progress, setProgress] = useState<number | null>(null);
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));
  const options = categoryOptions(categories);

  const replace = async (file?: File) => {
    if (!file || !(await ask("Replace this photograph? Links to it keep working and show the new one.", "Replace"))) return;
    setProgress(0);
    await attempt(async () => {
      const hash = await hashFile(file);
      const upload = await uploadToCloud(file, form.title || "look", setProgress);
      setUrl((await api<Image>(`images/${image.id}`, "PATCH", { upload, hash })).image_url);
    }, "Photograph replaced");
    setProgress(null);
  };
  // Same fallbacks the public gallery uses when a field is left empty.
  const category = categories.find((c) => form.categories.includes(c.id))?.name;
  const altText = form.alt.trim() || form.title.trim() || `${category ?? "Makeup and hairstyle"} look ${refCode(image.id)}`;
  const preview = <img src={thumb(url, 900)} alt={form.alt || refCode(image.id)} className="mx-auto max-h-72 rounded-2xl" />;

  return (
    <Wizard
      title={`Image ${refCode(image.id)}`}
      backHref="/admin/gallery"
      quickSave
      dirty={JSON.stringify(form) !== JSON.stringify(start)}
      busy={progress !== null}
      onDelete={async () =>
        (await ask("Move this photograph to the recycle bin? You can restore it from the gallery.", "Delete")) &&
        (await attempt(() => api("images/bulk", "POST", { ids: [image.id], action: "delete" }), "Moved to the recycle bin"))
      }
      onSubmit={() => attempt(() => api(`images/${image.id}`, "PATCH", form), "Saved")}
      steps={[
        {
          title: "Photograph",
          hint: "Replacing the photograph is saved straight away.",
          summary: [["Photograph", <img key="p" src={thumb(url, 200)} alt="" className="h-20 w-20 rounded-xl object-cover" />]],
          content: (
            <>
              {preview}
              <FileButton label={progress === null ? "Replace photograph" : `Uploading ${progress}%`} disabled={progress !== null} onFiles={([file]) => replace(file)} />
            </>
          ),
        },
        {
          title: "Details",
          summary: [["Title", form.title], ["Description", form.description], ["ALT text", form.alt]],
          content: (
            <>
              <GenerateButton id={image.id} form={form} onApply={set} />
              <Field label="Title (optional)"><input className={input} value={form.title} onChange={(e) => set({ title: e.target.value })} /></Field>
              <Field label="Description (optional)"><textarea className={input} rows={3} value={form.description} onChange={(e) => set({ description: e.target.value })} /></Field>
              <Field label="ALT text (optional)" hint="Left empty, it is generated from the title or category.">
                <input className={input} value={form.alt} onChange={(e) => set({ alt: e.target.value })} />
              </Field>
              <div className="rounded-2xl border border-gray-200 p-3 text-center">
                <p className="mb-2 text-xs font-bold text-gray-500">Preview</p>
                <img src={thumb(url, 900)} alt={altText} className="mx-auto max-h-72 rounded-2xl" />
                <p className="mt-2 break-words text-xs text-gray-500">{form.title.trim() ? `${form.title.trim()} · ` : ""}{refCode(image.id)}</p>
                {form.description.trim() && <p className="mt-2 whitespace-pre-line break-words text-sm">{form.description.trim()}</p>}
                <p className="mt-2 break-words text-xs text-gray-500"><b>ALT text:</b> {altText}</p>
              </div>
            </>
          ),
        },
        {
          title: "Organise",
          summary: [["Categories", names(options, form.categories)], ["Tags", names(tagOptions(tags), form.tags)]],
          content: (
            <>
              <Chips label="Categories" options={options} value={form.categories} onChange={(v) => set({ categories: v })} />
              <Chips label="Tags" options={tagOptions(tagsFor(tags, categories, form.categories, form.tags))} value={form.tags} onChange={(v) => set({ tags: v })} />
            </>
          ),
        },
        {
          title: "Visibility",
          summary: [["Published", yesNo(form.published)], ["Featured", yesNo(form.isFeatured)], ["Pinned to top", yesNo(form.isPinned)]],
          content: (
            <>
              <Check label="Published" checked={form.published} onChange={(published) => set({ published })} />
              <Check label="Featured" checked={form.isFeatured} onChange={(isFeatured) => set({ isFeatured })} />
              <Check label="Pinned to top" checked={form.isPinned} onChange={(isPinned) => set({ isPinned })} />
            </>
          ),
        },
      ]}
    />
  );
}

export default function ImageForm({ id }: { id: string }) {
  const { data, error } = useApi<Image>(`images/${id}`);
  return data ? <Form image={data} /> : <State loading={!error} error={error} />;
}
