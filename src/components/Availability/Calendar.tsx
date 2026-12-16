"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { niceDate } from "@/src/lib/shared";

type Day = { date: string; status: "available" | "full" | "blocked" | "past"; slots: string[] };
type Month = { enabled: boolean; today: string; days: Day[] };

const LABEL = { available: "available", full: "fully booked", blocked: "unavailable", past: "past" };
const COLOUR = {
  available: "bg-white text-[#1d6b3a] border-[#bfe5cc] hover:bg-[#effaf2]",
  full: "bg-[#fdecef] text-[#a3324a] border-transparent line-through",
  blocked: "bg-[#eeeaf0] text-[#8a818f] border-transparent",
  past: "text-[#c2bcc6] border-transparent",
};

const shift = (month: string, by: number) => {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7);
};

/** Real availability from the server. Choosing a date is only ever a request. */
export default function Calendar({
  value,
  slot,
  onSelect,
  onDisabled,
  hideSlots,
}: {
  value: string;
  slot?: string;
  onSelect: (date: string, slot: string) => void;
  /** The owner has not switched the calendar on. */
  onDisabled?: () => void;
  /** The caller asks for the time separately. */
  hideSlots?: boolean;
}) {
  const [month, setMonth] = useState(() => (value || new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })).slice(0, 7));
  const [data, setData] = useState<Month | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    setData(null);
    setFailed(false);
    fetch(`/api/availability?month=${month}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((body) => {
        if (!current) return;
        setData(body.data);
        if (!body.data.enabled) onDisabled?.();
      })
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [month, onDisabled]);

  if (data && !data.enabled) return null;
  const chosen = data?.days.find((d) => d.date === value);
  const offset = new Date(`${month}-01T00:00:00Z`).getUTCDay();

  return (
    <div className="w-full text-[#333]">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Previous month" disabled={!data || month <= data.today.slice(0, 7)} onClick={() => setMonth(shift(month, -1))} className="p-1 disabled:opacity-30">
          <ChevronLeft size={18} />
        </button>
        <strong className="text-sm">{new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}</strong>
        <button type="button" aria-label="Next month" onClick={() => setMonth(shift(month, 1))} className="p-1">
          <ChevronRight size={18} />
        </button>
      </div>
      {failed && <p className="py-3 text-center text-sm">Could not load the calendar. Please try again or contact us.</p>}
      {!data && !failed && <p className="py-3 text-center text-sm">Loading…</p>}
      {data && (
        <div className="mt-1 grid grid-cols-7 gap-1 text-center text-xs">
          {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span key={i} className="text-[#8a818f]">{d}</span>)}
          {Array.from({ length: offset }, (_, i) => <span key={`x${i}`} />)}
          {data.days.map((day) => (
            <button
              key={day.date}
              type="button"
              disabled={day.status !== "available"}
              aria-pressed={day.date === value}
              aria-label={`${niceDate(day.date)}, ${LABEL[day.status]}`}
              onClick={() => onSelect(day.date, day.slots.length === 1 ? day.slots[0] : "")}
              className={`rounded-lg border py-2 ${day.date === value ? "!border-[#7b1fa2] !bg-[#7b1fa2] !text-white" : COLOUR[day.status]}`}
            >
              {Number(day.date.slice(8))}
            </button>
          ))}
        </div>
      )}
      {!hideSlots && chosen && chosen.slots.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Time slots">
          {chosen.slots.map((s) => (
            <button key={s} type="button" aria-pressed={slot === s} onClick={() => onSelect(chosen.date, s)} className={`rounded-full border px-3 py-1 text-xs ${slot === s ? "border-[#7b1fa2] bg-[#7b1fa2] text-white" : "border-[#ead3f1] bg-white"}`}>
              {s}
            </button>
          ))}
        </div>
      )}
      <p className="mt-2 text-[11px] leading-4 text-[#6a6270]">Availability is subject to confirmation by Lovely Looks. Selecting a date does not book it.</p>
    </div>
  );
}
