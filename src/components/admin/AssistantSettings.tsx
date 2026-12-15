"use client";

import Select from "@/src/components/admin/Select";

import { useEffect, useState } from "react";
import { Bubble, Section, WithPreview } from "./preview";
import AssistantReadiness from "./AssistantReadiness";
import { api, ask, attempt, button, card, Check, Field, input, primary, State, useApi } from "@/src/components/admin/ui";
import type { SiteSettings } from "@/src/content/defaults";
import { slugify, thumb } from "@/src/lib/shared";

type Config = SiteSettings["assistant"];
type Question = Config["questions"][number];
type Named = { id: string; name: string; slug: string; dimension?: string };
type Answer = { value: string; label: string };

const SUGGESTED = ["service", "occasion", "technique", "hairstyle", "style"];
const STATS = [
  ["assistant_session", "Sessions"],
  ["assistant_complete", "Completed recommendations"],
  ["assistant_view", "View Looks clicks"],
  ["assistant_share", "Collection shares"],
  ["assistant_whatsapp", "WhatsApp clicks"],
] as const;

type Reply = {
  answers: Record<string, string[]>;
  labels: Record<string, string>;
  skipped: string[];
  eventDate: string;
  notes: string[];
  question: { dimension: string; text: string; multiple: boolean; options: Answer[] } | null;
  results: { message: string; total: number; url: string; preview: { id: string; url: string }[] } | null;
};

/** The real conversation, run against the unsaved settings. Nothing is published or counted. */
function Conversation({ config }: { config: Config }) {
  const [reply, setReply] = useState<Reply | null>(null);
  const [picks, setPicks] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (body: Record<string, unknown>) => {
    setBusy(true);
    await attempt(async () => {
      const state = reply ? { answers: reply.answers, skipped: reply.skipped, eventDate: reply.eventDate } : {};
      setReply(await api<Reply>("assistant/preview", "POST", { ...state, ...body, assistant: config }));
      setPicks([]);
    });
    setBusy(false);
  };
  const q = reply?.question;
  const answer = (values: string[]) => run({ answers: { ...reply!.answers, [q!.dimension]: values } });
  const bubble = "w-fit max-w-[90%] rounded-2xl bg-white p-3 shadow-sm";
  return (
    <div className="space-y-2 rounded-2xl border border-[#ece6f1] bg-[#f7f5fa] p-3 text-sm">
      <p className={bubble}>{config.welcomeMessage}</p>
      {!reply && <button type="button" className={button} disabled={busy} onClick={() => run({})}>Start preview</button>}
      {reply && (
        <>
          {Object.entries(reply.labels).map(([dimension, label]) => (
            <button
              key={dimension}
              type="button"
              className={`${button} mr-1`}
              aria-label={`Change ${label}`}
              onClick={() => run({ answers: Object.fromEntries(Object.entries(reply.answers).filter(([d]) => d !== dimension)) })}
            >
              {label} ✕
            </button>
          ))}
          {reply.notes.map((note, i) => <p key={i} className={bubble}>{note}</p>)}
          {q && (
            <>
              <p className={bubble}>{q.text}</p>
              <div className="flex flex-wrap gap-1.5">
                {q.options.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    disabled={busy}
                    aria-pressed={q.multiple ? picks.includes(o.value) : undefined}
                    className={`${button} ${picks.includes(o.value) ? "!bg-purple-100" : ""}`}
                    onClick={() => (q.multiple ? setPicks(picks.includes(o.value) ? picks.filter((p) => p !== o.value) : [...picks, o.value]) : answer([o.value]))}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-3 text-xs underline">
                {picks.length > 0 && <button type="button" onClick={() => answer(picks)}>Continue</button>}
                <button type="button" onClick={() => run({ skipped: [...reply.skipped, q.dimension] })}>Skip</button>
                <button type="button" onClick={() => run({ showResults: true })}>Show looks now</button>
              </div>
            </>
          )}
          {reply.results && (
            <>
              <p className={bubble}>{reply.results.message} ({reply.results.total} photographs)</p>
              <div className="grid grid-cols-3 gap-2">
                {reply.results.preview.map((p) => <img key={p.id} src={thumb(p.url, 200)} alt="" className="aspect-square w-full rounded-xl object-cover" />)}
              </div>
            </>
          )}
          <button type="button" className={button} onClick={() => setReply(null)}>Restart preview</button>
        </>
      )}
      <input
        className={input}
        aria-label="Preview message"
        placeholder="Type as a customer, then press Enter"
        maxLength={300}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (text.trim()) run({ message: text.trim() });
          setText("");
        }}
      />
    </div>
  );
}

function Mappings({ categories, tags }: Record<"categories" | "tags", ReturnType<typeof useApi<Named[]>>>) {
  const row = (item: Named, path: string, kind: string, reload: () => void) => (
    <li key={item.id} className="flex items-center justify-between gap-2 py-1 text-sm">
      <span className="min-w-0 truncate">{item.name} <span className="text-xs text-gray-400">{kind}</span></span>
      <input
        list="dimensions"
        aria-label={`Dimension for ${item.name}`}
        placeholder="general"
        className={`${input} !w-36`}
        defaultValue={item.dimension ?? ""}
        onBlur={async (e) => {
          const dimension = slugify(e.target.value);
          if (dimension === (item.dimension ?? "")) return;
          const body = kind === "tag" ? { name: item.name, dimension } : { dimension };
          if (await attempt(() => api(path, "PATCH", body), "Saved")) reload();
        }}
      />
    </li>
  );
  return (
    <div className={card}>
      <h2 className="text-sm font-bold">What each category and tag answers</h2>
      <p className="mb-2 text-xs text-gray-500">For example set Wedding to “occasion” and Traditional to “style”. Tags without a value are not offered.</p>
      <datalist id="dimensions">{SUGGESTED.map((d) => <option key={d} value={d} />)}</datalist>
      <ul className="max-h-72 divide-y overflow-y-auto">
        {categories.data?.map((c) => row(c, `categories/${c.id}`, "category", categories.reload))}
        {tags.data?.map((t) => row(t, `tags/${t.id}`, "tag", tags.reload))}
      </ul>
      <State loading={categories.loading && !categories.data} empty={categories.data?.length === 0 && tags.data?.length === 0 && "Add categories and tags first."} />
    </div>
  );
}

export default function AssistantSettings() {
  const settings = useApi<{ settings: { assistant: Config } }>("settings");
  const status = useApi<{ configured: boolean; model: string }>("assistant/status").data;
  const stats = useApi<{ totals: Record<string, number> }>("analytics").data;
  const [form, setForm] = useState<Config | null>(null);
  const categories = useApi<Named[]>("categories");
  const tags = useApi<Named[]>("tags");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (settings.data) setForm(settings.data.settings.assistant);
  }, [settings.data]);

  if (!form) return <State loading={settings.loading} error={settings.error} />;
  const set = (change: Partial<Config>) => setForm({ ...form, ...change });
  const question = (i: number, change: Partial<Question>) => set({ questions: form.questions.map((q, j) => (j === i ? { ...q, ...change } : q)) });
  const move = (i: number, step: number) => {
    const next = [...form.questions];
    if (i + step < 0 || i + step >= next.length) return;
    next.splice(i + step, 0, ...next.splice(i, 1));
    set({ questions: next });
  };
  const blank = (dimension: string): Question => ({ dimension, text: "", optional: true, multiple: dimension === "service", enabled: true, showIfDimension: "", showIfValue: "", options: [] });
  const text = (key: "buttonText" | "subtitle" | "welcomeMessage" | "fallbackMessage" | "whatsappMessage", label: string, hint: string) => (
    <Field label={label} hint={hint}><textarea className={input} rows={key === "buttonText" ? 1 : 2} value={form[key]} onChange={(e) => set({ [key]: e.target.value })} /></Field>
  );
  /** The mapped categories and tags of one dimension, in the question's order. */
  const answersFor = (dimension: string, saved: Question["options"] = []) => {
    const custom = new Map(saved.map((o, i) => [o.value, { ...o, i }]));
    return [...(categories.data ?? []), ...(tags.data ?? [])]
      .filter((item) => dimension && item.dimension === dimension)
      .map((item) => ({ value: item.slug, name: item.name, label: custom.get(item.slug)?.label ?? "", hidden: custom.get(item.slug)?.hidden ?? false, i: custom.get(item.slug)?.i ?? 999 }))
      .sort((a, b) => a.i - b.i);
  };
  const answerList = (i: number) => {
    const rows = answersFor(form.questions[i].dimension, form.questions[i].options);
    const save = (next: typeof rows) => question(i, { options: next.map(({ value, label, hidden }) => ({ value, label, hidden })) });
    const edit = (j: number, change: Partial<(typeof rows)[number]>) => save(rows.map((row, k) => (k === j ? { ...row, ...change } : row)));
    const shift = (j: number, step: number) => {
      if (j + step < 0 || j + step >= rows.length) return;
      const next = [...rows];
      next.splice(j + step, 0, ...next.splice(j, 1));
      save(next);
    };
    return (
      <div className="space-y-1 text-xs">
        <p className="font-semibold">Answers</p>
        {!rows.length && <p className="text-amber-700">No category or tag is mapped to this yet (see the list at the bottom), so it will not be asked.</p>}
        {rows.map((row, j) => (
          <div key={row.value} className="flex flex-wrap items-center gap-2">
            <input className={`${input} !w-44`} aria-label={`Answer wording for ${row.name}`} placeholder={row.name} value={row.label} onChange={(e) => edit(j, { label: e.target.value })} />
            <Check label="Show" checked={!row.hidden} onChange={(show) => edit(j, { hidden: !show })} />
            <button type="button" className={button} aria-label={`Move ${row.name} up`} onClick={() => shift(j, -1)}>↑</button>
            <button type="button" className={button} aria-label={`Move ${row.name} down`} onClick={() => shift(j, 1)}>↓</button>
          </div>
        ))}
      </div>
    );
  };
  const condition = (i: number) => {
    const q = form.questions[i];
    const chosen = q.showIfValue.split(",").filter(Boolean);
    const parents = [...new Set(form.questions.map((other) => other.dimension).filter((d) => d && d !== q.dimension))];
    return (
      <div className="flex flex-wrap items-center gap-2 text-xs">
        Only ask when
        <Select aria-label="Condition kind" className={`${input} !w-36`} value={q.showIfDimension} onChange={(e) => question(i, { showIfDimension: e.target.value, showIfValue: "" })}>
          <option value="">(always)</option>
          {parents.map((d) => <option key={d}>{d}</option>)}
        </Select>
        {q.showIfDimension && "is one of"}
        {answersFor(q.showIfDimension).map((o) => (
          <Check key={o.value} label={o.name} checked={chosen.includes(o.value)} onChange={(on) => question(i, { showIfValue: (on ? [...chosen, o.value] : chosen.filter((v) => v !== o.value)).join() })} />
        ))}
      </div>
    );
  };

  const preview = (
    <>
      <div className={card}>
        <h2 className="mb-3 text-sm font-bold">Preview the conversation</h2>
        {!form.enabled && <p className="mb-3 rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">The assistant is switched off, so visitors do not see it.</p>}
        <Conversation config={form} />
        <p className="mt-2 text-xs text-gray-500">This uses your unsaved changes. Visitors see them only after you publish.</p>
      </div>
      <div className={card}>
        <h2 className="mb-2 text-sm font-bold">What you receive on WhatsApp</h2>
        <Bubble>{form.whatsappMessage}</Bubble>
      </div>
    </>
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {STATS.map(([key, label]) => (
          <div key={key} className={card}>
            <p className="text-2xl font-bold">{stats?.totals[key] ?? 0}</p>
            <p className="text-xs text-gray-500">{label} (30 days)</p>
          </div>
        ))}
      </div>
      <AssistantReadiness
        items={[...(categories.data ?? []), ...(tags.data ?? [])]}
        version={version}
        onCreated={() => {
          categories.reload();
          tags.reload();
          settings.reload();
          setVersion((v) => v + 1);
        }}
      />
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await attempt(() => api("settings/assistant", "PATCH", { assistant: form }), "Assistant published")) {
            settings.reload();
            setVersion((v) => v + 1);
          }
        }}
      >
        <WithPreview preview={preview}>
          <Section step={1} title="Turn it on" text="A small chat that helps visitors find a look.">
            <Check label="Show the assistant on the website" checked={form.enabled} onChange={(enabled) => set({ enabled })} />
            <Check label="Use AI to understand typed messages" checked={form.useAi} onChange={(useAi) => set({ useAi })} />
            <Check label="Minimise the assistant automatically once a result has loaded" checked={form.autoMinimize} onChange={(autoMinimize) => set({ autoMinimize })} />
            <Field label="Quick actions" hint="Untick any you do not want on the opening screen.">
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {[["explore", "Explore Gallery"], ["favourites", "My Favourites"], ["lookbooks", "My Lookbooks"], ["book", "Book Appointment"], ["contact", "Contact Us"]].map(([key, label]) => {
                  const hidden = form.hiddenActions.split(",").filter(Boolean);
                  return (
                    <Check key={key} label={label} checked={!hidden.includes(key)} onChange={(on) => set({ hiddenActions: (on ? hidden.filter((k) => k !== key) : [...hidden, key]).join(",") })} />
                  );
                })}
              </div>
            </Field>
            {status && (
              <p className={`text-xs ${status.configured ? "text-green-700" : "text-amber-700"}`}>
                {status.configured ? "AI is ready." : "AI is not set up yet (your developer can do this). The guided questions still work."}
              </p>
            )}
          </Section>
          <Section step={2} title="What it says" text="Write as you would speak to a customer.">
            {text("buttonText", "Button text", "On the button that opens the chat.")}
            {text("subtitle", "Subtitle", "Under the assistant's name in its header.")}
            {text("welcomeMessage", "Welcome message", "The first thing a visitor reads.")}
            {text("fallbackMessage", "When it does not understand", "Said if a typed message is unclear.")}
            {text("whatsappMessage", "WhatsApp message", "Sent to you when a visitor continues on WhatsApp.")}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Main language">
                <Select className={input} value={form.language} onChange={(e) => set({ language: e.target.value })}>
                  <option>English</option>
                  <option>Tamil</option>
                </Select>
              </Field>
              <Field label="Photos shown in the chat">
                <Select className={input} value={form.resultLimit} onChange={(e) => set({ resultLimit: Number(e.target.value) })}>
                  {[3, 4, 5, 6, 9, 12].map((n) => <option key={n} value={n}>{n}</option>)}
                </Select>
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Most questions before results">
                <Select className={input} value={form.maxQuestions} onChange={(e) => set({ maxQuestions: Number(e.target.value) })}>
                  {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => <option key={n} value={n}>{n}</option>)}
                </Select>
              </Field>
              <Field label="When nothing matches exactly">
                <Select className={input} value={form.fallback} onChange={(e) => set({ fallback: e.target.value })}>
                  <option value="related">Show related looks</option>
                  <option value="none">Show no looks</option>
                </Select>
              </Field>
            </div>
            <Field label="No exact match message"><textarea className={input} rows={2} value={form.noMatchMessage} onChange={(e) => set({ noMatchMessage: e.target.value })} /></Field>
          </Section>
          <Section step={3} title="Questions it asks" text="Optional. With none listed, it asks about your categories and tags by itself. Questions with fewer than two possible answers are skipped.">
          <div>
          {form.questions.map((q, i) => (
            <div key={i} className="mb-2 space-y-2 rounded-lg border border-gray-200 p-3">
              <div className="grid gap-2 sm:grid-cols-[10rem_1fr]">
                <input list="dimensions" aria-label="Kind of question" placeholder="occasion" className={input} value={q.dimension} onChange={(e) => question(i, { dimension: e.target.value })} />
                <input aria-label="Question text" placeholder="Question text (optional)" className={input} value={q.text} onChange={(e) => question(i, { text: e.target.value })} />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Check label="Enabled" checked={q.enabled} onChange={(enabled) => question(i, { enabled })} />
                <Check label="Can skip" checked={q.optional} onChange={(optional) => question(i, { optional })} />
                <Check label="Several answers" checked={q.multiple} onChange={(multiple) => question(i, { multiple })} />
                <button type="button" className={button} aria-label="Move up" onClick={() => move(i, -1)}>↑</button>
                <button type="button" className={button} aria-label="Move down" onClick={() => move(i, 1)}>↓</button>
                <button type="button" className={button} onClick={async () => (await ask("Remove this question?", "Remove")) && set({ questions: form.questions.filter((_, j) => j !== i) })}>Remove</button>
              </div>
              {answerList(i)}
              {condition(i)}
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} onClick={() => set({ questions: [...form.questions, blank("")] })}>Add question</button>
            {!form.questions.length && <button type="button" className={button} onClick={() => set({ questions: SUGGESTED.map(blank) })}>Start from the usual five</button>}
          </div>
          </div>
          </Section>
          <button className={`${primary} w-full sm:w-auto`}>Publish assistant</button>
        </WithPreview>
      </form>
      <Mappings categories={categories} tags={tags} />
    </div>
  );
}
