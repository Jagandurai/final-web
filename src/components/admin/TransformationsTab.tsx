"use client";

import Link from "next/link";
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { api, attempt, primary, State, useApi, ask } from "@/src/components/admin/ui";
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
const act = "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#e4dcea] bg-white px-3 text-sm font-semibold text-[#4a1063] transition hover:bg-[#f6eefb] active:scale-95";

export default function TransformationsTab() {
  const { data, error, loading, reload } = useApi<Item[]>("transformations");
  const move = async (index: number, step: number) => {
    const ids = data!.map((d) => d.id);
    if (index + step < 0 || index + step >= ids.length) return;
    ids.splice(index + step, 0, ...ids.splice(index, 1));
    if (await attempt(() => api("transformations/order", "PUT", { ids }), "Order saved")) reload();
  };
  return (
    <>
      <Link className={`${primary} mb-3 w-full gap-1.5 sm:w-auto`} href="/admin/gallery/comparisons/new"><Plus size={18} aria-hidden="true" />New comparison</Link>
      <p className="mb-4 text-xs text-gray-500">A comparison appears on the pages of the categories you give it, and on albums that include it.</p>
      <State loading={loading && !data} error={error} empty={data?.length === 0 && "No comparisons yet."} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {data?.map((item, index) => (
          <article key={item.id} className="group overflow-hidden rounded-3xl border border-[#eadcf5] bg-white shadow-[0_4px_18px_rgba(60,20,80,0.07)] transition hover:-translate-y-0.5 hover:shadow-[0_10px_28px_rgba(60,20,80,0.14)]">
            <div className="relative grid grid-cols-2 gap-0.5 bg-white">
              <div className="relative aspect-[4/5] overflow-hidden bg-[#eadcf5]">
                <img src={thumb(item.before, 400)} alt="Before" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                <span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white backdrop-blur">Before</span>
              </div>
              <div className="relative aspect-[4/5] overflow-hidden bg-[#f9dcea]">
                <img src={thumb(item.after, 400)} alt="After" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                <span className="absolute bottom-2 right-2 rounded-full bg-gradient-to-r from-[#7b1fa2] to-[#d81b60] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">After</span>
              </div>
              <span className={`absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold shadow ${item.published ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${item.published ? "bg-emerald-500" : "bg-amber-500"}`} />{item.published ? "Published" : "Draft"}
              </span>
              {item.consent && <span title="Client consent given" className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-emerald-600 shadow"><ShieldCheck size={16} aria-hidden="true" /></span>}
            </div>
            <div className="p-4">
              <h3 className="truncate text-base font-bold text-[#2b0a3d]">{item.title || "Untitled"}</h3>
              <div className="mt-4 flex items-center gap-2">
                <Link className={`${act} flex-1 !border-transparent !bg-gradient-to-r !from-[#7b1fa2] !to-[#d81b60] !text-white`} href={`/admin/gallery/comparisons/${item.id}`}><Pencil size={16} aria-hidden="true" />Edit</Link>
                <button type="button" title="Move up" aria-label="Move up" disabled={index === 0} className={`${act} disabled:opacity-40`} onClick={() => move(index, -1)}><ArrowUp size={18} aria-hidden="true" /></button>
                <button type="button" title="Move down" aria-label="Move down" disabled={index === (data?.length ?? 0) - 1} className={`${act} disabled:opacity-40`} onClick={() => move(index, 1)}><ArrowDown size={18} aria-hidden="true" /></button>
                <button type="button" title={item.published ? "Unpublish" : "Publish"} aria-label={item.published ? "Unpublish" : "Publish"} className={act} onClick={async () => (await attempt(() => api(`transformations/${item.id}`, "PATCH", { published: !item.published }), item.published ? "Unpublished" : "Published")) && reload()}>
                  {item.published ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
                <button type="button" title="Delete" aria-label="Delete comparison" className={`${act} !border-red-200 !text-red-600 hover:!bg-red-50`} onClick={async () => { if (await ask("Delete this comparison? The photographs are not deleted.", "Delete") && (await attempt(() => api(`transformations/${item.id}`, "DELETE"), "Deleted"))) reload(); }}><Trash2 size={18} aria-hidden="true" /></button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
