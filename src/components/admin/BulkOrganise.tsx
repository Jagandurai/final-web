"use client";

import Select from "@/src/components/admin/Select";

import { useState } from "react";
import { ChevronDown, FolderPlus, Plus, Minus, X, Check, Tag } from "lucide-react";
import { api, attempt, input, primary } from "@/src/components/admin/ui";
import { categoryOptions, type Category } from "@/src/components/admin/parts";
import { SUGGESTED_DIMENSIONS } from "@/src/content/assistantVocabulary";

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
  categories,
  tags,
  onCreated,
  onApplied,
}: {
  ids: string[];
  categories: Category[];
  tags: TagRow[];
  onCreated: () => void;
  onApplied: () => void;
}) {
  const [changes, setChanges] = useState<Changes>(none);
  const [mode, setMode] = useState<"add" | "remove">("add");
  // Only one section is open at a time.
  const [panel, setPanel] = useState<"edit" | "create">("edit");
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
      setPanel("edit");
      onCreated();
    }, `Created “${name.trim()}”`);
  };

  const apply = async () => {
    setBusy(true);
    const ok = await attempt(() => api("images/bulk", "POST", { ids, action: "organise", ...changes }), "Changes applied. You can undo them below.");
    setBusy(false);
    if (ok) {
      setChanges(none);
      onApplied();
    }
  };

  const adding = mode === "add";
  const pick = (kind: "Categories" | "Tags", id: string) => id && add(`${mode}${kind}` as keyof Changes, id);
  const sel = `${input} !w-full !pr-8 ${adding ? "!border-emerald-200" : "!border-rose-200"}`;
  const header = (key: "edit" | "create", icon: React.ReactNode, title: string, badge?: number) => (
    <button type="button" aria-expanded={panel === key} onClick={() => setPanel(key)} className="flex min-h-12 w-full items-center gap-2 px-3 text-left text-sm font-bold text-[#4a1063]">
      {icon}
      <span className="flex-1">{title}</span>
      {!!badge && <span className="rounded-full bg-[#d81b60] px-2 text-[11px] font-bold text-white">{badge}</span>}
      <ChevronDown size={16} aria-hidden="true" className={`transition ${panel === key ? "rotate-180" : ""}`} />
    </button>
  );
  const box = (key: "edit" | "create") => `overflow-hidden rounded-xl border ${panel === key ? "border-[#c9a4e3] bg-white" : "border-[#eadcf5] bg-[#faf6fd]"}`;

  return (
    <div className="w-full space-y-2">
      <section className={box("edit")}>
        {header("edit", <Tag size={16} aria-hidden="true" />, "Add or remove category / tag", chosen.length)}
        {panel === "edit" && (
          <div className="space-y-3 border-t border-[#eadcf5] p-3">
            <div role="group" aria-label="Add or remove" className="grid grid-cols-2 gap-1 rounded-xl bg-[#f3e8fb] p-1">
              {([["add", "Add", Plus], ["remove", "Remove", Minus]] as const).map(([key, text, Icon]) => (
                <button key={key} type="button" aria-pressed={mode === key} onClick={() => setMode(key)} className={`flex h-10 items-center justify-center gap-1.5 rounded-lg text-sm font-bold transition ${mode === key ? (key === "add" ? "bg-emerald-600 text-white shadow" : "bg-rose-600 text-white shadow") : "text-[#4a1063]"}`}>
                  <Icon size={15} aria-hidden="true" />{text}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-2 min-[480px]:grid-cols-2">
              <Select className={sel} aria-label={`${adding ? "Add" : "Remove"} category`} value="" onChange={(e) => pick("Categories", e.target.value)}>
                <option value="">Category…</option>
                {categoryLabels.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </Select>
              <Select className={sel} aria-label={`${adding ? "Add" : "Remove"} tag`} value="" onChange={(e) => pick("Tags", e.target.value)}>
                <option value="">Tag…</option>
                {tagLabels.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </Select>
            </div>
            {chosen.length > 0 && (
              <>
                <div className="flex flex-wrap gap-2">
                  {chosen.map(({ key, verb, id }) => {
                    const isAdd = verb.startsWith("Add");
                    return (
                      <button key={key + id} type="button" onClick={() => drop(key, id)} aria-label={`Cancel: ${verb} ${label(key, id)}`} className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${isAdd ? "bg-emerald-50 text-emerald-800 hover:bg-emerald-100" : "bg-rose-50 text-rose-700 hover:bg-rose-100"}`}>
                        {isAdd ? <Plus size={13} aria-hidden="true" /> : <Minus size={13} aria-hidden="true" />}
                        <span className="truncate">{label(key, id)}</span>
                        <X size={13} aria-hidden="true" className="shrink-0 opacity-60" />
                      </button>
                    );
                  })}
                </div>
                <button type="button" className={`${primary} !w-full`} disabled={busy} onClick={apply}><Check size={16} aria-hidden="true" />{busy ? "Applying…" : `Apply to ${ids.length} photo${ids.length === 1 ? "" : "s"}`}</button>
              </>
            )}
          </div>
        )}
      </section>

      <section className={box("create")}>
        {header("create", <FolderPlus size={16} aria-hidden="true" />, "New tag or category")}
        {panel === "create" && (
          <div className="space-y-3 border-t border-[#eadcf5] p-3">
            <div role="group" aria-label="What to create" className="grid grid-cols-2 gap-1 rounded-xl bg-[#f3e8fb] p-1">
              {([["tag", "Tag"], ["category", "Category"]] as const).map(([key, text]) => (
                <button key={key} type="button" aria-pressed={create.kind === key} onClick={() => setCreate({ ...create, kind: key, parent: "" })} className={`flex h-10 items-center justify-center rounded-lg text-sm font-bold transition ${create.kind === key ? "bg-gradient-to-r from-[#7b1fa2] to-[#d81b60] text-white shadow" : "text-[#4a1063]"}`}>{text}</button>
              ))}
            </div>
            <input className={`${input} !w-full`} aria-label="Name" placeholder="Name" value={create.name} onChange={(e) => setCreate({ ...create, name: e.target.value })} />
            <Select className={`${input} !w-full`} aria-label={create.kind === "tag" ? "Category for the tag" : "Inside"} value={create.parent} onChange={(e) => setCreate({ ...create, parent: e.target.value })}>
              <option value="">{create.kind === "tag" ? "Choose category…" : "Top level"}</option>
              {categoryLabels.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </Select>
            <Select className={`${input} !w-full`} aria-label="Assistant question" value={create.dimension} onChange={(e) => setCreate({ ...create, dimension: e.target.value })}>
              <option value="">Not used by the assistant</option>
              {SUGGESTED_DIMENSIONS.map((x) => <option key={x.dimension} value={x.dimension}>{x.label}</option>)}
            </Select>
            <button type="button" className={`${primary} !w-full`} disabled={!create.name.trim() || (create.kind === "tag" && !create.parent)} onClick={createNew}><Plus size={16} aria-hidden="true" />Create and add</button>
          </div>
        )}
      </section>
    </div>
  );
}
