"use client";

import Select from "@/src/components/admin/Select";

import { useState } from "react";
import Link from "next/link";
import { api, attempt, button, card, input, primary, State, useApi } from "@/src/components/admin/ui";
import { SUGGESTED_DIMENSIONS } from "@/src/content/assistantVocabulary";
import { slugify } from "@/src/lib/shared";

type Readiness = {
  total: number;
  categorised: number;
  uncategorised: number;
  tagged: number;
  untagged: number;
  dimensions: {
    dimension: string;
    label: string;
    photographs: number;
    missing: number;
    options: { label: string; count: number }[];
    condition: string;
    ready: boolean;
    problem: string;
  }[];
};
type Named = { slug: string; name: string; dimension?: string };

const link = "font-semibold text-purple-800 underline";

function Suggestions({ items, onCreated }: { items: Named[]; onCreated: () => void }) {
  const [dimension, setDimension] = useState<string>("occasion");
  /** Index of each ticked suggestion, with the wording to create it under. */
  const [ticked, setTicked] = useState<Record<number, string>>({});
  const [onlyFor, setOnlyFor] = useState("");
  const suggestion = SUGGESTED_DIMENSIONS.find((s) => s.dimension === dimension)!;
  const services = items.filter((i) => i.dimension === "service");
  const names = Object.values(ticked).map((n) => n.trim()).filter(Boolean);

  return (
    <div className="space-y-2 border-t pt-3">
      <h3 className="text-sm font-bold">Suggested answers</h3>
      <p className="text-xs text-gray-500">Tick the ones you offer and correct the wording. Nothing else is created, and no photograph is changed. Publish any other edits on this page first, as creating reloads them.</p>
      <Select className={`${input} !w-auto`} aria-label="Kind of suggestion" value={dimension} onChange={(e) => { setDimension(e.target.value); setTicked({}); setOnlyFor(""); }}>
        {SUGGESTED_DIMENSIONS.map((s) => <option key={s.dimension} value={s.dimension}>{s.label}</option>)}
      </Select>
      <div className="grid gap-2 sm:grid-cols-2">
        {suggestion.options.map((name, i) => {
          const exists = items.some((item) => item.slug === slugify(name) && item.dimension);
          return (
            <div key={dimension + name} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-5 w-5 accent-purple-700"
                aria-label={`Approve ${name}`}
                disabled={exists}
                checked={exists || i in ticked}
                onChange={(e) => {
                  const next = { ...ticked };
                  if (e.target.checked) next[i] = name;
                  else delete next[i];
                  setTicked(next);
                }}
              />
              {i in ticked ? (
                <input className={input} aria-label={`Wording for ${name}`} value={ticked[i]} onChange={(e) => setTicked({ ...ticked, [i]: e.target.value })} />
              ) : (
                <span className={exists ? "text-gray-400" : ""}>{name}{exists && " (already added)"}</span>
              )}
            </div>
          );
        })}
      </div>
      {dimension !== "service" && services.length > 0 && (
        <label className="flex flex-wrap items-center gap-2 text-xs">
          If this is a new question, ask it
          <Select className={`${input} !w-auto`} value={onlyFor} onChange={(e) => setOnlyFor(e.target.value)}>
            <option value="">for every service</option>
            {services.map((s) => <option key={s.slug} value={s.slug}>only for {s.name}</option>)}
          </Select>
        </label>
      )}
      <button
        type="button"
        className={primary}
        disabled={!names.length}
        onClick={async () => {
          if (await attempt(() => api("assistant/suggestions", "POST", { dimension, names, onlyFor }), "Created")) {
            setTicked({});
            onCreated();
          }
        }}
      >
        Create {names.length || ""} approved
      </button>
    </div>
  );
}

export default function AssistantReadiness({ items, version, onCreated }: { items: Named[]; version: number; onCreated: () => void }) {
  // The version changes after publishing or mapping, so the figures are read again.
  const { data, error, loading } = useApi<Readiness>(`assistant/readiness?v=${version}`);
  const stat = (label: string, value: number, href?: string) => (
    <div className="rounded-xl border border-[#ece6f1] p-3">
      <p className="text-xl font-bold">{value}</p>
      <p className="text-xs text-gray-500">{label}</p>
      {href && value > 0 && <Link className={`${link} text-xs`} href={href}>Complete these</Link>}
    </div>
  );
  return (
    <div className={`${card} space-y-4`}>
      <h2 className="text-sm font-bold">Assistant readiness</h2>
      <State loading={loading && !data} error={error} />
      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {stat("Gallery photographs", data.total)}
            {stat("Categorised", data.categorised)}
            {stat("Uncategorised", data.uncategorised, "/admin/gallery?category=none")}
            {stat("Tagged", data.tagged)}
            {stat("Untagged", data.untagged, "/admin/gallery?tag=none")}
          </div>
          {[true, false].map((ready) => {
            const rows = data.dimensions.filter((d) => d.ready === ready);
            return (
              <div key={String(ready)}>
                <h3 className="mb-1 text-sm font-bold">{ready ? "Questions ready for customers" : "Questions needing more information"}</h3>
                {!rows.length && <p className="text-xs text-gray-500">None.</p>}
                <ul className="divide-y">
                  {rows.map((d) => (
                    <li key={d.dimension} className="py-2 text-sm">
                      <strong>{d.label}</strong> · {d.photographs} photographs
                      {d.condition && <span className="text-xs text-gray-500"> · only when {d.condition}</span>}
                      {d.options.length > 0 && <span className="block text-xs text-gray-500">{d.options.map((o) => `${o.label} (${o.count})`).join(", ")}</span>}
                      {d.problem && <span className="block text-xs text-amber-700">{d.problem}</span>}
                      {d.missing > 0 && (
                        <Link className={`${link} text-xs`} href={`/admin/gallery?missing=${encodeURIComponent(d.dimension)}`}>
                          {d.missing} photographs missing this: complete them
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          <Link className={`${button} w-fit`} href="/admin/gallery?missing=any">Show everything that is incomplete</Link>
          <Suggestions items={items} onCreated={onCreated} />
        </>
      )}
    </div>
  );
}
