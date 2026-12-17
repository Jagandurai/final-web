"use client";

import DateInput from "@/src/components/DateInput";
import Select from "@/src/components/admin/Select";

import { useEffect, useState } from "react";
import { ENQUIRY_EVENT } from "@/src/components/admin/useLiveEnquiries";
import { api, attempt, button, card, Heading, input, State, Tabs, useApi } from "@/src/components/admin/ui";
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

  return (
    <>
      <Heading title="Enquiries & Appointments" />
      <p className="mb-3 text-sm text-gray-500">Enquiries are deleted automatically after 3 months. Upcoming appointments are kept.</p>
      <Tabs tabs={["All", ...STATUSES.map(label), "Availability"]} active={tab} onChange={(t) => { setTab(t); setPage(1); }} />
      {tab === "Availability" ? (
        <AvailabilityTab />
      ) : (
        <>
      <State loading={loading && !data} error={error} empty={data?.items.length === 0 && "No enquiries here."} />
      <div className="grid gap-3 xl:grid-cols-2">
        {data?.items.map((e) => {
          const received = new Date(e.createdAt);
          return (
          <article key={e.id} className={`${card} flex flex-col gap-3 ${e.status === "new" ? "!border-pink-300 ring-1 ring-pink-200" : ""}`}>
            <div className="flex items-start gap-3">
              <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7b1fa2] to-[#c2185b] text-base font-bold uppercase text-white">{e.name.charAt(0) || "?"}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-gray-900">{e.name}</p>
                <p className="truncate text-sm text-gray-500">{e.phone}</p>
              </div>
              <Select className={`${input} !w-auto !min-h-9 ${STATUS_TONE[e.status] ?? ""}`} aria-label={`Status for ${e.name}`} value={e.status} onChange={(ev) => save(e.id, { status: ev.target.value })}>
                {(STATUSES.includes(e.status) ? STATUSES : [e.status, ...STATUSES]).map((st) => <option key={st} value={st}>{label(st)}</option>)}
              </Select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className={`rounded-full px-2.5 py-0.5 font-bold ${e.kind === "booking" ? "bg-purple-100 text-purple-800" : "bg-sky-100 text-sky-800"}`}>{e.kind === "booking" ? "Appointment" : "Message"}</span>
              <span className="min-w-0 truncate rounded-full bg-gray-100 px-2.5 py-0.5 font-semibold text-gray-700">{e.service}</span>
              {e.eventDate && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-800">{e.eventDate}</span>}
              <time className="ml-auto text-gray-500" title={received.toLocaleString("en-IN")}>{received.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, {received.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</time>
            </div>

            {e.message && <p className="whitespace-pre-line break-words rounded-xl rounded-tl-sm bg-[#f6f1fa] px-3 py-2 text-sm text-gray-800">{e.message}</p>}

            {e.kind === "booking" && (
              <div className="grid gap-2 sm:grid-cols-2">
                <DateInput  aria-label={`Date for ${e.name}`} className={input} defaultValue={e.eventDate} onBlur={(ev) => ev.target.value !== e.eventDate && save(e.id, { eventDate: ev.target.value })} />
                {slots.length > 0 && (
                  <Select aria-label={`Slot for ${e.name}`} className={input} value={e.slot ?? ""} onChange={(ev) => save(e.id, { slot: ev.target.value })}>
                    <option value="">No time slot</option>
                    {slots.map((sl) => <option key={sl} value={sl}>{sl}</option>)}
                  </Select>
                )}
              </div>
            )}
            {e.looks.length > 0 && (
              <div className="flex gap-2 overflow-x-auto">
                {e.looks.map((look) => (
                  <figure key={look.id} className="shrink-0 text-center text-xs">
                    <img src={thumb(look.image_url, 150)} alt={refCode(look.id)} className="h-16 w-16 rounded-lg object-cover" />
                    <figcaption>{refCode(look.id)}</figcaption>
                  </figure>
                ))}
              </div>
            )}

            <details className="group" open={Boolean(e.notes)}>
              <summary className="cursor-pointer list-none text-xs font-semibold text-purple-800 [&::-webkit-details-marker]:hidden">{e.notes ? "Internal notes" : "+ Add internal note"}</summary>
              <textarea className={`${input} mt-2`} rows={2} placeholder="Only your team sees this" aria-label="Internal notes" defaultValue={e.notes} onBlur={(ev) => ev.target.value !== e.notes && save(e.id, { notes: ev.target.value })} />
            </details>

            <div className="mt-auto grid grid-cols-2 gap-2">
              <a className={`${button} justify-center`} href={whatsappLink(`Hi ${e.name}, this is Lovely Looks.`, e.phone.length === 10 ? `91${e.phone}` : e.phone)} target="_blank" rel="noopener noreferrer">WhatsApp</a>
              <a className={`${button} justify-center`} href={`tel:${e.phone}`}>Call</a>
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
