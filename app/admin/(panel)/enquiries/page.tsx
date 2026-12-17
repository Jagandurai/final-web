"use client";

import DateInput from "@/src/components/DateInput";
import Select from "@/src/components/admin/Select";

import { useEffect, useState } from "react";
import { CalendarDays, Clock, Pencil, Phone, Trash2, X } from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import { ENQUIRY_EVENT } from "@/src/components/admin/useLiveEnquiries";
import { api, ask, attempt, button, Heading, input, State, Tabs, useApi } from "@/src/components/admin/ui";
import AvailabilityTab from "@/src/components/admin/AvailabilityTab";
import { refCode, thumb, whatsappLink } from "@/src/lib/shared";

type Enquiry = {
  id: string;
  kind: "booking" | "contact";
  name: string;
  phone: string;
  service: string;
  eventDate?: string;
  slot?: string;
  message?: string;
  looks: { id: string; image_url: string }[];
  status: string;
  notes: string;
  createdAt: string;
};
const STATUSES = ["new", "confirmed", "cancelled"];
const STATUS_TONE: Record<string, string> = { new: "!bg-pink-50 !text-pink-700", contacted: "!bg-sky-50 !text-sky-700", confirmed: "!bg-emerald-50 !text-emerald-700", completed: "!bg-gray-100 !text-gray-700", cancelled: "!bg-rose-50 !text-rose-700" };
const label = (s: string) => s[0].toUpperCase() + s.slice(1);

export default function EnquiriesPage() {
  const [tab, setTab] = useState("All");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<string | null>(null);
  const { data, error, loading, reload } = useApi<{ items: Enquiry[]; total: number; pages: number }>(
    `enquiries?status=${tab === "All" || tab === "Availability" ? "" : tab.toLowerCase()}&page=${page}`,
  );
  // A push from the server: a new message arrived, or a status changed elsewhere.
  useEffect(() => {
    window.addEventListener(ENQUIRY_EVENT, reload);
    return () => window.removeEventListener(ENQUIRY_EVENT, reload);
  }, [reload]);
  const slots = (useApi<{ settings: { availability: { slots: string[] } } }>("settings").data?.settings.availability.slots ?? []).filter(Boolean);
  const save = async (id: string, change: object) => {
    if (await attempt(() => api(`enquiries/${id}`, "PATCH", change), "Saved")) reload();
  };

  const remove = async (e: Enquiry) => {
    if (!(await ask(`Delete the conversation with ${e.name}? This cannot be undone.`, "Delete"))) return;
    if (await attempt(() => api(`enquiries/${e.id}`, "DELETE"), "Conversation deleted")) reload();
  };

  return (
    <>
      <Heading title="Enquiries & Appointments" />
      <p className="mb-3 text-xs text-gray-500">Enquiries are deleted after 3 months. Upcoming appointments are kept.</p>
      <Tabs tabs={["All", ...STATUSES.map(label), "Availability"]} active={tab} onChange={(t) => { setTab(t); setPage(1); }} />
      {tab === "Availability" ? (
        <AvailabilityTab />
      ) : (
        <>
      <State loading={loading && !data} error={error} empty={data?.items.length === 0 && "No enquiries here."} />
      <div className="grid gap-3 xl:grid-cols-2">
        {data?.items.map((e) => {
          const received = new Date(e.createdAt);
          const open = editing === e.id;
          return (
          <article key={e.id} className={`rounded-2xl border bg-white p-3.5 shadow-sm ${e.status === "new" ? "border-pink-300 ring-1 ring-pink-200" : "border-[#ece6f1]"}`}>
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7b1fa2] to-[#c2185b] font-bold uppercase text-white">{e.name.charAt(0) || "?"}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-gray-900">{e.name}</p>
                <p className="truncate text-sm text-gray-500">{e.phone}</p>
              </div>
              <Select className={`${input} !w-auto !min-h-9 ${STATUS_TONE[e.status] ?? ""}`} aria-label={`Status for ${e.name}`} value={e.status} onChange={(ev) => save(e.id, { status: ev.target.value })}>
                {(STATUSES.includes(e.status) ? STATUSES : [e.status, ...STATUSES]).map((st) => <option key={st} value={st}>{label(st)}</option>)}
              </Select>
            </div>

            <div className="mt-3 space-y-1.5 text-sm">
              <p className="font-semibold text-gray-900">{e.service}</p>
              {(e.eventDate || e.slot) && (
                <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-gray-700">
                  {e.eventDate && <span className="inline-flex items-center gap-1.5"><CalendarDays size={15} aria-hidden="true" className="text-[#8e44ad]" />{e.eventDate}</span>}
                  {e.slot && <span className="inline-flex items-center gap-1.5"><Clock size={15} aria-hidden="true" className="text-[#8e44ad]" />{e.slot}</span>}
                </p>
              )}
              {e.message && <p className="whitespace-pre-line break-words text-gray-600">{e.message}</p>}
              {e.notes && !open && <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">Note: {e.notes}</p>}
              {e.looks.length > 0 && (
                <div className="flex gap-2 overflow-x-auto pt-1">
                  {e.looks.map((look) => <img key={look.id} src={thumb(look.image_url, 150)} alt={refCode(look.id)} title={refCode(look.id)} className="h-14 w-14 shrink-0 rounded-lg object-cover" />)}
                </div>
              )}
              <p className="text-xs text-gray-400"><time title={received.toLocaleString("en-IN")}>{received.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, {received.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</time></p>
            </div>

            {open && (
              <div className="mt-3 space-y-2 rounded-xl bg-[#faf6fd] p-3">
                {e.kind === "booking" && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <DateInput aria-label={`Date for ${e.name}`} className={input} defaultValue={e.eventDate} onBlur={(ev) => ev.target.value !== e.eventDate && save(e.id, { eventDate: ev.target.value })} />
                    {slots.length > 0 && (
                      <Select aria-label={`Slot for ${e.name}`} className={input} value={e.slot ?? ""} onChange={(ev) => save(e.id, { slot: ev.target.value })}>
                        <option value="">No time slot</option>
                        {slots.map((sl) => <option key={sl} value={sl}>{sl}</option>)}
                      </Select>
                    )}
                  </div>
                )}
                <textarea className={input} rows={2} aria-label="Note for your team" defaultValue={e.notes} onBlur={(ev) => ev.target.value !== e.notes && save(e.id, { notes: ev.target.value })} />
              </div>
            )}

            <div className="mt-3 flex gap-2">
              <a className="inline-flex h-10 flex-1 items-center justify-center rounded-xl bg-gradient-to-r from-[#1fa855] to-[#0f8a43] text-white shadow-md shadow-green-900/20 transition hover:brightness-110 active:scale-95" title="WhatsApp" aria-label={`WhatsApp ${e.name}`} href={whatsappLink(`Hi ${e.name}, this is Lovely Looks.`, e.phone.length === 10 ? `91${e.phone}` : e.phone)} target="_blank" rel="noopener noreferrer"><FaWhatsapp size={20} aria-hidden="true" /></a>
              <a className={`${button} !h-10 flex-1 justify-center`} title="Call" aria-label={`Call ${e.name}`} href={`tel:${e.phone}`}><Phone size={17} aria-hidden="true" /></a>
              <button type="button" className={`${button} !h-10 flex-1 justify-center`} title={open ? "Close" : "Edit date or note"} aria-label={open ? "Close editing" : `Edit ${e.name}`} aria-expanded={open} onClick={() => setEditing(open ? null : e.id)}>{open ? <X size={17} aria-hidden="true" /> : <Pencil size={17} aria-hidden="true" />}</button>
              <button type="button" className={`${button} !h-10 flex-1 justify-center !border-rose-200 !bg-rose-50 !text-rose-600 hover:!bg-rose-100`} title="Delete conversation" aria-label={`Delete conversation with ${e.name}`} onClick={() => remove(e)}><Trash2 size={17} aria-hidden="true" /></button>
            </div>
          </article>
          );
        })}
      </div>
      {data && data.pages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-3 text-sm">
          <button type="button" className={button} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          {page} of {data.pages}
          <button type="button" className={button} disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
        </>
      )}
    </>
  );
}
