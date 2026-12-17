"use client";

import Select from "@/src/components/admin/Select";

import { useState } from "react";
import Wizard from "@/src/components/admin/Wizard";
import SearchPreview from "@/src/components/admin/SearchPreview";
import { api, attempt, button, Check, Field, input, State, useApi } from "@/src/components/admin/ui";
import { uploadToCloud } from "@/src/components/admin/upload";
import { FileButton, yesNo } from "@/src/components/admin/parts";
import { slugify, thumb } from "@/src/lib/shared";

type Seo = { title: string; description: string; ogTitle: string; ogDescription: string; ogImage: string; noindex: boolean; keywords: string[] };
type Category = {
  id: string;
  name: string;
  slug: string;
  parent: string | null;
  description: string;
  coverImage: string;
  published: boolean;
  enabled: boolean;
  seo?: Partial<Seo>;
  dimension?: string;
};

const emptySeo: Seo = { title: "", description: "", ogTitle: "", ogDescription: "", ogImage: "", noindex: false, keywords: [] };
const descendants = (all: Category[], id: string): string[] =>
  all.filter((c) => c.parent === id).flatMap((c) => [c.id, ...descendants(all, c.id)]);

function Form({ category, all }: { category: Partial<Category>; all: Category[] }) {
  const [start] = useState(() => ({
    name: category.name ?? "",
    slug: category.slug ?? "",
    parent: category.parent ?? "",
    description: category.description ?? "",
    coverImage: category.coverImage ?? "",
    published: category.published ?? true,
    enabled: category.enabled ?? true,
    dimension: category.dimension ?? "",
    seo: { ...emptySeo, ...category.seo },
  }));
  const [form, setForm] = useState(start);
  const [uploading, setUploading] = useState(false);
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));
  const seo = (change: Partial<Seo>) => setForm((f) => ({ ...f, seo: { ...f.seo, ...change } }));
  const blocked = category.id ? [category.id, ...descendants(all, category.id)] : [];
  const slug = slugify(form.slug || form.name);

  const cover = async (file: File) => {
    setUploading(true);
    await attempt(async () => set({ coverImage: (await uploadToCloud(file, `${slug}-cover`)).secure_url }));
    setUploading(false);
  };
  const coverPreview = form.coverImage ? <img src={thumb(form.coverImage, 300)} alt="Cover" className="h-28 w-28 rounded-2xl object-cover" /> : null;

  return (
    <Wizard
      title={category.id ? "Edit category" : "New category"}
      backHref="/admin/categories"
      dirty={JSON.stringify(form) !== JSON.stringify(start)}
      busy={uploading}
      onSubmit={() => attempt(() => api(category.id ? `categories/${category.id}` : "categories", category.id ? "PATCH" : "POST", form), "Category saved")}
      steps={[
        {
          title: "Basics",
          validate: () => (!form.name.trim() ? "Enter a category name" : slug ? "" : "The name or URL slug needs letters or numbers"),
          summary: [
            ["Name", form.name],
            ["Page address", `/gallery/${slug}`],
            ["Parent category", all.find((c) => c.id === form.parent)?.name ?? "None (main category)"],
            ["Assistant question", form.dimension],
          ],
          content: (
            <>
              <Field label="Name" required><input className={input} value={form.name} onChange={(e) => set({ name: e.target.value })} /></Field>
              <Field label="URL slug" hint={`Page address: /gallery/${slug}. Old addresses redirect automatically.`}>
                <input className={input} value={form.slug} placeholder={slugify(form.name)} onChange={(e) => set({ slug: e.target.value })} />
              </Field>
              <Field label="Parent category">
                <Select className={input} value={form.parent} onChange={(e) => set({ parent: e.target.value })}>
                  <option value="">None (main category)</option>
                  {all.filter((c) => !blocked.includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </Field>
              <Field label="Assistant question it answers (optional)" hint="For example service, occasion, technique, hairstyle or style. Also used in gallery filter links.">
                <input className={input} value={form.dimension} onChange={(e) => set({ dimension: e.target.value })} />
              </Field>
            </>
          ),
        },
        {
          title: "Content",
          summary: [["Description", form.description], ["Cover image", coverPreview ?? "Newest photograph in the category"]],
          content: (
            <>
              <Field label="Short description (optional)"><textarea className={input} rows={3} maxLength={500} value={form.description} onChange={(e) => set({ description: e.target.value })} /></Field>
              <p className="text-sm font-semibold text-gray-700">Cover image</p>
              <p className="text-xs text-gray-500">Left empty, the newest photograph in the category is used.</p>
              {coverPreview}
              <FileButton label={uploading ? "Uploading cover…" : "Upload cover"} disabled={uploading} onFiles={([file]) => cover(file)} />
              {form.coverImage && <button type="button" className={button} onClick={() => set({ coverImage: "" })}>Remove cover</button>}
            </>
          ),
        },
        {
          title: "Visibility",
          summary: [["Published", yesNo(form.published)], ["Enabled", yesNo(form.enabled)], ["Hidden from search engines", yesNo(form.seo.noindex)]],
          content: (
            <>
              <Check label="Published" checked={form.published} onChange={(published) => set({ published })} />
              <Check label="Enabled" checked={form.enabled} onChange={(enabled) => set({ enabled })} />
              <Check label="Hide from search engines" checked={form.seo.noindex} onChange={(noindex) => seo({ noindex })} />
            </>
          ),
        },
        {
          title: "Search",
          hint: "Optional. Sensible text is generated when left empty.",
          summary: [["SEO title", form.seo.title], ["Meta description", form.seo.description], ["Social title", form.seo.ogTitle], ["Social image", form.seo.ogImage], ["Search keywords", (form.seo.keywords ?? []).join(", ")]],
          content: (
            <>
              <Field label="SEO title"><input className={input} value={form.seo.title} onChange={(e) => seo({ title: e.target.value })} /></Field>
              <Field label="Meta description"><textarea className={input} rows={2} value={form.seo.description} onChange={(e) => seo({ description: e.target.value })} /></Field>
              <Field label="Search keywords (optional)" hint="Phrases customers search for, separated by commas, e.g. South Indian bridal makeup. Used as context when AI writes photograph titles and descriptions; only phrases that fit the photograph are used.">
                <input className={input} defaultValue={(form.seo.keywords ?? []).join(", ")} onBlur={(e) => seo({ keywords: e.target.value.split(",").map((k) => k.trim()).filter(Boolean) })} />
              </Field>
              <Field label="Social title"><input className={input} value={form.seo.ogTitle} onChange={(e) => seo({ ogTitle: e.target.value })} /></Field>
              <Field label="Social description"><input className={input} value={form.seo.ogDescription} onChange={(e) => seo({ ogDescription: e.target.value })} /></Field>
              <Field label="Social image URL"><input className={input} value={form.seo.ogImage} placeholder="Uses the cover image" onChange={(e) => seo({ ogImage: e.target.value })} /></Field>
              <SearchPreview
                path={`/gallery/${slug}`}
                title={form.seo.title || `${form.name} | Lovely Looks`}
                description={form.seo.description || form.description || `${form.name} photographs by Lovely Looks.`}
              />
            </>
          ),
        },
      ]}
    />
  );
}

export default function CategoryForm({ id }: { id: string }) {
  const { data, error } = useApi<Category[]>("categories");
  const found = data?.find((c) => c.id === id);
  if (!data || (id !== "new" && !found)) return <State loading={!data && !error} error={error || (data ? "Category not found" : "")} />;
  return <Form category={found ?? {}} all={data} />;
}
