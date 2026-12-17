"use client";

import Select from "@/src/components/admin/Select";

import { useState } from "react";
import { api, attempt, danger, Field, input, Modal, primary, State, Tabs, useApi, ask } from "@/src/components/admin/ui";
import { Banner } from "@/src/components/admin/charts";
import CatalogHistory from "@/src/components/admin/CatalogHistory";
import Link from "next/link";
import { thumb } from "@/src/lib/shared";
import { categoryOptions } from "@/src/components/admin/parts";

type Category = {
  id: string;
  name: string;
  slug: string;
  parent: string | null;
  description: string;
  coverImage: string;
  published: boolean;
  enabled: boolean;
  count: number;
  dimension?: string;
};
type Tag = { id: string; name: string; slug: string; categories: string[] };

const ico = "h-4 w-4";
const iconBtn = "inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#eadcf5] bg-[#faf6fd] text-[#6a1b9a] transition hover:bg-[#6a1b9a] hover:text-white active:scale-95";
const softBtn = "inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-xl px-0 text-sm font-semibold transition active:scale-95 sm:w-auto sm:px-3.5";
const editBtn = `${softBtn} bg-[#f3e8fb] text-[#4a1063] hover:bg-[#e6d0f5]`;
const delBtn = `${softBtn} bg-rose-50 text-rose-600 hover:bg-rose-100`;
const Svg = ({ d }: { d: string }) => (
  <svg aria-hidden="true" viewBox="0 0 20 20" className={ico} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);
const I = {
  up: "M10 16V4m-5 5 5-5 5 5",
  down: "M10 4v12m5-5-5 5-5-5",
  edit: "M3 17l1-4L14 3l3 3L7 16l-4 1z",
  trash: "M4 6h12M8 6V4h4v2m-6 0 1 11h6l1-11",
  eye: "M1 10s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zm9 2a2 2 0 100-4 2 2 0 000 4z",
  eyeOff: "M3 3l14 14M8 5a8 8 0 012-.2c5.5 0 9 6 9 6a15 15 0 01-3 3.4M5 7C2.800 8.600 1 10.800 1 10.800s3.500 6 9 6c1 0 2-.2 2.800-.5",
};

function DeleteForm({ category, all, onClose, onDone }: { category: Category; all: Category[]; onClose: () => void; onDone: () => void }) {
  const [moveTo, setMoveTo] = useState("");
  return (
    <Modal title={`Delete “${category.name}”`} onClose={onClose}>
      <div className="space-y-3 text-sm">
        <p>Photographs are never deleted. Subcategories move up one level.</p>
        {category.count > 0 && (
          <Field label={`Move its ${category.count} image(s) to`}>
            <Select className={input} value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
              <option value="">Just remove this category from them</option>
              {all.filter((c) => c.id !== category.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
        )}
        <button
          type="button"
          className={danger}
          onClick={async () => {
            if (await attempt(() => api(`categories/${category.id}?moveTo=${moveTo}`, "DELETE"), "Category deleted")) {
              onDone();
              onClose();
            }
          }}
        >
          Delete category
        </button>
      </div>
    </Modal>
  );
}

function EditTag({ tag, options, onClose, onDone }: { tag: Tag; options: { id: string; label: string }[]; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(tag.name);
  // A tag under several categories keeps them unless one is picked here.
  const [category, setCategory] = useState(tag.categories.length === 1 ? tag.categories[0] : "");
  return (
    <Modal title={`Edit “${tag.name}”`} onClose={onClose}>
      <form
        className="space-y-3 text-sm"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await attempt(() => api(`tags/${tag.id}`, "PATCH", { name, ...(category && { category }) }), "Saved")) {
            onDone();
            onClose();
          }
        }}
      >
        <Field label="Tag name" required>
          <input className={input} required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Category">
          <Select className={input} value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">{tag.categories.length > 1 ? "Keep current categories" : "Choose a category"}</option>
            {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </Select>
        </Field>
        <button className={primary}>Save tag</button>
      </form>
    </Modal>
  );
}

function Tags({ categories }: { categories: Category[] }) {
  const { data, error, loading, reload } = useApi<Tag[]>("tags");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [editing, setEditing] = useState<Tag | null>(null);
  const options = categoryOptions(categories);
  const labels = new Map(options.map((o) => [o.id, o.label]));
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-1">
        <div>
          <h2 className="text-base font-bold text-[#2b0a3d]">All tags</h2>
          <p className="text-xs text-gray-500">Short labels that help customers filter photographs.</p>
        </div>
        <span className="rounded-full bg-[#eadcf5] px-3 py-1 text-xs font-bold text-[#4a1063]">{data?.length ?? 0} total</span>
      </div>
      <form
        className="flex flex-col gap-2 rounded-2xl border border-[#eadcf5] bg-white p-3 shadow-sm sm:flex-row"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!category) return void attempt(async () => { throw new Error("Choose a category first"); });
          if (await attempt(() => api("tags", "POST", { name, category }), "Tag added")) {
            setName("");
            reload();
          }
        }}
      >
        <Select className={`${input} sm:!w-56`} aria-label="Category for the new tag" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Choose category…</option>
          {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </Select>
        <input className={`${input} flex-1`} required aria-label="New tag name" value={name} onChange={(e) => setName(e.target.value)} />
        <button className={primary} disabled={!category}>+ Add tag</button>
      </form>
      {!options.length && <p className="px-1 text-xs text-amber-700">Add a category first. Every tag belongs to one.</p>}
      <State loading={loading && !data} error={error} empty={data?.length === 0 && "No tags yet."} />
      <ul className="grid gap-3 sm:grid-cols-2">
        {data?.map((tag) => (
          <li key={tag.id} className="group flex items-center justify-between gap-3 rounded-2xl border border-[#eadcf5] bg-white p-3 text-sm shadow-sm transition hover:-translate-y-0.5 hover:border-[#c9a4e3] hover:shadow-md">
            <span className="flex min-w-0 items-center gap-3">
              <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#6a1b9a] to-[#c2185b] text-base font-bold text-white">#</span>
              <span className="min-w-0">
                <span className="block truncate font-semibold text-[#2b0a3d]">{tag.name}</span>
                <span className="block truncate text-xs text-gray-500">{tag.categories.map((id) => labels.get(id)).filter(Boolean).join(", ") || "No category"}</span>
              </span>
            </span>
            <span className="flex gap-2">
              <button
                type="button"
                className={iconBtn}
                aria-label={`Edit ${tag.name}`}
                title="Edit"
                onClick={() => setEditing(tag)}
              >
                <Svg d={I.edit} />
              </button>
              <button
                type="button"
                className={`${iconBtn} !text-rose-600 !bg-rose-50 !border-rose-100 hover:!bg-rose-600 hover:!text-white`}
                aria-label={`Delete ${tag.name}`}
                title="Delete"
                onClick={async () => {
                  if (await ask(`Delete the tag “${tag.name}”? Images stay.`, "Delete") && (await attempt(() => api(`tags/${tag.id}`, "DELETE"), "Tag deleted"))) reload();
                }}
              >
                <Svg d={I.trash} />
              </button>
            </span>
          </li>
        ))}
      </ul>
      {editing && <EditTag tag={editing} options={options} onClose={() => setEditing(null)} onDone={reload} />}
    </div>
  );
}

export default function CategoriesPage() {
  const [tab, setTab] = useState("Categories");
  const { data, error, loading, reload } = useApi<Category[]>("categories");
  const [search, setSearch] = useState("");
  const [removing, setRemoving] = useState<Category | null>(null);
  // Bumped after an undo or redo so the Tags list loads again too.
  const [rev, setRev] = useState(0);
  const all = data ?? [];

  const tree = (parent: string | null, depth: number): { category: Category; depth: number }[] =>
    all.filter((c) => c.parent === parent).flatMap((category) => [{ category, depth }, ...tree(category.id, depth + 1)]);
  const term = search.trim().toLowerCase();
  const rows = term
    ? all.filter((c) => c.name.toLowerCase().includes(term) || c.slug.includes(term)).map((category) => ({ category, depth: 0 }))
    : tree(null, 0);

  const move = async (category: Category, step: number) => {
    const siblings = all.filter((c) => c.parent === category.parent);
    const from = siblings.findIndex((c) => c.id === category.id);
    const to = from + step;
    if (to < 0 || to >= siblings.length) return;
    siblings.splice(to, 0, ...siblings.splice(from, 1));
    if (await attempt(() => api("categories/order", "PUT", { ids: siblings.map((c) => c.id) }), "Order saved")) reload();
  };

  return (
    <>
      <Banner title="Categories & Tags" text="Group your photographs so customers find looks quickly.">
        {tab === "Categories" && <Link className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-5 text-sm font-bold text-[#4a1063] shadow-md hover:bg-[#f6eefb]" href="/admin/categories/new">New category</Link>}
      </Banner>
      <Tabs tabs={["Categories", "Tags"]} active={tab} onChange={setTab} />
      <CatalogHistory refreshKey={`${tab}${rev}${data?.length ?? 0}`} onChanged={() => { reload(); setRev((v) => v + 1); }} />
      {tab === "Tags" ? (
        <Tags key={rev} categories={all} />
      ) : (
        <>
          <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-3">
            {[
              { label: "Categories", value: all.length },
              { label: "Published", value: all.filter((c) => c.published && c.enabled).length },
              { label: "Images", value: all.reduce((n, c) => n + c.count, 0) },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl border border-[#eadcf5] bg-white p-3 shadow-sm sm:p-4">
                <p className="bg-gradient-to-r from-[#6a1b9a] to-[#c2185b] bg-clip-text text-xl sm:text-2xl font-extrabold text-transparent">{s.value}</p>
                <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-gray-500 sm:text-xs">{s.label}</p>
              </div>
            ))}
          </div>
          <div className="relative mb-4">
            <svg aria-hidden="true" viewBox="0 0 20 20" className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8e44ad]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="9" cy="9" r="6" /><path d="m14 14 4 4" /></svg>
            <input className={`${input} !pl-11`} placeholder="Search categories by name or slug" aria-label="Search categories" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <State loading={loading && !data} error={error} empty={data && !rows.length && "No categories found."} />
          <ul className="grid items-start gap-3 md:grid-cols-2">
            {rows.map(({ category: c, depth }) => (
              <li key={c.id} className="group flex flex-wrap items-center gap-4 rounded-2xl border border-[#eadcf5] bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-[#c9a4e3] hover:shadow-md" style={{ marginLeft: depth * 20 }}>
                {c.coverImage ? <img src={thumb(c.coverImage, 150)} alt="" className="h-16 w-16 rounded-2xl object-cover ring-2 ring-[#eadcf5]" /> : <span aria-hidden="true" className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6a1b9a] to-[#c2185b] text-xl font-bold uppercase text-white shadow-md">{c.name.charAt(0)}</span>}
                <div className="min-w-[10rem] flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-base font-bold text-[#2b0a3d]">
                    <span className="truncate">{c.name}</span>
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${c.published && c.enabled ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${c.published && c.enabled ? "bg-emerald-500" : "bg-amber-500"}`} />
                      {!c.enabled ? "Disabled" : c.published ? "Published" : "Unpublished"}
                    </span>
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                    <span className="truncate rounded-md bg-[#f6eefb] px-1.5 py-0.5 font-mono text-[#6a1b9a]">/gallery/{c.slug}</span>
                    <span className="rounded-md bg-gray-100 px-1.5 py-0.5 font-semibold text-gray-600">{c.count} image{c.count === 1 ? "" : "s"}</span>
                  </p>
                </div>
                <div className="flex w-full flex-wrap items-center gap-2 border-t border-[#f1e8f7] pt-3">
                  {!term && (
                    <span className="flex gap-1">
                      <button type="button" className={iconBtn} aria-label={`Move ${c.name} up`} title="Move up" onClick={() => move(c, -1)}><Svg d={I.up} /></button>
                      <button type="button" className={iconBtn} aria-label={`Move ${c.name} down`} title="Move down" onClick={() => move(c, 1)}><Svg d={I.down} /></button>
                    </span>
                  )}
                  <button type="button" aria-label={c.published ? `Unpublish ${c.name}` : `Publish ${c.name}`} title={c.published ? "Unpublish" : "Publish"} className={`${softBtn} ${c.published ? "bg-amber-50 text-amber-800 hover:bg-amber-100" : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"}`} onClick={async () => (await attempt(() => api(`categories/${c.id}`, "PATCH", { published: !c.published }), c.published ? "Unpublished" : "Published")) && reload()}>
                    <Svg d={c.published ? I.eyeOff : I.eye} />
                    <span className="hidden sm:inline">{c.published ? "Unpublish" : "Publish"}</span>
                  </button>
                  <Link className={editBtn} href={`/admin/categories/${c.id}`} aria-label={`Edit ${c.name}`} title="Edit"><Svg d={I.edit} /><span className="hidden sm:inline">Edit</span></Link>
                  <button type="button" className={delBtn} aria-label={`Delete ${c.name}`} title="Delete" onClick={() => setRemoving(c)}><Svg d={I.trash} /><span className="hidden sm:inline">Delete</span></button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {removing && <DeleteForm category={removing} all={all} onClose={() => setRemoving(null)} onDone={reload} />}
    </>
  );
}
