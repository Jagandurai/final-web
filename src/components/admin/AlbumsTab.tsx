"use client";

import Link from "next/link";
import { toast } from "react-toastify";
import { Copy, ExternalLink, Eye, EyeOff, Images, Pencil, Plus, Trash2 } from "lucide-react";
import { api, attempt, primary, State, useApi, ask } from "@/src/components/admin/ui";
import { thumb } from "@/src/lib/shared";

type Album = {
  id: string;
  name: string;
  slug: string;
  description: string;
  cover: string;
  coverId: string | null;
  imageIds: string[];
  categories: string[];
  tags: string[];
  transformationId: string | null;
  published: boolean;
};
const act = "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#e4dcea] bg-white px-3 text-sm font-semibold text-[#4a1063] transition hover:bg-[#f6eefb] active:scale-95";

export default function AlbumsTab() {
  const { data, error, loading, reload } = useApi<Album[]>("albums");
  return (
    <>
      <Link className={`${primary} mb-4 w-full gap-1.5 sm:w-auto`} href="/admin/gallery/albums/new"><Plus size={18} aria-hidden="true" />New album</Link>
      <State loading={loading && !data} error={error} empty={data?.length === 0 && "No albums yet."} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {data?.map((a) => (
          <article key={a.id} className="group overflow-hidden rounded-3xl border border-[#eadcf5] bg-white shadow-[0_4px_18px_rgba(60,20,80,0.07)] transition hover:-translate-y-0.5 hover:shadow-[0_10px_28px_rgba(60,20,80,0.14)]">
            <div className="relative aspect-[16/10] bg-gradient-to-br from-[#eadcf5] to-[#f9dcea]">
              {a.cover ? <img src={thumb(a.cover, 600)} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /> : <div className="flex h-full items-center justify-center text-[#b58ad1]"><Images size={40} aria-hidden="true" /></div>}
              <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/50 to-transparent" />
              <span className={`absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold shadow ${a.published ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${a.published ? "bg-emerald-500" : "bg-amber-500"}`} />{a.published ? "Published" : "Draft"}
              </span>
              <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 text-xs font-semibold text-white"><Images size={14} aria-hidden="true" />{a.imageIds.length} photo{a.imageIds.length === 1 ? "" : "s"}</span>
            </div>
            <div className="p-4">
              <h3 className="truncate text-base font-bold text-[#2b0a3d]">{a.name}</h3>
              <p className="mt-1 truncate font-mono text-xs text-[#6a1b9a]">/gallery/album/{a.slug}</p>
              <div className="mt-4 flex items-center gap-2">
                <Link className={`${act} flex-1 !bg-gradient-to-r !from-[#7b1fa2] !to-[#d81b60] !text-white !border-transparent`} href={`/admin/gallery/albums/${a.id}`}><Pencil size={16} aria-hidden="true" />Edit</Link>
                <button type="button" title={a.published ? "Unpublish" : "Publish"} aria-label={a.published ? "Unpublish" : "Publish"} className={act} onClick={async () => (await attempt(() => api(`albums/${a.id}`, "PATCH", { published: !a.published }), a.published ? "Unpublished" : "Published")) && reload()}>
                  {a.published ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
                {a.published && (
                  <>
                    <a className={act} title="View" aria-label="View album" href={`/gallery/album/${a.slug}`} target="_blank" rel="noreferrer"><ExternalLink size={18} aria-hidden="true" /></a>
                    <button type="button" className={act} title="Copy link" aria-label="Copy link" onClick={async () => { await navigator.clipboard.writeText(`${window.location.origin}/gallery/album/${a.slug}`); toast.success("Link copied"); }}><Copy size={18} aria-hidden="true" /></button>
                  </>
                )}
                <button type="button" title="Delete" aria-label="Delete album" className={`${act} !border-red-200 !text-red-600 hover:!bg-red-50`} onClick={async () => { if (await ask(`Delete the album “${a.name}”? Its photographs stay in the gallery.`, "Delete") && (await attempt(() => api(`albums/${a.id}`, "DELETE"), "Album deleted"))) reload(); }}><Trash2 size={18} aria-hidden="true" /></button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
