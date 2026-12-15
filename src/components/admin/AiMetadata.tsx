"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "react-toastify";
import { AlertCircle, CheckCircle2, Loader2, Pause, Play, RotateCw, Save, SkipForward, Sparkles } from "lucide-react";
import { api, ask, attempt, button, input, Modal, portalRoot, primary } from "@/src/components/admin/ui";
import { refCode, thumb } from "@/src/lib/shared";

export type Fields = { title: string; description: string; alt: string };
type Choice = { id: string; name: string; needsConfirmation?: boolean };
type Suggestion = { id: string; url: string; current: Fields; suggested: Partial<Fields>; categories: Choice[]; tags: Choice[]; source: "vision" | "ai" | "verified"; cached: boolean; notes?: string };
type Outcome =
  | { status: "ok"; suggestion: Suggestion }
  | { status: "skipped"; id: string; reason: string }
  | { status: "retry"; id: string; retryAfter: number; error: string }
  | { status: "failed"; id: string; error: string };
type Reply = { vision: boolean; results: Outcome[] };

const KEYS = ["title", "description", "alt"] as const;
const LABEL = { title: "Title", description: "Description", alt: "ALT text" };

/** What the administrator has decided for one photograph. */
type Row = {
  id: string;
  state: "waiting" | "working" | "paused" | "ok" | "skipped" | "failed";
  note: string;
  s?: Suggestion;
  edit: Partial<Fields>;
  use: Record<string, boolean>;
  cats: string[];
  tags: string[];
};
const blank = (id: string): Row => ({ id, state: "waiting", note: "", edit: {}, use: {}, cats: [], tags: [] });

const SOURCE = {
  vision: "Written by AI from the photograph itself. Check it matches what you see.",
  ai: "The photograph was not analysed (no vision model): written from the category and tag names only.",
  verified: "The photograph was not analysed (no vision model): built from the category and tag names only.",
};

const sleep = (ms: number, stop: { current: boolean }) =>
  new Promise<void>((done) => {
    const t = setInterval(() => (stop.current || (ms -= 250) <= 0) && (clearInterval(t), done()), 250);
  });

/** Asks for one photograph and waits out a busy signal from the AI service. */
async function fetchOne(id: string, body: object, stop: { current: boolean }, tick?: (s: number) => void): Promise<Outcome | null> {
  for (let tries = 0; tries < 8 && !stop.current; tries++) {
    const r = await api<Reply>("images/metadata/suggest", "POST", { ids: [id], ...body });
    const o = r.results[0];
    if (o.status !== "retry") return o;
    for (let left = o.retryAfter; left > 0 && !stop.current; left--) {
      tick?.(left);
      await sleep(1000, stop);
    }
  }
  return null;
}

const fromOutcome = (id: string, o: Outcome): Row => {
  if (o.status === "ok") {
    const use: Record<string, boolean> = {};
    // Empty fields are ticked; existing text is only replaced if the administrator ticks it.
    for (const k of KEYS) use[k] = !o.suggestion.current[k].trim();
    return { ...blank(id), state: "ok", s: o.suggestion, edit: { ...o.suggestion.suggested }, use };
  }
  if (o.status === "skipped") return { ...blank(id), state: "skipped", note: o.reason };
  return { ...blank(id), state: "failed", note: o.status === "failed" ? o.error : `${o.error}. Try again shortly.` };
};

/** The photograph beside its suggestions, each of which can be edited, approved or left out. */
function Card({ row, onChange, compact }: { row: Row; onChange: (patch: Partial<Row>) => void; compact?: boolean }) {
  const s = row.s!;
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const label = "flex items-center gap-2 text-sm font-semibold text-gray-900";
  const box = "h-5 w-5 shrink-0 accent-purple-700";
  return (
    <div className={`grid gap-4 rounded-2xl border border-[#e4dcea] bg-white p-3 font-sans text-sm text-gray-900 shadow-sm sm:p-4 ${compact ? "" : "md:grid-cols-[13rem_minmax(0,1fr)]"}`}>
      <div className="flex items-start justify-center rounded-xl bg-[#f6f2f9] p-2">
        <img src={thumb(s.url, 700)} alt="Photograph being described" className="max-h-72 w-auto max-w-full rounded-lg object-contain md:max-h-96" />
      </div>
      <div className="min-w-0 space-y-3">
        <p className="rounded-lg bg-[#f6f2f9] px-3 py-2 text-xs text-gray-700">{SOURCE[s.source]}</p>
        {s.notes && <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">Please confirm: {s.notes}</p>}
        {KEYS.filter((k) => s.suggested[k] !== undefined).map((k) => (
          <div key={k} className="space-y-1.5">
            <label className={label}>
              <input type="checkbox" className={box} checked={Boolean(row.use[k])} onChange={(e) => onChange({ use: { ...row.use, [k]: e.target.checked } })} />
              Use {LABEL[k]}
              {s.current[k].trim() && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">replaces existing</span>}
            </label>
            {s.current[k].trim() && <p className="break-words text-xs text-gray-600">Current: “{s.current[k]}”</p>}
            <textarea aria-label={LABEL[k]} className={`${input} resize-y leading-snug`} rows={k === "description" ? 4 : k === "alt" ? 3 : 2} value={row.edit[k] ?? ""} onChange={(e) => onChange({ edit: { ...row.edit, [k]: e.target.value } })} />
            {k !== "description" && <p className="text-xs text-gray-600">{(row.edit[k] ?? "").length} characters{k === "alt" ? " · about 125 or fewer reads best" : " · about 30–60 reads best"}</p>}
          </div>
        ))}
        {(s.categories.length > 0 || s.tags.length > 0) && (
          <div className="space-y-1.5">
            <p className="text-sm font-semibold text-gray-900">Suggested additions <span className="text-xs font-normal text-gray-600">(nothing is added unless ticked)</span></p>
            <div className="flex flex-wrap gap-2">
              {s.categories.map((c) => (
                <label key={c.id} className="flex items-center gap-2 rounded-full border border-gray-400 bg-white px-3 py-1.5 text-xs font-medium text-gray-900">
                  <input type="checkbox" className={box} checked={row.cats.includes(c.id)} onChange={() => onChange({ cats: toggle(row.cats, c.id) })} />
                  Category: {c.name}
                </label>
              ))}
              {s.tags.map((t) => (
                <label key={t.id} className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium text-gray-900 ${t.needsConfirmation ? "border-amber-500 bg-amber-50" : "border-gray-400 bg-white"}`}>
                  <input type="checkbox" className={box} checked={row.tags.includes(t.id)} onChange={() => onChange({ tags: toggle(row.tags, t.id) })} />
                  Tag: {t.name}
                  {t.needsConfirmation && <span className="font-semibold text-amber-900">· please confirm</span>}
                </label>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Text the administrator approved, as the server expects it. */
const approved = (row: Row): { id: string; addCategories: string[]; addTags: string[] } & Partial<Fields> => ({
  id: row.id,
  ...Object.fromEntries(KEYS.filter((k) => row.use[k] && row.edit[k]?.trim()).map((k) => [k, row.edit[k]!.trim()])),
  addCategories: row.cats,
  addTags: row.tags,
});

/**
 * "Generate with AI" for one photograph. Empty fields are filled straight into the form for the
 * administrator to read, edit and save. Existing text is replaced only after a confirmation, and
 * categories and tags are only suggested: clicking one adds it.
 */
export function GenerateButton({
  id,
  form,
  onApply,
}: {
  id: string;
  form: Fields & { categories: string[]; tags: string[] };
  onApply: (change: Partial<Fields & { categories: string[]; tags: string[] }>) => void;
}) {
  const [busy, setBusy] = useState("");
  const [result, setResult] = useState<Suggestion | null>(null);
  const stop = useRef(false);

  const run = async (refresh = false) => {
    stop.current = false;
    setBusy("Looking at the photograph…");
    let outcome: Outcome | null = null;
    const ok = await attempt(async () => {
      // Always ask for all three, then decide below which fields may be written.
      outcome = await fetchOne(id, { draft: form, overwrite: true, refresh }, stop, (s) => setBusy(`The AI service is busy. Trying again in ${s}s…`));
      if (!outcome) throw new Error("The AI service is busy. Try again shortly.");
      if (outcome.status === "skipped") throw new Error(outcome.reason);
      if (outcome.status !== "ok") throw new Error(outcome.status === "failed" ? outcome.error : "The AI service is busy. Try again shortly.");
    });
    setBusy("");
    const done = outcome as Outcome | null;
    if (!ok || !done || done.status !== "ok") return;
    const s = done.suggestion;
    const change: Partial<Fields> = {};
    const existing: (typeof KEYS)[number][] = [];
    for (const k of KEYS) {
      const value = s.suggested[k]?.trim();
      if (!value || value === form[k].trim()) continue;
      if (form[k].trim()) existing.push(k);
      else change[k] = value;
    }
    if (existing.length && (await ask(`Replace your existing ${existing.map((k) => LABEL[k].toLowerCase()).join(", ")} with the generated text?`, "Replace"))) {
      for (const k of existing) change[k] = s.suggested[k]!.trim();
    }
    if (Object.keys(change).length) {
      onApply(change);
      toast.success("Filled in. Read it, edit if needed, then save.");
    }
    setResult(s);
  };

  const add = (kind: "categories" | "tags", value: string) => {
    onApply({ [kind]: [...new Set([...form[kind], value])] });
    setResult((r) => r && { ...r, [kind]: r[kind].filter((c) => c.id !== value) });
  };

  return (
    <div className="space-y-2 font-sans text-sm text-gray-900">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={button} onClick={() => run()} disabled={Boolean(busy)}>
          <Sparkles size={16} aria-hidden="true" /> {busy ? "Generating…" : "Generate with AI"}
        </button>
        {result && <button type="button" className={button} onClick={() => run(true)} disabled={Boolean(busy)}>Regenerate</button>}
        <span className="text-xs text-gray-600" aria-live="polite">{busy || "The AI looks at the photograph and fills the fields below. Nothing is saved until you save."}</span>
      </div>
      {result?.notes && <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">Please confirm: {result.notes}</p>}
      {result && (result.categories.length > 0 || result.tags.length > 0) && (
        <div>
          <p className="text-xs font-semibold text-gray-900">Suggested for this photograph — click to add (not verified until you do)</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {result.categories.map((c) => (
              <button key={c.id} type="button" className="rounded-full border border-gray-400 bg-white px-3 py-1.5 text-xs font-medium text-gray-900 hover:border-purple-500" onClick={() => add("categories", c.id)}>+ Category: {c.name}</button>
            ))}
            {result.tags.map((t) => (
              <button key={t.id} type="button" className={`rounded-full border px-3 py-1.5 text-xs font-medium text-gray-900 hover:border-purple-500 ${t.needsConfirmation ? "border-amber-500 bg-amber-50" : "border-gray-400 bg-white"}`} onClick={() => add("tags", t.id)}>
                + Tag: {t.name}{t.needsConfirmation ? " (please confirm)" : ""}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Generates missing details for chosen photographs, a few at a time, with progress, pause, resume and retry. */
export function BulkMetadata({ ids, initialOpen, onApplied, onClose }: { ids: string[]; initialOpen?: boolean; onApplied: () => void; onClose?: () => void }) {
  const [open, setOpen] = useState(Boolean(initialOpen));
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [running, setRunning] = useState(false);
  const [overwrite, setOverwrite] = useState(false);
  const [wait, setWait] = useState(0);
  const [saving, setSaving] = useState(false);
  const stop = useRef(false);
  const patch = (id: string, change: Partial<Row>) => setRows((all) => ({ ...all, [id]: { ...(all[id] ?? blank(id)), ...change } }));
  const list = ids.map((id) => rows[id] ?? blank(id));
  const count = (state: Row["state"]) => list.filter((r) => r.state === state).length;

  useEffect(() => () => void (stop.current = true), []);

  const process = async (only: (r: Row) => boolean) => {
    stop.current = false;
    setRunning(true);
    for (const row of list.filter(only)) {
      if (stop.current) break;
      patch(row.id, { state: "working", note: "" });
      try {
        const o = await fetchOne(row.id, { overwrite }, stop, setWait);
        setWait(0);
        if (!o) {
          patch(row.id, { state: "paused" });
          break;
        }
        setRows((all) => ({ ...all, [row.id]: fromOutcome(row.id, o) }));
      } catch (error) {
        patch(row.id, { state: "failed", note: (error as Error).message });
      }
    }
    setWait(0);
    setRunning(false);
  };

  const start = () => process((r) => r.state === "waiting" || r.state === "paused" || r.state === "working");
  const retryFailed = () => process((r) => r.state === "failed");
  const close = () => {
    if (running) stop.current = true;
    setOpen(false);
    onClose?.();
  };

  const finished = list.filter((r) => r.state === "ok");
  const picked = finished.filter((r) => KEYS.some((k) => r.use[k] && r.edit[k]?.trim()) || r.cats.length || r.tags.length);
  const save = async () => {
    const replaces = overwrite && picked.some((r) => KEYS.some((k) => r.use[k] && r.s!.current[k].trim()));
    if (replaces && !(await ask("This replaces text that already exists on some photographs. Replace it? You can undo it afterwards.", "Replace"))) return;
    setSaving(true);
    const ok = await attempt(() => api("images/metadata/apply", "POST", { overwrite: replaces, items: picked.map(approved) }), `Saved ${picked.length} photograph(s). You can undo this from the gallery list.`);
    setSaving(false);
    if (ok) {
      setRows({});
      close();
      onApplied();
    }
  };

  return (
    <>
      {!initialOpen && (
        <button type="button" className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#7b1fa2] to-[#d81b60] px-4 text-sm font-bold text-white shadow-md transition hover:brightness-110 active:scale-95 sm:w-auto" onClick={() => setOpen(true)}>
          <Sparkles size={16} aria-hidden="true" /> Generate details
        </button>
      )}
      {open && createPortal(
        <Modal title={`Generate details for ${ids.length} photograph${ids.length === 1 ? "" : "s"}`} onClose={close}>
          <div className="space-y-4 pb-1">
            <div className="flex gap-3 rounded-2xl border border-[#eadcf5] bg-[#faf6fd] p-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#7b1fa2] to-[#d81b60] text-white"><Sparkles size={18} aria-hidden="true" /></span>
              <p className="text-sm leading-relaxed text-gray-700">
                The AI looks at each photograph and proposes a title, description, ALT text and categories or tags. Only photographs with missing text are processed. <strong className="text-[#2b0a3d]">Nothing is saved until you approve it.</strong>
              </p>
            </div>

            <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border border-[#e4dcea] bg-white px-3 text-sm font-medium text-gray-800">
              <input type="checkbox" className="h-5 w-5 shrink-0 accent-purple-700" checked={overwrite} disabled={running} onChange={async (e) => {
                if (e.target.checked && !(await ask("Photographs that already have text will also be analysed, and replacements shown. Nothing changes until you approve each one.", "Continue"))) return;
                setOverwrite(e.target.checked);
                setRows({});
              }} />
              Also propose replacements for existing text
            </label>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {([
                ["Ready", finished.length, "bg-emerald-50 text-emerald-700", CheckCircle2],
                ["To do", count("waiting") + count("paused"), "bg-[#f3e8fb] text-[#4a1063]", Loader2],
                ["Skipped", count("skipped"), "bg-gray-100 text-gray-600", SkipForward],
                ["Failed", count("failed"), "bg-rose-50 text-rose-600", AlertCircle],
              ] as const).map(([name, n, tone, Icon]) => (
                <div key={name} className={`flex items-center gap-2 rounded-xl px-3 py-2 ${tone}`}>
                  <Icon size={16} aria-hidden="true" className="shrink-0" />
                  <span className="text-lg font-extrabold leading-none">{n}</span>
                  <span className="truncate text-xs font-semibold">{name}</span>
                </div>
              ))}
            </div>

            <div>
              <div className="h-2.5 overflow-hidden rounded-full bg-[#eadcf5]" role="progressbar" aria-valuemin={0} aria-valuemax={ids.length} aria-valuenow={ids.length - count("waiting") - count("paused") - count("working")}>
                <div className="h-full rounded-full bg-gradient-to-r from-[#7b1fa2] to-[#d81b60] transition-all duration-500" style={{ width: `${((ids.length - count("waiting") - count("paused") - count("working")) / Math.max(1, ids.length)) * 100}%` }} />
              </div>
              <p className="mt-1.5 text-xs text-gray-500" aria-live="polite">{running ? (wait ? `Waiting ${wait}s for the AI service…` : "Working…") : "Ready when you are."}</p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              {running ? (
                <button type="button" className={`${button} !h-11 flex-1`} onClick={() => (stop.current = true)}><Pause size={16} aria-hidden="true" />Pause</button>
              ) : (
                <button type="button" className={`${primary} !h-11 flex-1`} onClick={start} disabled={!list.some((r) => ["waiting", "paused", "working"].includes(r.state))}>
                  <Play size={16} aria-hidden="true" />{finished.length || count("failed") || count("skipped") ? "Resume" : "Start"}
                </button>
              )}
              {!running && count("failed") > 0 && <button type="button" className={`${button} !h-11`} onClick={retryFailed}><RotateCw size={16} aria-hidden="true" />Retry {count("failed")} failed</button>}
            </div>

            <div className="max-h-[48dvh] space-y-3 overflow-y-auto">
              {list.filter((r) => r.state !== "waiting" && r.state !== "paused").map((r) =>
                r.state === "ok" && r.s ? (
                  <Card key={r.id} row={r} onChange={(p) => patch(r.id, p)} />
                ) : (
                  <p key={r.id} className={`rounded-xl px-3 py-2.5 text-xs font-medium ${r.state === "failed" ? "bg-rose-50 text-rose-700" : "bg-gray-50 text-gray-600"}`}>
                    {refCode(r.id)}: {r.state === "working" ? "looking at the photograph…" : r.note}
                  </p>
                ),
              )}
            </div>
          </div>
          {finished.length > 0 && (
            <div className="sticky bottom-0 -mx-4 border-t border-[#ece6f1] bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
              <button type="button" className={`${primary} !h-12 w-full`} disabled={saving || running || !picked.length} onClick={save}>
                <Save size={16} aria-hidden="true" />{saving ? "Saving…" : `Save approved items for ${picked.length} photograph${picked.length === 1 ? "" : "s"}`}
              </button>
            </div>
          )}
        </Modal>,
        portalRoot(),
      )}
    </>
  );
}
