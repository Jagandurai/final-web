"use client";

import DateInput from "@/src/components/DateInput";
import { useEffect, useState } from "react";
import Calendar from "@/src/components/Availability/Calendar";
import { api, attempt, button, card, Check, Field, input, primary, State, useApi } from "@/src/components/admin/ui";
import type { SiteSettings } from "@/src/content/defaults";
import { businessToday } from "@/src/lib/shared";

type Rules = SiteSettings["availability"];
type Booking = { id: string; name: string; phone: string; service: string; eventDate?: string; slot?: string };

export default function AvailabilityTab() {
  const settings = useApi<{ settings: { availability: Rules } }>("settings");
  const confirmed = useApi<{ items: Booking[] }>("enquiries?status=confirmed");
  const [rules, setRules] = useState<Rules | null>(null);
  const [date, setDate] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (settings.data) setRules(settings.data.settings.availability);
  }, [settings.data]);

  if (!rules) return <State loading={settings.loading} error={settings.error} />;
  const set = (change: Partial<Rules>) => setRules({ ...rules, ...change });
  const save = async (next: Rules) => {
    if (await attempt(() => api("settings/availability", "PATCH", { availability: next }), "Availability saved")) {
      settings.reload();
      setVersion((v) => v + 1);
    }
  };
  const today = businessToday();
  const upcoming = (confirmed.data?.items ?? []).filter((b) => (b.eventDate ?? "") >= today).sort((a, b) => a.eventDate!.localeCompare(b.eventDate!));

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <form
        className={`${card} space-y-3`}
        onSubmit={(e) => {
          e.preventDefault();
          save(rules);
        }}
      >
        <Check label="Show the availability calendar to customers" checked={rules.enabled} onChange={(enabled) => set({ enabled })} />
        <p className="text-xs text-gray-500">Set your working days, holidays and capacity before switching this on. Customers can only request dates; you confirm them.</p>
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Working days</legend>
          <div className="flex flex-wrap gap-3">
            {Object.entries(rules.workingDays).map(([day, on]) => (
              <Check key={day} label={day[0].toUpperCase() + day.slice(1, 3)} checked={on} onChange={(v) => set({ workingDays: { ...rules.workingDays, [day]: v } })} />
            ))}
          </div>
        </fieldset>
        <Field label="Appointments per slot (or per day without slots)">
          <input type="number" min={1} max={50} className={input} value={rules.capacity} onChange={(e) => set({ capacity: Number(e.target.value) })} />
        </Field>
        <Field label="Time slots (optional)" hint="One per line, for example 9:00 AM.">
          <textarea className={input} rows={3} value={rules.slots.join("\n")} onChange={(e) => set({ slots: e.target.value.split("\n") })} />
        </Field>
        <Check label="Pending requests also count against capacity" checked={rules.pendingBlocks} onChange={(pendingBlocks) => set({ pendingBlocks })} />
        <div>
          <p className="mb-1 text-sm font-medium">Holidays and blocked dates</p>
          {rules.blocked.map((range, i) => {
            const change = (patch: Partial<typeof range>) => set({ blocked: rules.blocked.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
            return (
              <div key={i} className="mb-2 flex flex-wrap items-center gap-2">
                <DateInput  aria-label="Blocked from" className={`${input} !w-auto`} value={range.from} onChange={(e) => change({ from: e.target.value })} />
                <DateInput  aria-label="Blocked to" className={`${input} !w-auto`} value={range.to} onChange={(e) => change({ to: e.target.value })} />
                <input placeholder="Note" aria-label="Note" className={`${input} !w-28`} value={range.note} onChange={(e) => change({ note: e.target.value })} />
                <button type="button" className={button} onClick={() => set({ blocked: rules.blocked.filter((_, j) => j !== i) })}>Remove</button>
              </div>
            );
          })}
          <button type="button" className={button} onClick={() => set({ blocked: [...rules.blocked, { from: today, to: "", note: "" }] })}>Block a date or range</button>
        </div>
        <Field label="Extra open dates (optional)" hint="yyyy-mm-dd, one per line. Opens a date that falls on a weekly day off.">
          <textarea className={input} rows={2} value={rules.openDates.join("\n")} onChange={(e) => set({ openDates: e.target.value.split("\n") })} />
        </Field>
        <button className={primary}>Save availability</button>
      </form>

      <div className="space-y-4">
        <div className={card}>
          <h2 className="mb-2 text-sm font-bold">Calendar as customers see it</h2>
          {settings.data?.settings.availability.enabled ? (
            <>
              <Calendar key={version} value={date} onSelect={setDate} />
              {date && (
                <button type="button" className={`${button} mt-2`} onClick={() => save({ ...rules, blocked: [...rules.blocked, { from: date, to: "", note: "" }] })}>
                  Mark {date} unavailable
                </button>
              )}
            </>
          ) : (
            <p className="text-sm text-gray-500">Switched off. Booking forms show a plain date field.</p>
          )}
        </div>
        <div className={card}>
          <h2 className="mb-2 text-sm font-bold">Upcoming confirmed appointments</h2>
          {upcoming.map((b) => (
            <p key={b.id} className="border-b py-1 text-sm">{b.eventDate} {b.slot} · {b.name} · {b.phone} · {b.service}</p>
          ))}
          <State loading={confirmed.loading && !confirmed.data} empty={!upcoming.length && "None yet."} />
          <p className="mt-2 text-xs text-gray-500">Change a status or date from the enquiry tabs.</p>
        </div>
      </div>
    </div>
  );
}
