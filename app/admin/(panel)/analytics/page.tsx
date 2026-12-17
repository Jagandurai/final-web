"use client";

import DateInput from "@/src/components/DateInput";
import { useEffect, useState } from "react";
import { Download, Loader2, RefreshCw } from "lucide-react";
import { toast } from "react-toastify";
import { CalendarCheck, Eye, FolderOpen, Heart, Images, Link2, MessageCircle, MessageSquare, Share2, Sparkles, Bot, BookImage } from "lucide-react";
import { addDays, Banner, Bars, NoData, today, Topics, Trend } from "@/src/components/admin/charts";
import { api, card, Field, input, State, useApi } from "@/src/components/admin/ui";
import { thumb } from "@/src/lib/shared";
import { downloadAnalyticsPdf } from "@/src/components/admin/analyticsPdf";

type Named = { name: string; count: number };
type Pictured = { id: string; url: string; count: number };
type Analytics = {
  from: string;
  to: string;
  totals: Record<string, number>;
  enquiries: number;
  viewedCategories: Named[];
  sharedCategories: Named[];
  viewedImages: Pictured[];
  shortlistedImages: Pictured[];
  likedImages: Pictured[];
  assistantServices: Named[];
  assistantOccasions: Named[];
  assistantLooks: Named[];
  assistantTaps: Named[];
  assistantAsked: Named[];
  assistantUnlisted: Named[];
};

// Related numbers sit together, so the page is read one topic at a time.
const groups = [
  ["Gallery", [["gallery_view", "Gallery page views", Eye], ["category_view", "Category views", FolderOpen], ["image_view", "Image views", Images], ["album_view", "Album views", BookImage], ["favorite", "Favourites", Heart]]],
  ["Sharing", [["category_share", "Category shares", Share2], ["collection_share", "Collection shares", Link2], ["collection_view", "Collection visits", Eye]]],
  ["Enquiries", [["whatsapp_click", "WhatsApp enquiry clicks", MessageCircle], ["appointment", "Appointment requests", CalendarCheck], ["enquiries", "Enquiry records", MessageSquare]]],
  ["Beauty assistant", [["assistant_session", "Sessions", Bot], ["assistant_booked", "Appointments confirmed", CalendarCheck], ["assistant_request", "Requests to review", MessageSquare], ["assistant_recommend", "Looks recommended", Sparkles], ["assistant_view", "Gallery opened from chat", Eye]]],
] as const;

/** The path from opening the chat to booking, in the order a customer takes it. */
const assistantSteps = (totals: Record<string, number>): [string, number][] => [
  ["Opened the assistant", totals.assistant_session ?? 0],
  ["Reached choosing a date", totals.assistant_date ?? 0],
  ["Sent a booking or request", (totals.assistant_booked ?? 0) + (totals.assistant_request ?? 0)],
];
const assistantLists = (data: Analytics): [title: string, rows: Named[], empty: string][] => [
  ["Most booked services", data.assistantServices, "No bookings from the chat between these dates."],
  ["Bookings by occasion", data.assistantOccasions, "No bookings with an occasion yet."],
  ["Looks opened in the gallery", data.assistantLooks, "Nobody opened the gallery from the chat."],
  ["Most tapped buttons", data.assistantTaps, "No buttons tapped between these dates."],
  ["Asked for by typing", data.assistantAsked, "No typed requests between these dates."],
  ["Asked for, not offered yet", data.assistantUnlisted, "Nothing requested that is missing."],
];

function AssistantUsage({ data }: { data: Analytics }) {
  const steps = assistantSteps(data.totals);
  const opened = steps[0][1];
  const summary: [string, number][] = [
    ["Appointments confirmed", data.totals.assistant_booked ?? 0],
    ["Requests waiting for you", data.totals.assistant_request ?? 0],
    ["Buttons tapped", data.assistantTaps.length ? data.assistantTaps.reduce((n, r) => n + r.count, 0) : 0],
    ["Messages typed", data.totals.assistant_message ?? 0],
  ];
  return (
    <section className="space-y-4">
      <div className={card}>
        <h2 className="mb-1 text-sm font-bold">Beauty assistant: from chat to booking</h2>
        <p className="mb-4 text-xs text-gray-500">Counts only. No visitor names, numbers or messages are stored.</p>
        <ol className="space-y-3">
          {steps.map(([label, value], i) => {
            const share = opened ? Math.min(100, Math.round((value / opened) * 100)) : 0;
            return (
              <li key={label} className="text-sm">
                <p className="flex justify-between gap-2">
                  <span className="font-semibold">{i + 1}. {label}</span>
                  <span className="tabular-nums text-gray-600">{value}{i > 0 && opened > 0 ? ` · ${share}%` : ""}</span>
                </p>
                <div className="mt-1 h-3 rounded-full bg-[#f1ebf5]">
                  <div className="h-full rounded-full bg-[linear-gradient(90deg,#7b1fa2,#d81b60)]" style={{ width: `${share}%` }} />
                </div>
              </li>
            );
          })}
        </ol>
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {summary.map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-[#f8f4fb] px-4 py-3">
              <p className="text-xs font-semibold text-[#6a1b9a]">{label}</p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">{value}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {assistantLists(data).map(([title, rows, empty]) => <Bars key={title} title={title} rows={rows} empty={empty} />)}
      </div>
    </section>
  );
}

export default function AnalyticsPage() {
  const [range, setRange] = useState(() => ({ from: addDays(today(), -6), to: today() }));
  const [tick, setTick] = useState(0); // every change quietly reloads the numbers and the chart
  const [live, setLive] = useState(true);
  const [topic, setTopic] = useState("Gallery");
  const [updated, setUpdated] = useState<Date | null>(null);
  const { data, error, loading } = useApi<Analytics>(`analytics?from=${range.from}&to=${range.to}&_=${tick}`);
  const [making, setMaking] = useState(false);
  const business = useApi<{ settings: { business: { name: string } } }>("settings").data?.settings.business.name || "Lovely Looks";

  const refresh = () => setTick((n) => n + 1);

  // Live updates: check again every 15 seconds while this tab is open and visible, and as soon as you come back to it.
  useEffect(() => {
    if (!live) return;
    const check = () => document.visibilityState === "visible" && setTick((n) => n + 1);
    const timer = setInterval(check, 15000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [live]);
  useEffect(() => { if (data) setUpdated(new Date()); }, [data]);

  const download = async () => {
    if (!data) return;
    setMaking(true);
    try {
      const daily = await api<{ date: string; count: number }[]>(`dashboard/views?from=${range.from}&to=${range.to}`).catch(() => []);
      await downloadAnalyticsPdf({
        business,
        from: range.from,
        to: range.to,
        groups: groups.map(([title, items]) => {
          const rows = items.map(([type, label]) => [label, type === "enquiries" ? data.enquiries : (data.totals[type] ?? 0)] as [string, number]);
          return { title, rows, total: title === "Enquiries" ? data.enquiries : rows.reduce((n, r) => n + r[1], 0) };
        }),
        daily,
        assistant: assistantSteps(data.totals),
        lists: [
          { title: "Most viewed categories", rows: data.viewedCategories.map((r) => [r.name, r.count]) },
          { title: "Most shared categories", rows: data.sharedCategories.map((r) => [r.name, r.count]) },
          ...assistantLists(data).map(([title, rows]) => ({ title: `Assistant: ${title.toLowerCase()}`, rows: rows.map((r): [string, number] => [r.name, r.count]) })),
        ],
        photos: [
          { title: "Most viewed photographs", rows: data.viewedImages.map((r) => [r.id, r.count]) },
          { title: "Most shortlisted photographs", rows: data.shortlistedImages.map((r) => [r.id, r.count]) },
          { title: "Most liked photographs (favourites)", rows: data.likedImages.map((r) => [r.id, r.count]) },
        ],
      });
      toast.success("Report downloaded");
    } catch (e) {
      toast.error(`Could not create the PDF: ${(e as Error).message}`);
    } finally {
      setMaking(false);
    }
  };

  const choose = (key: "from" | "to", value: string) => {
    if (!value) return;
    const next = { ...range, [key]: value };
    // A start after the end collapses to the day just chosen.
    setRange(next.from > next.to ? { from: value, to: value } : next);
  };

  return (
    <>
      <Banner title="Analytics" text="How visitors use your gallery, for the dates you choose." />
      <div className={`${card} mb-6 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end`}>
        <Field label="From"><DateInput  className={input} max={today()} value={range.from} onChange={(e) => choose("from", e.target.value)} /></Field>
        <Field label="To"><DateInput  className={input} max={today()} value={range.to} onChange={(e) => choose("to", e.target.value)} /></Field>
        <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-auto sm:ml-auto">
          <button type="button" role="switch" aria-checked={live} onClick={() => setLive((v) => !v)} title={live ? "Updating automatically every 15 seconds. Tap to pause." : "Paused. Tap to update automatically."} className={`inline-flex h-11 items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition active:scale-95 sm:h-10 ${live ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-gray-200 bg-gray-50 text-gray-500"}`}>
            <span className="relative flex h-2.5 w-2.5">
              {live && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />}
              <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${live ? "bg-emerald-500" : "bg-gray-400"}`} />
            </span>
            {live ? "Live" : "Paused"}
            {updated && <span className="hidden text-xs font-medium opacity-70 min-[420px]:inline">· {updated.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>}
          </button>
          <button type="button" onClick={refresh} disabled={loading} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[#eadcf5] bg-[#faf6fd] px-4 text-sm font-semibold text-[#4a1063] transition hover:bg-[#f3e8fb] active:scale-95 disabled:opacity-60 sm:h-10 sm:flex-none" title="Reload the latest numbers">
            <RefreshCw size={16} aria-hidden="true" className={loading ? "animate-spin" : ""} />Refresh
          </button>
          <button type="button" onClick={download} disabled={!data || making} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#7b1fa2] to-[#d81b60] px-4 text-sm font-bold text-white shadow-md transition hover:brightness-110 active:scale-95 disabled:opacity-60 sm:h-10 sm:flex-none" title="Download a PDF of the dates shown">
            {making ? <Loader2 size={16} aria-hidden="true" className="animate-spin" /> : <Download size={16} aria-hidden="true" />}{making ? "Preparing…" : "Download PDF"}
          </button>
        </div>
      </div>
      <State loading={loading && !data} error={error} />
      {data && (
        <div className="space-y-6">
          <Topics
            onSelect={setTopic}
            topics={groups.map(([title, items]) => {
              const rows = items.map(([type, label, icon]) => ({ label, icon, value: type === "enquiries" ? data.enquiries : (data.totals[type] ?? 0) }));
              // Enquiries are headlined by real records; clicks and requests are only attempts.
              const total = title === "Enquiries" ? data.enquiries : rows.reduce((sum, r) => sum + r.value, 0);
              return { title, rows, total };
            })}
          />
          <p className="text-xs text-gray-500">A WhatsApp click is an enquiry attempt, not a confirmed booking.</p>
          <Trend refresh={tick} fixed={range} />
          {topic === "Beauty assistant" && <AssistantUsage data={data} />}
          <div className="grid gap-4 md:grid-cols-2">
            <Bars title="Most viewed categories" rows={data.viewedCategories} empty="No category views between these dates." />
            <Bars title="Most shared categories" rows={data.sharedCategories} empty="No category shares between these dates." />
            {(
              [
                ["Most viewed photographs", "Opened the most", data.viewedImages, Eye],
                ["Most shortlisted photographs", "Hearted or picked into a collection", data.shortlistedImages, Link2],
                ["Most liked photographs (favourites)", "Hearted by visitors in the gallery", data.likedImages, Heart],
              ] as const
            ).map(([title, note, rows, Icon]) => (
              <div key={title} className={`${card} min-w-0 md:col-span-2`}>
                <div className="mb-3 flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#7b1fa2] to-[#d81b60] text-white"><Icon size={17} aria-hidden="true" /></span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-sm font-bold">{title}</h2>
                    <p className="truncate text-xs text-gray-500">{note}</p>
                  </div>
                  {rows.length > 0 && <span className="rounded-full bg-[#eadcf5] px-2.5 py-0.5 text-xs font-bold text-[#4a1063]">Top {rows.length}</span>}
                </div>
                {rows.length > 0 && (
                  <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2 [scrollbar-width:thin]">
                    {rows.map((r, i) => (
                      <figure key={r.id} className="relative w-28 shrink-0 snap-start sm:w-32">
                        <img src={thumb(r.url, 300)} alt="" loading="lazy" className="aspect-[3/4] w-full rounded-xl object-cover" />
                        <span className="absolute left-1.5 top-1.5 rounded-full bg-[#220a31]/85 px-2 py-0.5 text-[10px] font-bold text-[#f6dfae]">#{i + 1}</span>
                        <figcaption className="mt-1.5 flex items-center justify-center gap-1 rounded-full bg-[#f3e8fb] px-2 py-0.5 text-xs font-bold text-[#4a1063]">
                          <Icon size={11} aria-hidden="true" />{r.count}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                )}
                {!rows.length && <NoData text="No photographs between these dates." />}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
