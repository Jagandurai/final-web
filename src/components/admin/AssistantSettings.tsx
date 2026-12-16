"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import AssistantPanel from "@/src/components/Assistant/AssistantPanel";
import { Section } from "./preview";
import { api, attempt, button, card, Check, Field, input, primary, State, Tabs, useApi } from "@/src/components/admin/ui";
import type { SiteSettings } from "@/src/content/defaults";
import type { Catalogue, Group } from "@/src/lib/assistant";

type Config = SiteSettings["assistant"];
type Salon = SiteSettings["content"]["salonServices"];

const DOES: Record<string, string> = {
  explore: "Opens the service types",
  makeup: "Starts a makeup booking",
  hairstyle: "Starts a hairstyle booking",
  gallery: "Opens the gallery choices",
  find: "Recommends a look",
};
const GROUPS: [Group, string][] = [["makeup", "Makeup"], ["hairstyle", "Hairstyle"], ["beauty", "Beauty"]];
const groupOf = (value: string): Group => (value === "makeup" || value === "hairstyle" ? value : "beauty");
const link = "font-semibold text-purple-800 underline";
const iconButton = "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#e4dcea] bg-white text-gray-700 transition hover:border-purple-300 hover:bg-purple-50 active:scale-95 disabled:opacity-30 sm:h-10 sm:w-10";
const removeButton = `${iconButton} !border-rose-100 !bg-rose-50 !text-rose-600`;
const box = "rounded-2xl border border-[#eadcf5] bg-[#fdfbff] p-3";

const moved = <T,>(list: T[], i: number, step: number) => {
  if (i + step < 0 || i + step >= list.length) return list;
  const next = [...list];
  next.splice(i + step, 0, ...next.splice(i, 1));
  return next;
};
const patched = <T,>(list: T[], i: number, change: Partial<T>) => list.map((item, j) => (j === i ? { ...item, ...change } : item));
const words = (list: string) => list.split(",").map((v) => v.trim()).filter(Boolean);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function Order({ index, count, name, onMove, onRemove }: { index: number; count: number; name: string; onMove: (step: number) => void; onRemove?: () => void }) {
  const what = name || `item ${index + 1}`;
  return (
    <span className="flex shrink-0 gap-1.5">
      <button type="button" className={iconButton} disabled={index === 0} aria-label={`Move ${what} up`} onClick={() => onMove(-1)}><ArrowUp size={16} aria-hidden="true" /></button>
      <button type="button" className={iconButton} disabled={index === count - 1} aria-label={`Move ${what} down`} onClick={() => onMove(1)}><ArrowDown size={16} aria-hidden="true" /></button>
      {onRemove && <button type="button" className={removeButton} aria-label={`Remove ${what}`} onClick={onRemove}><Trash2 size={16} aria-hidden="true" /></button>}
    </span>
  );
}

/** An on/off switch with its state written beside it. */
function Show({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return <Check label={checked ? "Showing" : "Hidden"} checked={checked} onChange={onChange} />;
}

function Add({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className={`${button} w-full !border-dashed`} onClick={onClick}>
      <Plus size={16} aria-hidden="true" />
      {label}
    </button>
  );
}

function Fold({ title, note, open, children }: { title: string; note: ReactNode; open?: boolean; children: ReactNode }) {
  return (
    <details className={`group ${box}`} open={open}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-[#2b0a3d]">{title}</span>
          <span className="block truncate text-xs text-gray-500">{note}</span>
        </span>
        <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-[#6a1b9a] transition group-open:rotate-180" />
      </summary>
      <div className="mt-3 space-y-3 border-t border-[#f1e8f7] pt-3">{children}</div>
    </details>
  );
}

export default function AssistantSettings() {
  const settings = useApi<{ settings: { assistant: Config; content: { services: { title: string }[]; salonServices: Salon } } }>("settings");
  const status = useApi<{ configured: boolean }>("assistant/status").data;
  const totals = useApi<{ totals: Record<string, number> }>("analytics").data?.totals;
  const [form, setForm] = useState<Config | null>(null);
  const [salon, setSalon] = useState<Salon>([]);
  const [live, setLive] = useState<Catalogue | null>(null);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState("Services");
  const [group, setGroup] = useState<Group>("makeup");
  const [added, setAdded] = useState("");

  useEffect(() => {
    if (!settings.data) return;
    setForm(settings.data.settings.assistant);
    setSalon(settings.data.settings.content.salonServices);
  }, [settings.data]);
  // The real services and gallery tags, so the preview matches the website.
  useEffect(() => {
    fetch("/api/assistant/catalogue", { cache: "no-store" }).then((r) => r.json()).then((r) => setLive(r.data ?? null), () => {});
  }, [settings.data]);

  /** Every service the chat could offer, including the ones switched off. */
  const services = useMemo(() => {
    const salonRows = salon.map((s, index) => ({ name: s.name, group: groupOf(s.group), index }));
    const makeup = (settings.data?.settings.content.services ?? []).filter((s) => s.title).map((s) => ({ name: s.title, group: "makeup" as Group, index: -1 }));
    const fromGallery = (live?.gallery ?? []).flatMap((g) => {
      const group = g.group;
      if (!group) return [];
      return g.looks
        .filter((l) => ![...makeup, ...salonRows].some((s) => same(s.name, l.label)))
        .map((l) => ({ name: l.label, group: group as Group, index: -1 }));
    });
    const order = form?.serviceOrder ?? [];
    const place = (name: string) => order.findIndex((o) => same(o, name)) + 1 || order.length + 1;
    // The same order as the chat: services with a gallery tag first.
    const tagged = (s: { name: string; group: Group }) =>
      (live?.gallery ?? []).some((g) => (s.group === "beauty" || g.group === s.group) && g.looks.some((l) => same(l.label, s.name)));
    return [...makeup, ...salonRows, ...fromGallery]
      .map((s) => ({ ...s, tagged: tagged(s) }))
      .sort((a, b) => Number(b.tagged) - Number(a.tagged) || place(a.name) - place(b.name));
  }, [salon, live, settings.data, form?.serviceOrder]);

  const preview = useMemo<Catalogue | null>(() => {
    if (!live || !form) return null;
    return {
      ...live,
      greeting: form.welcomeMessage,
      menu: form.menu.filter((m) => m.show && m.label),
      occasions: form.occasions.filter((o) => o.label).map((o) => ({ label: o.label, question: o.question, options: words(o.options) })),
      preferences: form.preferences.filter(Boolean),
      services: services
        .filter((s) => s.name && ![...form.hiddenServices, ...form.removedServices].some((h) => same(h, s.name)))
        .map((s) => live.services.find((x) => same(x.name, s.name)) ?? { name: s.name, group: s.group, description: "" }),
    };
  }, [live, form, services]);

  if (!form || !settings.data) return <State loading={settings.loading} error={settings.error} />;
  const set = (change: Partial<Config>) => setForm({ ...form, ...change });
  const shows = (name: string) => !form.hiddenServices.some((h) => same(h, name));
  const show = (name: string, on: boolean) => set({ hiddenServices: on ? form.hiddenServices.filter((h) => !same(h, name)) : [...form.hiddenServices, name] });
  const dirty = JSON.stringify([form, salon]) !== JSON.stringify([settings.data.settings.assistant, settings.data.settings.content.salonServices]);

  const removed = (name: string) => form.removedServices.some((r) => same(r, name));
  const listed = services.filter((s) => !removed(s.name));
  const rows = listed.filter((s) => s.group === group);
  const restore = (name: string) => set({ removedServices: form.removedServices.filter((r) => !same(r, name)) });
  const move = (from: string, to: string) => {
    const names = services.map((s) => s.name);
    const a = names.indexOf(from);
    const b = names.indexOf(to);
    [names[a], names[b]] = [names[b], names[a]];
    set({ serviceOrder: names });
  };
  // A renamed service keeps its place and stays off if it was off.
  const rename = (index: number, name: string) => {
    const before = salon[index].name;
    const renamed = (list: string[]) => list.map((x) => (same(x, before) ? name || before : x));
    if (before) set({ hiddenServices: renamed(form.hiddenServices), serviceOrder: renamed(form.serviceOrder) });
    setSalon(patched(salon, index, { name }));
  };
  const addService = () => {
    const name = added.trim();
    if (name && removed(name)) restore(name);
    if (!name || services.some((s) => same(s.name, name))) return setAdded("");
    setSalon([...salon, { name, group, gallery: "" }]);
    setAdded("");
  };

  const publish = async () => {
    setSaving(true);
    const ok = await attempt(async () => {
      await api("settings/assistant", "PATCH", { assistant: form });
      await api("settings/content", "PATCH", { content: { salonServices: salon.filter((s) => s.name.trim()) } });
    }, "Assistant published");
    setSaving(false);
    if (ok) settings.reload();
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4">
        {[["assistant_session", "Chats"], ["assistant_booked", "Booked"], ["assistant_request", "To review"], ["assistant_message", "Typed messages"]].map(([key, label]) => (
          <div key={key} className="rounded-2xl border border-[#eadcf5] bg-white p-3 shadow-sm">
            <p className="text-xl font-extrabold text-[#4a1063] sm:text-2xl">{totals?.[key] ?? 0}</p>
            <p className="truncate text-xs text-gray-500">{label} · 30 days</p>
          </div>
        ))}
      </div>

      <div className={`${card} !py-2`}>
        <Check label={form.enabled ? "Assistant is ON for visitors" : "Assistant is OFF, visitors do not see it"} checked={form.enabled} onChange={(enabled) => set({ enabled })} />
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0">
          {/* On smaller screens the preview is a tab of its own. */}
          <div className="xl:hidden">
            <Tabs tabs={["Services", "Menu", "Questions", "General", "Preview"]} active={tab} onChange={setTab} />
          </div>
          <div className="hidden xl:block">
            <Tabs tabs={["Services", "Menu", "Questions", "General"]} active={tab === "Preview" ? "Services" : tab} onChange={setTab} />
          </div>

          <div className={`space-y-4 ${tab === "Preview" ? "hidden xl:block" : ""}`}>
            {(tab === "Services" || tab === "Preview") && (
              <Section title="Services in the chat" text="Services with a gallery tag are listed first. Switch off anything you do not want customers to see.">
                <div role="tablist" aria-label="Service type" className="grid grid-cols-3 gap-1 rounded-xl bg-[#f3e8fb] p-1">
                  {GROUPS.map(([key, label]) => (
                    <button key={key} type="button" role="tab" aria-selected={group === key} onClick={() => { setGroup(key); setAdded(""); }} className={`min-h-11 rounded-lg px-1 text-sm font-semibold ${group === key ? "bg-white text-[#4a1063] shadow" : "text-gray-600"}`}>
                      {label} ({listed.filter((s) => s.group === key && s.name && shows(s.name)).length})
                    </button>
                  ))}
                </div>
                <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  {rows.map((s) => {
                    // The arrows move a service among those of its own kind: tagged or not.
                    const part = rows.filter((r) => r.tagged === s.tagged);
                    const at = part.indexOf(s);
                    return (
                      <li key={s.index >= 0 ? s.index : s.name} className={`${box} flex min-w-0 flex-col justify-between`}>
                        {s.index >= 0 ? (
                          <input className={input} aria-label="Service name" placeholder="Service name" value={s.name} onChange={(e) => rename(s.index, e.target.value)} />
                        ) : (
                          <p className={`break-words text-sm font-semibold ${shows(s.name) ? "text-[#2b0a3d]" : "text-gray-400"}`}>{s.name}</p>
                        )}
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                          <Show checked={shows(s.name)} onChange={(on) => show(s.name, on)} />
                          {s.index < 0 && (
                            <span className="text-xs text-gray-500">{settings.data!.settings.content.services.some((c) => same(c.title, s.name)) && group === "makeup" ? "From website services" : "From gallery"}</span>
                          )}
                          <span className="ml-auto">
                            <Order index={at} count={part.length} name={s.name} onMove={(step) => move(s.name, part[at + step].name)} onRemove={() => set({ removedServices: [...form.removedServices, s.name] })} />
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                {!rows.length && <p className="text-sm text-gray-500">No services here yet.</p>}
                {services.some((s) => s.group === group && removed(s.name)) && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-gray-500">Removed from the chat (tap to bring back)</p>
                    <div className="flex flex-wrap gap-2">
                      {services.filter((s) => s.group === group && removed(s.name)).map((s) => (
                        <button key={s.name} type="button" className={button} aria-label={`Restore ${s.name}`} onClick={() => restore(s.name)}><Plus size={14} aria-hidden="true" />{s.name}</button>
                      ))}
                    </div>
                  </div>
                )}
                <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); addService(); }}>
                    <input className={`${input} min-w-0 flex-1`} aria-label={`New ${group} service`} placeholder={`New ${group} service`} value={added} onChange={(e) => setAdded(e.target.value)} />
                    <button className={`${button} shrink-0`} disabled={!added.trim()}><Plus size={16} aria-hidden="true" />Add</button>
                </form>
                {group === "makeup" && <p className="text-xs text-gray-500">Services marked “From website services” are renamed in <Link href="/admin/content" className={link}>Website Content → Services</Link>.</p>}
              </Section>
            )}

            {tab === "Menu" && (
              <Section title="First buttons" text="What a visitor sees when the chat opens. Rename, hide or reorder.">
                {form.menu.map((m, i) => (
                  <div key={m.key} className={box}>
                    <Field label={DOES[m.key]}>
                      <input className={input} value={m.label} onChange={(e) => set({ menu: patched(form.menu, i, { label: e.target.value }) })} />
                    </Field>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <Show checked={m.show} onChange={(v) => set({ menu: patched(form.menu, i, { show: v }) })} />
                      <Order index={i} count={form.menu.length} name={m.label} onMove={(step) => set({ menu: moved(form.menu, i, step) })} />
                    </div>
                  </div>
                ))}
              </Section>
            )}

            {tab === "Questions" && (
              <>
                <Section title="Occasions" text="Tap one to edit it. Each can ask one follow-up question.">
                  {form.occasions.map((o, i) => (
                    <Fold key={i} title={o.label || "New occasion"} note={words(o.options).join(", ") || "No follow-up question"} open={!o.label}>
                      <Field label="Occasion"><input className={input} value={o.label} onChange={(e) => set({ occasions: patched(form.occasions, i, { label: e.target.value }) })} /></Field>
                      <Field label="Follow-up question"><input className={input} value={o.question} onChange={(e) => set({ occasions: patched(form.occasions, i, { question: e.target.value }) })} /></Field>
                      <Field label="Answers" hint="Separate with commas. Leave empty to ask nothing."><textarea className={input} rows={2} value={o.options} onChange={(e) => set({ occasions: patched(form.occasions, i, { options: e.target.value }) })} /></Field>
                      <div className="flex justify-end">
                        <Order index={i} count={form.occasions.length} name={o.label} onMove={(step) => set({ occasions: moved(form.occasions, i, step) })} onRemove={() => set({ occasions: form.occasions.filter((_, j) => j !== i) })} />
                      </div>
                    </Fold>
                  ))}
                  <Add label="Add occasion" onClick={() => set({ occasions: [...form.occasions, { label: "", question: "", options: "" }] })} />
                </Section>
                <Section title="Makeup finishes" text="Offered when Find My Look asks which finish they like.">
                  {form.preferences.map((p, i) => (
                    <div key={i} className={`${box} flex flex-wrap justify-end gap-2`}>
                      <input className={input} aria-label={`Finish ${i + 1}`} value={p} onChange={(e) => set({ preferences: form.preferences.map((x, j) => (j === i ? e.target.value : x)) })} />
                      <Order index={i} count={form.preferences.length} name={p} onMove={(step) => set({ preferences: moved(form.preferences, i, step) })} onRemove={() => set({ preferences: form.preferences.filter((_, j) => j !== i) })} />
                    </div>
                  ))}
                  <Add label="Add finish" onClick={() => set({ preferences: [...form.preferences, ""] })} />
                </Section>
              </>
            )}

            {tab === "General" && (
              <Section title="Wording and behaviour">
                <Field label="Button text" hint="On the button that opens the chat."><input className={input} value={form.buttonText} onChange={(e) => set({ buttonText: e.target.value })} /></Field>
                <Field label="Subtitle" hint="Under the assistant's name."><input className={input} value={form.subtitle} onChange={(e) => set({ subtitle: e.target.value })} /></Field>
                <Field label="Welcome message" hint="The first thing a visitor reads."><textarea className={input} rows={3} value={form.welcomeMessage} onChange={(e) => set({ welcomeMessage: e.target.value })} /></Field>
                <Check label="Use AI to understand typed messages" checked={form.useAi} onChange={(useAi) => set({ useAi })} />
                <Check label="Minimise the assistant once the gallery has loaded" checked={form.autoMinimize} onChange={(autoMinimize) => set({ autoMinimize })} />
                {status && !status.configured && <p className="text-xs text-amber-700">AI is not set up yet (your developer can do this). The buttons still work.</p>}
              </Section>
            )}
          </div>
        </div>

        <aside className={`${tab === "Preview" ? "" : "hidden xl:block"} xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:overflow-y-auto xl:[scrollbar-width:none]`}>
          <div className={card}>
            <h2 className="mb-1 text-sm font-bold">Live preview</h2>
            <p className="mb-3 text-xs text-gray-500">Tap through it like a customer. It shows your unsaved changes and books nothing.</p>
            {preview
              ? <AssistantPanel info={{ enabled: true, buttonText: form.buttonText, welcomeMessage: form.welcomeMessage, whatsappMessage: "", subtitle: form.subtitle }} open preview={preview} onMinimise={() => {}} onClose={() => {}} />
              : <State loading />}
          </div>
        </aside>
      </div>

      <div className="sticky bottom-20 z-20 flex items-center gap-3 rounded-2xl border border-[#d9c3ea] bg-white/95 p-2 pl-3 shadow-xl shadow-purple-900/10 backdrop-blur lg:bottom-3">
        <p className={`min-w-0 flex-1 text-xs font-semibold ${dirty ? "text-amber-700" : "text-gray-500"}`}>{dirty ? "You have unpublished changes" : "Everything is published"}</p>
        <button type="button" className={`${primary} shrink-0`} disabled={saving || !dirty} onClick={publish}>{saving ? "Publishing…" : "Publish"}</button>
      </div>
    </div>
  );
}
