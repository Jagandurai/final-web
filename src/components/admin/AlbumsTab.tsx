"use client";

import Link from "next/link";
import { toast } from "react-toastify";
import { api, attempt, button, card, danger, primary, State, useApi, ask } from "@/src/components/admin/ui";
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
export default function AlbumsTab() {
  const { data, error, loading, reload } = useApi<Album[]>("albums");
  return (
    <>
      <Link className={`${primary} mb-3 w-full sm:w-auto`} href="/admin/gallery/albums/new">New album</Link>
      <State loading={loading && !data} error={error} empty={data?.length === 0 && "No albums yet."} />
      <div className="grid gap-4 md:grid-cols-2">
        {data?.map((a) => (
          <div key={a.id} className={card}>
            <div className="flex gap-3">
              {a.cover ? <img src={thumb(a.cover, 200)} alt="" className="h-24 w-24 rounded-2xl object-cover" /> : <div className="h-24 w-24 rounded-2xl bg-[#eadcf5]" />}
              <div className="min-w-0 text-sm">
                <p className="truncate font-semibold">{a.name}</p>
                <p className="truncate text-xs text-gray-500">/gallery/album/{a.slug}</p>
                <p className="text-xs text-gray-500">{a.imageIds.length} photo(s) · {a.published ? "Published" : "Draft"}</p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link className={button} href={`/admin/gallery/albums/${a.id}`}>Edit</Link>
              <button type="button" className={button} onClick={async () => (await attempt(() => api(`albums/${a.id}`, "PATCH", { published: !a.published }), a.published ? "Unpublished" : "Published")) && reload()}>{a.published ? "Unpublish" : "Publish"}</button>
              {a.published && (
                <>
                  <a className={button} href={`/gallery/album/${a.slug}`} target="_blank">View</a>
                  <button type="button" className={button} onClick={async () => { await navigator.clipboard.writeText(`${window.location.origin}/gallery/album/${a.slug}`); toast.success("Link copied"); }}>Copy link</button>
                </>
              )}
              <button type="button" className={danger} onClick={async () => { if (await ask(`Delete the album “${a.name}”? Its photographs stay in the gallery.`, "Delete") && (await attempt(() => api(`albums/${a.id}`, "DELETE"), "Album deleted"))) reload(); }}>Delete</button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
