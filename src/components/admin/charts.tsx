"use client";

import DateInput from "@/src/components/DateInput";
import { useState, type ReactNode } from "react";
import { BarChart3, type LucideIcon } from "lucide-react";
import { card, Field, input, State, useApi } from "./ui";

export function Banner({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="relative mb-6 overflow-hidden rounded-3xl bg-[radial-gradient(70%_140%_at_100%_0%,rgba(194,24,91,0.45),transparent_65%),linear-gradient(120deg,#220a31,#170622_60%,#3a0f52)] flex flex-col gap-4 px-5 py-4 text-white shadow-md sm:flex-row sm:items-center sm:justify-between sm:px-7">
      <div>
      <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">{title}</h1>
      <p className="mt-1 text-sm text-white/70">{text}</p>
      </div>
      {children && <div className="flex shrink-0 flex-wrap gap-2 empty:hidden">{children}</div>}
    </div>
  );
}

// One soft brand tint for every icon, so the numbers stand out rather than the colours.
const iconTile = "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#f1e8f7] text-[#7b1fa2]";

/** One headline number. */
export function Stat({ label, value, icon: Icon }: { label: string; value: number; icon: LucideIcon }) {
  return (
    <div className={`${card} flex items-center gap-3`}>
      <span className={iconTile}>
        <Icon size={19} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-2xl font-extrabold tracking-tight text-gray-900">{value}</p>
        <p className="text-xs text-gray-500">{label}</p>
      </div>
    </div>
  );
}

type Topic = { title: string; total: number; rows: { label: string; value: number; icon: LucideIcon }[] };

/** Topic totals across the top; the chosen topic's numbers below. */
export function Topics({ topics, onSelect }: { topics: Topic[]; onSelect?: (title: string) => void }) {
  const [active, setActive] = useState(0);
  const { rows } = topics[active];
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="overflow-hidden rounded-3xl border border-[#ece6f1] bg-white shadow-[0_2px_12px_rgba(60,20,80,0.05)]">
      <div className="grid grid-cols-2 gap-2 border-b border-[#ddcdea] bg-[#eadcf5] p-2 sm:p-3 lg:grid-cols-4">
        {topics.map((t, i) => (
          <button key={t.title} type="button" aria-pressed={i === active} onClick={() => { setActive(i); onSelect?.(t.title); }} className={`rounded-2xl px-4 py-4 text-left transition sm:px-5 ${i === active ? "bg-[linear-gradient(135deg,#6a1b9a,#8e24aa_60%,#ad1457)] text-white shadow-lg shadow-purple-900/25" : "bg-white/70 text-gray-900 hover:bg-white"}`}>
            <span className={`block text-xs font-semibold uppercase tracking-[0.18em] ${i === active ? "text-white/85" : "text-[#6a1b9a]"}`}>{t.title}</span>
            <span className="mt-2 block text-4xl font-extrabold tracking-tight tabular-nums">{t.total}</span>
          </button>
        ))}
      </div>
      <ul className="px-5 py-3 sm:px-7">
        {rows.map(({ label, value, icon: Icon }) => (
          <li key={label} className="grid grid-cols-[auto_1fr_auto] items-center gap-x-4 py-3 sm:grid-cols-[auto_14rem_1fr_4rem]">
            <Icon size={18} aria-hidden="true" className="text-[#7b1fa2]" />
            <span className="text-sm text-gray-700">{label}</span>
            <span aria-hidden="true" className="order-last col-span-3 mt-2 h-1.5 rounded-full bg-[#f3eef7] sm:order-none sm:col-span-1 sm:mt-0">
              <span className="block h-full rounded-full bg-[#7b1fa2]" style={{ width: `${(value / max) * 100}%` }} />
            </span>
            <span className="text-right text-lg font-bold tabular-nums text-gray-900">{value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const shortDay = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

type Day = { date: string; count: number };

export const addDays = (date: string, n: number) => new Date(Date.parse(date) + n * 86_400_000).toISOString().slice(0, 10);
export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/** Friendly placeholder for a chart that has nothing to draw yet. */
export function NoData({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl bg-gradient-to-b from-[#f8f4fb] to-white px-4 py-8 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-50 text-purple-700">
        <BarChart3 size={22} aria-hidden="true" />
      </span>
      <p className="text-sm font-semibold text-gray-600">{text}</p>
    </div>
  );
}

/** Area chart of daily views with a date filter. Starts on the last week. Hover, focus or tap a day to read it. */
export function Trend({ fixed, refresh = 0 }: { fixed?: { from: string; to: string }; /** Change this number to reload the chart quietly. */ refresh?: number }) {
  const [own, setRange] = useState(() => ({ from: addDays(today(), -6), to: today() }));
  // A page with its own date filter passes the range in.
  const range = fixed ?? own;
  const [picked, setPicked] = useState<number | null>(null);
  const { data: days, error, loading } = useApi<Day[]>(`dashboard/views?from=${range.from}&to=${range.to}&_=${refresh}`);

  const choose = (key: "from" | "to", value: string) => {
    if (!value) return;
    const next = { ...range, [key]: value };
    let { from, to } = next;
    // A start after the end collapses to the day just chosen.
    if (from > to) from = to = value;
    setPicked(null);
    setRange({ from, to });
  };

  const list = days ?? [];
  // Long ranges drop the dots and counts and label only some dates.
  const crowded = list.length > 31;
  const step = Math.max(1, Math.ceil(list.length / 7));
  const max = Math.max(1, ...list.map((d) => d.count));
  const total = list.reduce((sum, d) => sum + d.count, 0);
  const x = (i: number) => ((i + 0.5) / list.length) * 100;
  const y = (count: number) => 92 - (count / max) * 80;
  const line = list.map((d, i) => `${x(i)},${y(d.count)}`).join(" ");
  const shown = picked === null ? null : list[picked];

  return (
    <div className={card}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h2 className="text-sm font-bold">Gallery views</h2>
          <p className="mt-1 text-xs text-gray-500" aria-live="polite">
            {shown ? `${shortDay(shown.date)}: ${shown.count} view(s)` : `${total} view(s)`}
          </p>
        </div>
        {!fixed && (
        <div className="grid grid-cols-2 gap-2 lg:w-80">
          <Field label="From">
            <DateInput  className={input} max={today()} value={range.from} onChange={(e) => choose("from", e.target.value)} />
          </Field>
          <Field label="To">
            <DateInput  className={input} max={today()} value={range.to} onChange={(e) => choose("to", e.target.value)} />
          </Field>
        </div>
        )}
      </div>
      <State loading={loading && !days} error={error} />
      {!error && days && !total && (
        <div className="mt-4">
          <NoData text="No gallery views between these dates." />
        </div>
      )}
      {!error && total > 0 && (
        <div className="mt-4" onMouseLeave={() => setPicked(null)}>
          <div className="relative h-44">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full">
              {[12, 52, 92].map((g) => (
                <line key={g} x1="0" x2="100" y1={g} y2={g} stroke="#eee8f2" vectorEffect="non-scaling-stroke" />
              ))}
              <polygon points={`${x(0)},92 ${line} ${x(list.length - 1)},92`} fill="#7b1fa2" fillOpacity="0.1" />
              <polyline points={line} fill="none" stroke="#7b1fa2" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </svg>
            <div className="absolute inset-0 flex">
              {list.map((d, i) => (
                <button key={d.date} type="button" aria-label={`${shortDay(d.date)}: ${d.count} views`} onMouseEnter={() => setPicked(i)} onFocus={() => setPicked(i)} onClick={() => setPicked(i)} className="relative min-w-0 flex-1">
                  <span className={`${crowded && picked !== i ? "hidden" : ""} absolute left-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white ${picked === i ? "scale-150 bg-[#c2185b]" : "bg-[#7b1fa2]"}`} style={{ top: `${y(d.count)}%` }} />
                  {d.count > 0 && !crowded && (
                    <span className="absolute left-1/2 -translate-x-1/2 text-[11px] font-semibold text-gray-700" style={{ top: `calc(${y(d.count)}% - 1.4rem)` }}>{d.count}</span>
                  )}
                </button>
              ))}
            </div>
          </div>
          <div className="relative h-5">
            {list.map((d, i) =>
              (list.length - 1 - i) % step ? null : (
                <span key={d.date} className="absolute top-1 -translate-x-1/2 whitespace-nowrap text-[10px] text-gray-500" style={{ left: `${x(i)}%` }}>
                  {shortDay(d.date)}
                </span>
              ),
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Horizontal bars with the value written beside each. */
export function Bars({ title, rows, empty }: { title: string; rows: { name: string; count: number }[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  const any = rows.some((r) => r.count);
  return (
    <div className={card}>
      <h2 className="mb-3 text-sm font-bold">{title}</h2>
      {any &&
        rows.map((r) => (
          <div key={r.name} className="py-1.5 text-sm" title={`${r.name}: ${r.count}`}>
            <p className="flex justify-between gap-2">
              <span className="truncate capitalize">{r.name}</span>
              <span className="font-semibold text-gray-600">{r.count}</span>
            </p>
            <div className="mt-1 h-2 rounded-full bg-[#f1ebf5]">
              <div className="h-full rounded-full bg-[#7b1fa2]" style={{ width: `${(r.count / max) * 100}%` }} />
            </div>
          </div>
        ))}
      {!any && <NoData text={empty} />}
    </div>
  );
}
