"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "react-toastify";
import { Copy, CopyPlus, Eye, Images, LayoutGrid, Layers, Pencil, Plus, Power, PowerOff, Search, Share2, Trash2 } from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import { api, ask, attempt, input, State, useApi } from "@/src/components/admin/ui";
import { Banner } from "@/src/components/admin/charts";
import { shareNative } from "@/src/components/admin/CollectionParts";
import { buildMessage, thumb, whatsappLink } from "@/src/lib/shared";

type Category = { id: string; name: string; slug: string; parent: string | null; coverImage: string; description?: string; published: boolean; enabled: boolean; count: number };
type Collection = {
  id: string; name: string; token: string; active: boolean; status: "active" | "inactive" | "expired"; expiresAt: string | null; cover: string;
  imageIds: string[]; lastSharedAt: string | null; description: string; shareTitle: string; shareDescription: string; shareMessage: string;
};
type Messages = { category: string; collection: string };
type Target = { kind: "category" | "collection"; id: string; name: string; url: string; cover: string; title: string; description: string; template: string; count: number; preview: string };

const statusStyle = { active: "bg-emerald-500 text-white", inactive: "bg-gray-700 text-white", expired: "bg-amber-500 text-white" };
const statusLabel = { active: "Active", inactive: "Switched off", expired: "Expired" };
const FILTERS: [string, string][] = [["", "All"], ["active", "Active"], ["inactive", "Switched off"], ["expired", "Expired"]];

const iconBtn = "inline-flex h-10 min-w-0 flex-1 shrink-0 items-center justify-center rounded-xl border border-[#eadcf5] bg-[#faf6fd] text-[#6a1b9a] transition hover:bg-[#6a1b9a] hover:text-white active:scale-95";
const waBtn = "inline-flex h-10 min-w-0 flex-1 items-center justify-center rounded-xl bg-gradient-to-r from-[#1fa855] to-[#0f8a43] px-0 text-white shadow-md shadow-green-900/25 ring-1 ring-inset ring-white/20 transition hover:brightness-110 active:scale-95";
const textBtn = "inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#f3e8fb] px-2 text-xs font-semibold text-[#4a1063] transition hover:bg-[#e6d0f5] active:scale-95";
const dangerIcon = `${iconBtn} !h-9 !w-9 !border-rose-100 !bg-rose-50 !text-rose-600 hover:!bg-rose-600 hover:!text-white`;

export default function QuickSharePage() {
  const categories = useApi<Category[]>("categories");
  const collections = useApi<Collection[]>("collections");
  const settings = useApi<{ settings: { business: { name: string }; messages: Messages } }>("settings");
  const messages = settings.data?.settings.messages;
  const business = settings.data?.settings.business.name || "Lovely Looks";
  const covers = useApi<{ images: { image_url: string; categories?: string[] }[] }>("images?limit=200&status=published").data?.images ?? [];
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [tab, setTab] = useState<"categories" | "collections">("categories");

  const all = categories.data ?? [];
  const live = (c: Category): boolean => {
    if (!c.published || !c.enabled) return false;
    const parent = all.find((p) => p.id === c.parent);
    return !c.parent || (!!parent && live(parent));
  };
  const origin = typeof window === "undefined" ? "" : window.location.origin;

  const categoryTarget = (c: Category, cover: string): Target => ({
    kind: "category", id: c.id, name: c.name, url: `${origin}/gallery/${c.slug}`, cover, count: c.count,
    title: `${c.name} | ${business}`, description: c.description || `${c.name} makeup and hairstyle looks by ${business}.`,
    template: messages?.category ?? "", preview: `/gallery/${c.slug}`,
  });
  const collectionTarget = (c: Collection): Target => ({
    kind: "collection", id: c.id, name: c.name, url: `${origin}/collection/${c.token}`, cover: c.cover, count: c.imageIds.length,
    title: c.shareTitle || `${c.name} | ${business}`,
    description: c.shareDescription || c.description || "Explore our beautiful bridal makeup and hairstyle looks.",
    template: c.shareMessage || messages?.collection || "", preview: `/collection/${c.token}`,
  });

  // "Save and share" from the editor comes back here with ?share=<id>.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("share");
    const found = collections.data?.find((c) => c.id === id);
    if (found && messages) {
      toast.success(`“${found.name}” is saved. Tap Share on its card to send it.`);
      window.history.replaceState(null, "", "/admin/share");
    }
  }, [collections.data, messages]); // eslint-disable-line react-hooks/exhaustive-deps

  const shared = (t: Target) =>
    t.kind === "category"
      ? fetch("/api/events", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "category_share", ref: t.id }) }).catch(() => {})
      : api(`collections/${t.id}`, "PATCH", { shared: true }).then(() => collections.reload()).catch(() => {});

  const copy = async (t: Target) => {
    await navigator.clipboard.writeText(t.url);
    toast.success("Link copied");
    shared(t);
  };
  const whatsapp = (t: Target) => {
    window.open(whatsappLink(buildMessage(t.template, { url: t.url, name: t.name, category: t.name, count: t.count, business })), "_blank", "noopener");
    shared(t);
  };

  /** Opens the device share sheet (or WhatsApp where there is none) straight away. */
  const share = (t: Target) => {
    shareNative(t.title, buildMessage(t.template, { url: t.url, name: t.name, category: t.name, count: t.count, business }), t.url, t.cover);
    shared(t);
  };

  const duplicate = async (c: Collection) => {
    if (await attempt(() => api("collections", "POST", { duplicateOf: c.id }), "Collection duplicated")) collections.reload();
  };
  const remove = async (c: Collection) => {
    if (!(await ask(`Delete “${c.name}”? Its link stops working. The photographs stay in your gallery.`, "Delete"))) return;
    if (await attempt(() => api(`collections/${c.id}`, "DELETE"), "Collection deleted")) collections.reload();
  };
  const toggleActive = async (c: Collection) => {
    if (c.active && !(await ask(`Switch off the link for “${c.name}”? Customers will see “no longer available”.`, "Switch off"))) return;
    if (await attempt(() => api(`collections/${c.id}`, "PATCH", { active: !c.active }), c.active ? "Link switched off" : "Link switched on")) collections.reload();
  };

  const tile = (key: string, cover: string, name: string, meta: React.ReactNode, badge: React.ReactNode, actions: React.ReactNode) => (
    <div key={key} className="group flex flex-col overflow-hidden rounded-2xl border border-[#eadcf5] bg-white shadow-sm transition sm:hover:-translate-y-1 sm:hover:border-[#c9a4e3] sm:hover:shadow-xl">
      {/* Phone: a compact header, so many items fit on one screen. */}
      <div className="flex items-center gap-3 p-3 pb-0 sm:hidden">
        {cover ? <img src={thumb(cover, 200)} alt="" loading="lazy" className="h-16 w-16 shrink-0 rounded-xl object-cover" /> : <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#eadcf5] to-[#f9d5e5] text-[#8e44ad]"><Images size={24} aria-hidden="true" /></div>}
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-extrabold text-[#2b0a3d]">{name}</p>
          <div className="mt-0.5 text-xs font-medium text-gray-500">{meta}</div>
        </div>
        {badge}
      </div>
      {/* Tablet and desktop: the large photograph card. */}
      <div className="relative hidden overflow-hidden sm:block">
        {cover ? <img src={thumb(cover, 500)} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover transition duration-500 group-hover:scale-105" /> : <div className="flex aspect-[4/3] items-center justify-center bg-gradient-to-br from-[#eadcf5] to-[#f9d5e5] text-[#8e44ad]"><Images size={32} aria-hidden="true" /></div>}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/55 to-transparent" />
        {badge && <span className="absolute left-3 top-3">{badge}</span>}
        <p className="absolute bottom-2.5 left-3 right-3 truncate text-base font-extrabold uppercase tracking-wide text-white drop-shadow">{name}</p>
      </div>
      <div className="flex flex-1 flex-col gap-2.5 p-3">
        <div className="hidden text-xs font-medium text-gray-500 sm:block">{meta}</div>
        {actions}
      </div>
    </div>
  );

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (collections.data ?? []).filter((c) => (!status || c.status === status) && (!term || c.name.toLowerCase().includes(term)));
  }, [collections.data, q, status]);

  const grid = "grid grid-cols-1 gap-3 sm:gap-5 min-[520px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4";

  return (
    <>
      <Banner title="Quick Share" text="Send a category or collection to a customer in one tap.">
        <Link className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-5 text-sm font-bold text-[#4a1063] shadow-md hover:bg-[#f6eefb]" href="/admin/collections/new"><Plus size={16} aria-hidden="true" />Create custom selection</Link>
      </Banner>
      <State loading={categories.loading && !categories.data} error={categories.error} />

      <p className="mb-3 text-sm text-gray-600">Pick what to send, then tap the green <b className="text-[#15803d]">WhatsApp</b> button. Tap the pencil to choose your own photographs for a customer.</p>
      <div role="tablist" aria-label="What to share" className="sticky top-14 z-20 -mx-4 mb-4 grid grid-cols-2 gap-2 bg-[#f7f3fb]/95 px-4 py-2 backdrop-blur lg:top-16 lg:mx-0 lg:px-0">
        {([["categories", "Categories", LayoutGrid, all.filter(live).length], ["collections", "Customer collections", Layers, collections.data?.length ?? 0]] as const).map(([key, label, Icon, n]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-bold transition ${tab === key ? "bg-gradient-to-r from-[#7b1fa2] to-[#d81b60] text-white shadow-md" : "border border-[#eadcf5] bg-white text-[#4a1063]"}`}>
            <Icon size={16} aria-hidden="true" className="shrink-0" /><span className="truncate">{label}</span>
            <span className={`rounded-full px-1.5 text-[11px] ${tab === key ? "bg-white/25" : "bg-[#eadcf5]"}`}>{n}</span>
          </button>
        ))}
      </div>

      {tab === "categories" && (<>
      <div className={grid}>
        {all.filter(live).map((c) => {
          const parent = all.find((p) => p.id === c.parent);
          const cover = c.coverImage || covers.find((i) => i.categories?.includes(c.id))?.image_url || "";
          const t = categoryTarget(c, cover);
          return tile(c.id, cover, c.name, (
            <span className="flex items-center gap-1.5"><Images size={14} aria-hidden="true" />{parent ? `${parent.name} · ` : ""}{c.count} image{c.count === 1 ? "" : "s"}</span>
          ), null, (
            <>
              <div className="flex gap-1.5">
                <button type="button" className={waBtn} title="Send on WhatsApp" aria-label={`Send ${c.name} on WhatsApp`} onClick={() => whatsapp(t)}><FaWhatsapp size={20} aria-hidden="true" /></button>
                <button type="button" className={iconBtn} title="Copy link" aria-label={`Copy link for ${c.name}`} onClick={() => copy(t)}><Copy size={16} aria-hidden="true" /></button>
                <button type="button" className={iconBtn} title="Share" aria-label={`Share ${c.name}`} onClick={() => share(t)}><Share2 size={16} aria-hidden="true" /></button>
                <a className={iconBtn} title="View page" aria-label={`View ${c.name}`} href={t.preview} target="_blank" rel="noopener noreferrer"><Eye size={16} aria-hidden="true" /></a>
                <Link className={iconBtn} title="Customise selection" aria-label={`Customise selection for ${c.name}`} href={`/admin/collections/new?category=${c.id}`}><Pencil size={16} aria-hidden="true" /></Link>
              </div>
            </>
          ));
        })}
      </div>
      <State empty={categories.data && !all.some(live) && "No published categories yet."} />
      </>)}

      {tab === "collections" && (<>
      <div>
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:w-auto">
            <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8e44ad]" />
            <input className={`${input} !w-full !pl-10 sm:!w-56`} placeholder="Search collections" aria-label="Search collections" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        <div role="group" aria-label="Filter by status" className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
          {FILTERS.map(([value, label]) => (
            <button key={label} type="button" aria-pressed={status === value} onClick={() => setStatus(value)} className={`h-9 shrink-0 rounded-full px-4 text-sm font-semibold transition ${status === value ? "bg-gradient-to-r from-[#7b1fa2] to-[#d81b60] text-white shadow-md" : "bg-[#f3e8fb] text-[#4a1063] hover:bg-[#e6d0f5]"}`}>{label}</button>
          ))}
        </div>
      </div>
      <div className={grid}>
        {list.map((c) => {
          const t = collectionTarget(c);
          return tile(c.id, c.cover, c.name, (
            <span className="flex items-center gap-1.5"><Images size={14} aria-hidden="true" />{c.imageIds.length} image{c.imageIds.length === 1 ? "" : "s"}</span>
          ), (
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold shadow ${statusStyle[c.status]}`}>{statusLabel[c.status]}</span>
          ), (
            <>
              <div className="flex gap-1.5">
                <button type="button" className={waBtn} title="Send on WhatsApp" aria-label={`Send ${c.name} on WhatsApp`} onClick={() => whatsapp(t)}><FaWhatsapp size={20} aria-hidden="true" /></button>
                <button type="button" className={iconBtn} title="Copy link" aria-label={`Copy link for ${c.name}`} onClick={() => copy(t)}><Copy size={16} aria-hidden="true" /></button>
                <button type="button" className={iconBtn} title="Share" aria-label={`Share ${c.name}`} onClick={() => share(t)}><Share2 size={16} aria-hidden="true" /></button>
                <a className={iconBtn} title="View page" aria-label={`View ${c.name}`} href={t.preview} target="_blank" rel="noopener noreferrer"><Eye size={16} aria-hidden="true" /></a>
              </div>
              <div className="flex gap-1.5 border-t border-[#f1e8f7] pt-3">
                <Link className={textBtn} href={`/admin/collections/${c.id}`}><Pencil size={14} aria-hidden="true" />Edit</Link>
                <button type="button" className={textBtn} onClick={() => duplicate(c)}><CopyPlus size={14} aria-hidden="true" />Duplicate</button>
                <button type="button" className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition active:scale-95 ${c.active ? "border-amber-300 bg-amber-100 text-amber-800 hover:bg-amber-500 hover:text-white" : "border-emerald-300 bg-emerald-100 text-emerald-800 hover:bg-emerald-600 hover:text-white"}`} title={c.active ? "Switch off link" : "Switch on link"} aria-label={c.active ? `Switch off ${c.name}` : `Switch on ${c.name}`} onClick={() => toggleActive(c)}>{c.active ? <PowerOff size={16} aria-hidden="true" /> : <Power size={16} aria-hidden="true" />}</button>
                <button type="button" className={dangerIcon} title="Delete" aria-label={`Delete ${c.name}`} onClick={() => remove(c)}><Trash2 size={15} aria-hidden="true" /></button>
              </div>
            </>
          ));
        })}
      </div>
      <State empty={collections.data && !list.length && (collections.data.length ? "No collections match." : "No collections yet. Tap “Create custom selection” above to make one.")} />
      </>)}

    </>
  );
}
