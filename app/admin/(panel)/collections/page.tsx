"use client";

import DateInput from "@/src/components/DateInput";
import { useMemo, useState } from "react";
import { toast } from "react-toastify";
import { ArrowRight, Calendar, Copy, Eye, ExternalLink, ImagePlus, Images, MessageCircle, Pencil, Power, PowerOff, Plus, Trash2, X, CopyPlus, Check } from "lucide-react";
import { api, attempt, input, Modal, primary, State, Tabs, useApi, ask } from "@/src/components/admin/ui";
import { Banner } from "@/src/components/admin/charts";
import Picker, { type PickedImage } from "@/src/components/admin/Picker";
import { usePhotoUrls } from "@/src/components/admin/parts";
import Link from "next/link";
import { FaWhatsapp } from "react-icons/fa";
import { fillTemplate, SITE_URL, thumb, whatsappLink } from "@/src/lib/shared";

type Collection = {
  id: string;
  name: string;
  customerRef: string;
  token: string;
  imageIds: string[];
  coverId: string | null;
  cover: string;
  active: boolean;
  expiresAt: string | null;
  views: number;
  createdAt?: string;
};
const link = (token: string) => `${window.location.origin || SITE_URL}/collection/${token}`;
const when = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");
const day = (d: Date) => d.toISOString().slice(0, 10);

const iconBtn = "inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#eadcf5] bg-[#faf6fd] text-[#6a1b9a] transition hover:bg-[#6a1b9a] hover:text-white active:scale-95 disabled:opacity-50";
const softBtn = "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition active:scale-95";
const cardCls = "group overflow-hidden rounded-2xl border border-[#eadcf5] bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-[#c9a4e3] hover:shadow-lg";

function Chip({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#f6eefb] px-2 py-1 text-xs font-semibold text-[#4a1063]">{icon}{children}</span>;
}

function Cover({ src, className }: { src: string; className: string }) {
  return src ? (
    <img src={thumb(src, 400)} alt="" className={`${className} object-cover`} />
  ) : (
    <div aria-hidden="true" className={`${className} flex items-center justify-center bg-gradient-to-br from-[#eadcf5] to-[#f9d5e5] text-[#8e44ad]`}><Images size={28} /></div>
  );
}

/** Add or remove photographs of a collection without opening the full editor. */
function PhotoManager({ collection, onClose, onSaved }: { collection: Collection; onClose: () => void; onSaved: () => void }) {
  const [ids, setIds] = useState(collection.imageIds);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const { urls, remember, ensure } = usePhotoUrls(collection.imageIds);
  const dirty = JSON.stringify(ids) !== JSON.stringify(collection.imageIds);

  const toggle = (image: PickedImage) => {
    remember(image);
    setIds((cur) => (cur.includes(image.id) ? cur.filter((i) => i !== image.id) : [...cur, image.id]));
  };
  const toggleMany = (images: PickedImage[], add: boolean) => {
    images.forEach(remember);
    const picked = images.map((i) => i.id);
    setIds((cur) => (add ? [...new Set([...cur, ...picked])] : cur.filter((i) => !picked.includes(i))));
    if (add) ensure(picked.filter((id) => !urls[id]));
  };
  const save = async () => {
    setSaving(true);
    const ok = await attempt(() => api(`collections/${collection.id}`, "PATCH", { imageIds: ids }), "Photographs updated");
    setSaving(false);
    if (ok) {
      onSaved();
      onClose();
    }
  };

  return (
    <Modal title={`Photographs in “${collection.name}”`} onClose={onClose}>
      <div className="space-y-4 pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-[#2b0a3d]">{ids.length} photograph{ids.length === 1 ? "" : "s"}</p>
          <button type="button" className={`${softBtn} ${adding ? "bg-[#f3e8fb] text-[#4a1063]" : "bg-gradient-to-r from-[#7b1fa2] to-[#d81b60] text-white shadow-md"}`} onClick={() => setAdding((a) => !a)}>
            {adding ? <Check size={16} /> : <ImagePlus size={16} />}
            {adding ? "Done adding" : "Add photos"}
          </button>
        </div>

        {adding && (
          <div className="rounded-2xl border border-[#eadcf5] bg-[#faf6fd] p-3">
            <p className="mb-2 text-xs text-gray-600">Tick a photograph to add it. Tick it again to take it out.</p>
            <Picker chosen={ids} onToggle={toggle} onToggleMany={toggleMany} />
          </div>
        )}

        {ids.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[#d9c3ea] p-8 text-center text-sm text-gray-500">No photographs. A collection needs at least one, so add some before saving.</p>
        ) : (
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            {ids.map((id, index) => (
              <li key={id} className="group/photo relative overflow-hidden rounded-xl border border-[#eadcf5] bg-[#f6f1f9]">
                {urls[id] ? <img src={thumb(urls[id], 240)} alt="" className="aspect-[4/5] w-full object-cover" /> : <div className="aspect-[4/5] animate-pulse bg-gray-100" />}
                <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 text-[10px] font-bold text-white">{index + 1}</span>
                <button
                  type="button"
                  aria-label="Remove from collection"
                  title="Remove"
                  onClick={() => setIds((cur) => cur.filter((i) => i !== id))}
                  className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-rose-600 shadow transition hover:bg-rose-600 hover:text-white"
                >
                  <X size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-gray-500">Removing only takes a photograph out of this collection. The gallery is not changed.</p>

        <div className="sticky bottom-0 -mx-4 flex justify-end gap-2 border-t border-[#ece6f1] bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
          <button type="button" className={`${softBtn} bg-gray-100 text-gray-700 hover:bg-gray-200`} onClick={onClose}>Cancel</button>
          <button type="button" className={primary} disabled={!dirty || !ids.length || saving} onClick={save}>{saving ? "Saving…" : "Save changes"}</button>
        </div>
      </div>
    </Modal>
  );
}

/** Links customers created themselves by sharing their selections. */
function Shared() {
  const { data, error, loading, reload } = useApi<Collection[]>("collections?kind=share");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [preset, setPreset] = useState("all");

  const apply = (key: string, days?: number) => {
    setPreset(key);
    if (days === undefined) {
      setFrom("");
      setTo("");
    } else {
      const end = new Date();
      const start = new Date();
      start.setDate(end.getDate() - (days - 1));
      setFrom(day(start));
      setTo(day(end));
    }
  };

  const shown = useMemo(() => {
    const lo = from ? new Date(`${from}T00:00:00`).getTime() : -Infinity;
    const hi = to ? new Date(`${to}T23:59:59.999`).getTime() : Infinity;
    return (data ?? []).filter((c) => {
      const t = c.createdAt ? new Date(c.createdAt).getTime() : NaN;
      return Number.isNaN(t) ? !from && !to : t >= lo && t <= hi;
    });
  }, [data, from, to]);
  const views = shown.reduce((n, c) => n + c.views, 0);
  const photos = shown.reduce((n, c) => n + c.imageIds.length, 0);
  const filtered = Boolean(from || to);

  const presets: [string, string, number?][] = [["today", "Today", 1], ["7", "Last 7 days", 7], ["30", "Last 30 days", 30], ["all", "All time"]];

  return (
    <>
      <div className="mb-4 rounded-2xl border border-[#eadcf5] bg-white p-3 shadow-sm sm:p-4">
        <div className="flex flex-col gap-2 sm:gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:gap-2 sm:px-0 [&::-webkit-scrollbar]:hidden" role="group" aria-label="Quick date ranges">
            {presets.map(([key, label, days]) => (
              <button key={key} type="button" onClick={() => apply(key, days)} className={`h-8 shrink-0 whitespace-nowrap rounded-full px-3 text-xs font-semibold transition sm:h-10 sm:rounded-xl sm:px-3.5 sm:text-sm ${preset === key && (key === "all" ? !filtered : filtered) ? "bg-gradient-to-r from-[#7b1fa2] to-[#d81b60] text-white shadow-md" : "bg-[#f3e8fb] text-[#4a1063] hover:bg-[#e6d0f5]"}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <div className="grid min-w-0 flex-1 grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:flex-none sm:gap-2 sm:grid-cols-[11rem_auto_11rem]">
              <DateInput  aria-label="Start date" title="Start date" className={`${input} min-w-0 !min-h-9 !px-2 !text-xs sm:!min-h-11 sm:!px-2.5 sm:!text-sm`} value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPreset("custom"); }} />
              <ArrowRight size={16} aria-hidden="true" className="text-[#8e44ad]" />
              <DateInput  aria-label="End date" title="End date" className={`${input} min-w-0 !min-h-9 !px-2 !text-xs sm:!min-h-11 sm:!px-2.5 sm:!text-sm`} value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPreset("custom"); }} />
            </div>
            {filtered && <button type="button" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 transition hover:bg-rose-100" title="Clear dates" aria-label="Clear dates" onClick={() => apply("all")}><X size={16} aria-hidden="true" /></button>}
          </div>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[#f1e8f7] pt-3 sm:mt-4 sm:gap-3 sm:pt-4">
          {[["Shared links", shown.length], ["Photographs", photos], ["Total views", views]].map(([label, value]) => (
            <div key={label}>
              <p className="bg-gradient-to-r from-[#6a1b9a] to-[#c2185b] bg-clip-text text-xl font-extrabold text-transparent sm:text-2xl">{value}</p>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500 sm:text-xs">{label}</p>
            </div>
          ))}
        </div>
      </div>

      <State loading={loading && !data} error={error} empty={data?.length === 0 && "No customer selections shared yet."} />
      {data && data.length > 0 && shown.length === 0 && <p className="rounded-2xl border border-dashed border-[#d9c3ea] bg-white p-8 text-center text-sm text-gray-500">No shared links in this period.</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {shown.map((c) => (
          <div key={c.id} className={`${cardCls} flex items-center gap-4 p-3`}>
            <Cover src={c.cover} className="h-20 w-20 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap gap-1.5">
                <Chip icon={<Images size={13} />}>{c.imageIds.length} photo{c.imageIds.length === 1 ? "" : "s"}</Chip>
                <Chip icon={<Eye size={13} />}>{c.views} view{c.views === 1 ? "" : "s"}</Chip>
              </p>
              {c.createdAt && <p className="mt-2 flex items-center gap-1.5 text-xs text-gray-500"><Calendar size={13} />Shared {when(c.createdAt)}</p>}
            </div>
            <div className="flex gap-1.5">
              <a className={iconBtn} href={`/collection/${c.token}`} target="_blank" rel="noopener noreferrer" aria-label="View shared link" title="View"><ExternalLink size={16} /></a>
              <button type="button" className={`${iconBtn} !border-rose-100 !bg-rose-50 !text-rose-600 hover:!bg-rose-600 hover:!text-white`} aria-label="Delete shared link" title="Delete" onClick={async () => { if (await ask("Delete this shared link? It stops working.", "Delete") && (await attempt(() => api(`collections/${c.id}`, "DELETE"), "Deleted"))) reload(); }}>
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

export default function CollectionsPage() {
  const [tab, setTab] = useState("My collections");
  const { data, error, loading, reload } = useApi<Collection[]>("collections");
  const settings = useApi<{ settings: { messages: { collection: string } } }>("settings").data?.settings;
  const [managing, setManaging] = useState<Collection | null>(null);

  const shared = (c: Collection) => api(`collections/${c.id}`, "PATCH", { shared: true }).catch(() => {});

  return (
    <>
      <Banner title="Customer Collections" text="Hand-picked looks to send to a customer as one link.">
        <Link className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-5 text-sm font-bold text-[#4a1063] shadow-md hover:bg-[#f6eefb]" href="/admin/collections/new"><Plus size={16} />New collection</Link>
      </Banner>
      <Tabs tabs={["My collections", "Shared by customers"]} active={tab} onChange={setTab} />
      {tab === "Shared by customers" && <Shared />}
      <div hidden={tab !== "My collections"}>
        <State loading={loading && !data} error={error} empty={data?.length === 0 && "No collections yet."} />
        <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
          {data?.map((c) => {
            const expired = c.expiresAt && new Date(c.expiresAt) < new Date();
            const live = !expired && c.active;
            const tool = "!h-9 !w-9 !rounded-lg";
            return (
              <div key={c.id} className={`${cardCls} flex flex-col`}>
                <div className="flex items-center gap-3 p-3">
                  <div className="relative shrink-0">
                    <Cover src={c.cover} className="h-16 w-16 rounded-xl ring-2 ring-[#eadcf5] sm:h-[72px] sm:w-[72px]" />
                    <button type="button" onClick={() => setManaging(c)} aria-label={`Add or remove photographs in ${c.name}`} title="Add or remove photos" className="absolute -bottom-1.5 -right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#7b1fa2] to-[#d81b60] text-white shadow-md transition hover:scale-110">
                      <ImagePlus size={14} />
                    </button>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-bold text-[#2b0a3d]">{c.name}</p>
                    {c.customerRef && <p className="truncate text-xs text-gray-500">{c.customerRef}</p>}
                    <p className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <Chip icon={<Images size={12} />}>{c.imageIds.length}</Chip>
                      <Chip icon={<Eye size={12} />}>{c.views}</Chip>
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${live ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${live ? "bg-emerald-500" : "bg-amber-500"}`} />
                        {expired ? "Expired" : c.active ? "Active" : "Inactive"}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-[#f1e8f7] bg-[#fcfaff] px-3 py-2">
                  <button type="button" className={`${softBtn} !h-9 flex-1 !px-2 bg-[#f3e8fb] text-[#4a1063] hover:bg-[#e6d0f5]`} onClick={() => setManaging(c)}><ImagePlus size={15} /><span>Photos</span></button>
                  <Link className={`${softBtn} !h-9 flex-1 !px-2 bg-[#f3e8fb] text-[#4a1063] hover:bg-[#e6d0f5]`} href={`/admin/collections/${c.id}`}><Pencil size={15} /><span>Edit</span></Link>
                  <span className="ml-auto flex w-full items-center justify-between gap-1 min-[1700px]:w-auto min-[1700px]:justify-end">
                    <button type="button" className={`${iconBtn} ${tool}`} aria-label="Copy link" title="Copy link" onClick={async () => { await navigator.clipboard.writeText(link(c.token)); toast.success("Link copied"); shared(c); }}><Copy size={15} /></button>
                    <a className={`${iconBtn} ${tool} !text-green-700`} aria-label="Share on WhatsApp" title="WhatsApp" target="_blank" rel="noopener noreferrer" href={whatsappLink(fillTemplate(settings?.messages.collection ?? "", link(c.token), c.name))} onClick={() => shared(c)}><FaWhatsapp size={16} /></a>
                    <a className={`${iconBtn} ${tool}`} aria-label="Preview" title="Preview" target="_blank" rel="noopener noreferrer" href={`/collection/${c.token}`}><ExternalLink size={15} /></a>
                    <button type="button" className={`${iconBtn} ${tool}`} aria-label="Duplicate" title="Duplicate" onClick={async () => (await attempt(() => api("collections", "POST", { duplicateOf: c.id }), "Duplicated")) && reload()}><CopyPlus size={15} /></button>
                    <button type="button" className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition active:scale-95 ${c.active ? "border-amber-300 bg-amber-100 text-amber-800 hover:bg-amber-500 hover:text-white" : "border-emerald-300 bg-emerald-100 text-emerald-800 hover:bg-emerald-600 hover:text-white"}`} aria-label={c.active ? "Deactivate link" : "Activate link"} title={c.active ? "Deactivate" : "Activate"} onClick={async () => (await attempt(() => api(`collections/${c.id}`, "PATCH", { active: !c.active }), c.active ? "Link turned off" : "Link turned on")) && reload()}>{c.active ? <PowerOff size={15} /> : <Power size={15} />}</button>
                    <button type="button" className={`${iconBtn} ${tool} !border-rose-100 !bg-rose-50 !text-rose-600 hover:!bg-rose-600 hover:!text-white`} aria-label="Delete collection" title="Delete" onClick={async () => { if (await ask(`Delete “${c.name}”? Its link stops working; photographs stay.`, "Delete") && (await attempt(() => api(`collections/${c.id}`, "DELETE"), "Deleted"))) reload(); }}><Trash2 size={15} /></button>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {managing && <PhotoManager collection={managing} onClose={() => setManaging(null)} onSaved={reload} />}
    </>
  );
}
