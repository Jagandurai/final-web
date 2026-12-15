"use client";

import Link from "next/link";
import { api, attempt, button, card, danger, primary, State, useApi, ask } from "@/src/components/admin/ui";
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
      <Link className={`${primary} mb-3 w-full sm:w-auto`} href="/admin/gallery/comparisons/new">New comparison</Link>
      <p className="mb-3 text-xs text-gray-500">A comparison appears on the pages of the categories you give it, and on albums that include it.</p>
      <State loading={loading && !data} error={error} empty={data?.length === 0 && "No comparisons yet."} />
      <div className="grid gap-3 md:grid-cols-2">
        {data?.map((item, index) => (
          <div key={item.id} className={card}>
            <div className="flex items-center gap-3">
              <img src={thumb(item.before, 200)} alt="Before" className="h-20 w-16 rounded-lg object-cover" />
              <img src={thumb(item.after, 200)} alt="After" className="h-20 w-16 rounded-lg object-cover" />
              <div className="min-w-0 text-sm">
                <p className="truncate font-semibold">{item.title || "Untitled"}</p>
                <p className="text-xs text-gray-500">{item.published ? "Published" : "Draft"}</p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={button} aria-label="Move up" onClick={() => move(index, -1)}>↑</button>
              <button type="button" className={button} aria-label="Move down" onClick={() => move(index, 1)}>↓</button>
              <Link className={button} href={`/admin/gallery/comparisons/${item.id}`}>Edit</Link>
              <button type="button" className={button} onClick={async () => (await attempt(() => api(`transformations/${item.id}`, "PATCH", { published: !item.published }), item.published ? "Unpublished" : "Published")) && reload()}>{item.published ? "Unpublish" : "Publish"}</button>
              <button type="button" className={danger} onClick={async () => { if (await ask("Delete this comparison? The photographs are not deleted.", "Delete") && (await attempt(() => api(`transformations/${item.id}`, "DELETE"), "Deleted"))) reload(); }}>Delete</button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
