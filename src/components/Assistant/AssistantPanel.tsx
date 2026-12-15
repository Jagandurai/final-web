"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft, BookImage, Brush, Calendar as CalendarIcon, Check, ChevronRight, Crown, Flower2, Gem, Heart, Minus, PartyPopper,
  Pencil, RotateCcw, Scissors, Send, Sparkles, Wand2, X,
} from "lucide-react";
import Calendar from "@/src/components/Availability/Calendar";
import EnquirySheet, { type EnquiryRequest } from "@/src/components/Enquiry/EnquirySheet";
import ShareActions from "@/src/components/Share/ShareActions";
import { createShareLink } from "@/src/components/Enquiry/share";
import { useBookingContext } from "@/src/components/Booking/BookingContext";
import { useFavorites } from "@/src/context/FavoritesContext";
import { useLookbook } from "@/src/context/LookbookContext";
import { useSettings } from "@/src/context/SettingsContext";
import { niceDate, thumb, track } from "@/src/lib/shared";
import type { ShareTarget } from "@/src/lib/sharing";
import type { AssistantInfo } from "./AssistantLauncher";
import { useChat } from "./useChat";
import { Bubble, ChoiceCards, ContactBubble, FilterChips, QuickActions, ShareBubble, icons, type QuickAction } from "./ChatView";

type Option = { value: string; label: string };
type Question = { dimension: string; text: string; optional: boolean; multiple: boolean; options: Option[] };
type Reply = {
  answers: Record<string, string[]>;
  labels: Record<string, string>;
  skipped: string[];
  eventDate: string;
  openCalendar: boolean;
  notes: string[];
  question: Question | null;
  results: {
    message: string;
    exact: boolean;
    total: number;
    ids: string[];
    preview: { id: string; url: string }[];
    url: string;
    albums: { slug: string; name: string; cover: string }[];
  } | null;
};
/** One session shared by the desktop and the mobile layouts. */
type Saved = { notes: string[]; reply: Reply | null; date: string; texts: Record<string, string>; started: boolean };

export const STORE = "ll_assistant";
const EMPTY: Saved = { notes: [], reply: null, date: "", texts: {}, started: false };
const load = (): Saved => {
  try {
    const value = JSON.parse(sessionStorage.getItem(STORE) ?? "null");
    if (value && typeof value === "object" && "texts" in value) return { ...EMPTY, ...value };
  } catch {}
  return EMPTY;
};

/** Icons are picked from the words of an answer, never configured per answer, so nothing is hardcoded to one gallery. */
const ICONS: [RegExp, typeof Sparkles][] = [
  [/hair|bun|braid|curl|plait|updo/i, Scissors],
  [/wedding|bridal|bride|marriage/i, Crown],
  [/engagement|reception|ring/i, Gem],
  [/party|festival|function|birthday/i, PartyPopper],
  [/makeup|make-up|hd|airbrush|matte|dewy|lip/i, Brush],
  [/natural|floral|flower|traditional|modern/i, Flower2],
];
const iconFor = (label: string) => ICONS.find(([pattern]) => pattern.test(label))?.[1] ?? Wand2;

const ghost = "inline-flex items-center gap-1.5 rounded-full border border-[#e3c6ec] bg-white px-3.5 py-2 text-sm font-semibold text-[#6d227f] transition hover:bg-[#f8eefb] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7b1fa2] active:scale-[0.98]";
const solid = "inline-flex items-center justify-center gap-1.5 rounded-full bg-[#7b1fa2] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#6a1b8a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7b1fa2] disabled:opacity-40";

function useDesktop() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 640px)");
    const sync = () => setDesktop(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return desktop;
}

/** Height actually visible above a virtual keyboard. */
function useVisibleHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const sync = () => setHeight(Math.round(viewport.height));
    sync();
    viewport.addEventListener("resize", sync);
    return () => viewport.removeEventListener("resize", sync);
  }, []);
  return height;
}

function AnswerCard({ option, selected, disabled, onPick }: { option: Option; selected: boolean; disabled: boolean; onPick: () => void }) {
  const Icon = iconFor(option.label);
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      onClick={onPick}
      className={`group relative flex min-h-[56px] items-center gap-3 rounded-2xl border p-3 text-left transition motion-safe:active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7b1fa2] ${
        selected ? "border-[#7b1fa2] bg-[#f4e6f9] shadow-sm" : "border-[#ead3f1] bg-white hover:border-[#c9a0d6] hover:bg-[#fcf6fe]"
      }`}
    >
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${selected ? "bg-[#7b1fa2] text-white" : "bg-[#f4e6f9] text-[#7b1fa2]"}`}>
        <Icon size={17} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1 break-words text-sm font-semibold text-[#3d1a47]">{option.label}</span>
      {selected && <Check size={18} className="shrink-0 text-[#7b1fa2]" aria-label="Selected" />}
    </button>
  );
}

function Thinking({ text = "Finding your perfect look" }: { text?: string }) {
  return (
    <p className="flex items-center gap-2 text-xs text-[#6a6270]" role="status">
      <span className="flex gap-1" aria-hidden="true">
        {[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 rounded-full bg-[#7b1fa2] motion-safe:animate-pulse" style={{ animationDelay: `${i * 150}ms` }} />)}
      </span>
      {text}…
    </p>
  );
}

export default function AssistantPanel({ info, open, onMinimise, onClose }: { info: AssistantInfo; open: boolean; onMinimise: () => void; onClose: () => void }) {
  const router = useRouter();
  const settings = useSettings();
  const { bookDate } = useBookingContext() as unknown as { bookDate: (date: string, slot: string) => void };
  const lookbook = useLookbook();
  const favourites = useFavorites();
  const desktop = useDesktop();
  const path = usePathname();
  const chat = useChat({ info, open, minimise: onMinimise });
  const visible = useVisibleHeight();
  const [state, setState] = useState<Saved>(load);
  const [calendar, setCalendar] = useState(false);
  const [calendarOff, setCalendarOff] = useState(false);
  const [slot, setSlot] = useState("");
  const [picks, setPicks] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");
  const [enquiry, setEnquiry] = useState<EnquiryRequest | null>(null);
  const [step, setStep] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const { notes, reply, date, texts, started } = state;
  const question = reply?.question ?? null;
  const results = reply?.results ?? null;

  useEffect(() => {
    try {
      sessionStorage.setItem(STORE, JSON.stringify(state));
    } catch {}
  }, [state]);

  // Scroll only the conversation, never the page behind it.
  useEffect(() => {
    if (!open) return;
    const box = scroller.current;
    if (box) box.scrollTo({ top: box.scrollHeight, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [open, reply, notes, calendar, busy, desktop]);

  useEffect(() => {
    if (open) panel.current?.focus({ preventScroll: true });
  }, [open]);

  const ask = async (body: Record<string, unknown>, afterwards?: (next: Reply) => void) => {
    if (busy) return;
    setBusy(true);
    setFailed("");
    setPicks([]);
    setAll(false);
    setCalendar(false);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ answers: reply?.answers ?? {}, skipped: reply?.skipped ?? [], eventDate: date, ...body }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.error || "Something went wrong");
      const next: Reply = result.data;
      setState((s) => ({
        ...s,
        started: true,
        date: next.eventDate,
        reply: next,
        notes: next.notes,
        texts: next.question ? { ...s.texts, [next.question.dimension]: next.question.text } : s.texts,
      }));
      setStep((n) => n + 1);
      if (next.openCalendar) setCalendar(true);
      afterwards?.(next);
    } catch (error) {
      setFailed(`${(error as Error).message || "Network problem"}. Please try again, or browse the gallery.`);
    } finally {
      setBusy(false);
    }
  };

  const restart = () => {
    chat.restart();
    setState(EMPTY);
    setCalendar(false);
    setPicks([]);
    setFailed("");
    setTyping(false);
    try {
      sessionStorage.removeItem(STORE);
    } catch {}
  };

  const answer = (values: Option[]) => {
    if (!question) return;
    ask({ answers: { ...reply!.answers, [question.dimension]: values.map((v) => v.value) }, picked: values.map((v) => v.value) });
  };
  const skip = () => question && ask({ skipped: [...reply!.skipped, question.dimension] });
  const change = (dimension: string) => {
    if (!reply) return;
    const answers = { ...reply.answers };
    delete answers[dimension];
    ask({ answers, skipped: reply.skipped.filter((d) => d !== dimension) });
  };
  const answered = Object.keys(reply?.labels ?? {});
  const history = [...answered, ...(reply?.skipped ?? [])];
  const back = () => {
    const last = history[history.length - 1];
    if (last) change(last);
  };

  const send = (e: FormEvent) => {
    e.preventDefault();
    const message = text.trim();
    if (!message) return;
    setText("");
    setTyping(false);
    // Typed requests go to the conversation engine; the guided questions are one of its tools.
    if (reply) setState((s) => ({ ...s, reply: null, notes: [] }));
    chat.send(message);
  };

  const pickDate = async (day: string, chosenSlot: string) => {
    setSlot(chosenSlot);
    if (day === date) return;
    setState((s) => ({ ...s, date: day, notes: [`${niceDate(day)} is currently available. You can send an enquiry to confirm your appointment.`] }));
  };
  const calendarDisabled = useCallback(() => setCalendarOff(true), []);

  const recommendationTarget: ShareTarget = {
    kind: "recommendation",
    title: "Looks picked for you",
    count: results?.ids.length,
    resolveUrl: () => createShareLink(results!.ids),
  };
  const chosenLabels = Object.entries(reply?.labels ?? {});
  const enquire = () =>
    setEnquiry({
      template: info.whatsappMessage,
      imageIds: results?.ids,
      service: chosenLabels.map(([, label]) => label).join(", "),
      date,
      event: "assistant_whatsapp",
    });
  const viewLooks = () => {
    track("assistant_view");
    router.push(results!.url);
    onMinimise();
  };

  const options = question ? (all || !desktop ? question.options : question.options.slice(0, 8)) : [];
  const message = notes.length ? notes.join(" ") : "";
  const number = answered.length + (reply?.skipped.length ?? 0) + 1;

  // ---- shared pieces -------------------------------------------------------------------------
  const cards = question && (
    <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2" role="group" aria-label={question.text}>
      {options.map((o) => (
        <AnswerCard
          key={o.value}
          option={o}
          disabled={busy}
          selected={picks.includes(o.value)}
          onPick={() => (question.multiple ? setPicks(picks.includes(o.value) ? picks.filter((p) => p !== o.value) : [...picks, o.value]) : (setPicks([o.value]), answer([o])))}
        />
      ))}
      {!all && desktop && question.options.length > options.length && (
        <button type="button" className={`${ghost} justify-center`} onClick={() => setAll(true)}>More options</button>
      )}
    </div>
  );

  const questionActions = question && (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold text-[#6d227f]">
      {question.multiple && (
        <button type="button" className={solid} disabled={!picks.length || busy} onClick={() => answer(question.options.filter((o) => picks.includes(o.value)))}>
          Continue <ChevronRight size={15} aria-hidden="true" />
        </button>
      )}
      <button type="button" className="underline" onClick={skip}>{question.optional ? "Skip" : "Not sure"}</button>
      <button type="button" className="underline" onClick={() => ask({ showResults: true })}>Show looks now</button>
    </div>
  );

  const resultView = results && (
    <div className="space-y-3">
      <div className="rounded-2xl bg-white p-3 shadow-sm">
        <p className="text-sm font-semibold text-[#3d1a47]">
          {results.total > 0
            ? results.exact
              ? `Based on your preferences, we've found ${results.total} look${results.total > 1 ? "s" : ""} for you.`
              : results.message
            : results.message}
        </p>
        {chosenLabels.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Your preferences">
            {chosenLabels.map(([dimension, label]) => (
              <li key={dimension}>
                <button type="button" onClick={() => change(dimension)} aria-label={`Change ${label}`} className="flex items-center gap-1 rounded-full bg-[#f1e2f6] px-2.5 py-1 text-xs text-[#5b2168]">
                  {label} <Pencil size={10} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {busy && (
        <div className="grid grid-cols-3 gap-2" aria-hidden="true">
          {[0, 1, 2].map((i) => <div key={i} className="aspect-square rounded-xl bg-[#f1e2f6] motion-safe:animate-pulse" />)}
        </div>
      )}
      {!busy && results.preview.length > 0 && (
        <div className="grid grid-cols-3 gap-2" data-testid="assistant-results">
          {results.preview.map((p) => (
            <div key={p.id} className="relative">
              <Link href={results.url} onClick={onMinimise} aria-label="View recommended look">
                <img src={thumb(p.url, 300)} alt="Recommended look" className="aspect-square w-full rounded-xl object-cover" />
              </Link>
              <button
                type="button"
                onClick={() => favourites.toggle(p.id)}
                aria-label={favourites.has(p.id) ? "Remove from Favourites" : "Add to Favourites"}
                aria-pressed={favourites.has(p.id)}
                className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-[#d81b60] shadow"
              >
                <Heart size={14} fill={favourites.has(p.id) ? "currentColor" : "none"} />
              </button>
              <button
                type="button"
                onClick={() => lookbook.pick([p.id], [p.url])}
                aria-label="Add to Lookbook"
                className="absolute bottom-1 right-1 flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-[#7b1fa2] shadow"
              >
                <BookImage size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
      {results.albums.map((a) => (
        <Link key={a.slug} href={`/gallery/album/${a.slug}`} onClick={onMinimise} className="flex items-center gap-2 rounded-xl bg-white p-2 shadow-sm">
          <img src={thumb(a.cover, 200)} alt="" className="h-12 w-12 rounded-lg object-cover" />
          <span className="text-sm font-semibold text-[#4f235d]">Complete look: {a.name}</span>
        </Link>
      ))}
      {results.total > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={solid} onClick={viewLooks}>View {results.total} Looks</button>
          <button type="button" className={ghost} onClick={() => lookbook.pick(results.ids, results.preview.map((p) => p.url))}>
            <BookImage size={14} aria-hidden="true" /> Add to Lookbook
          </button>
          <ShareActions variant="light" target={recommendationTarget} onAction={() => track("assistant_share")} />
          <button type="button" className={`${ghost} !border-[#25D366] !bg-[#25D366] !text-white`} onClick={enquire}>Enquire with Lovely Looks</button>
        </div>
      )}
      <div className="flex gap-4 text-xs font-semibold text-[#6d227f]">
        <button type="button" className="underline" onClick={back}>Edit preferences</button>
        <button type="button" className="underline" onClick={restart}>Start again</button>
        <button type="button" className="underline" onClick={() => setCalendar(true)}>Check a date</button>
      </div>
    </div>
  );

  const calendarView = calendar && (
    <div className="rounded-2xl bg-white p-3 shadow-sm">
      {calendarOff ? <p className="text-sm">Please contact Lovely Looks to check a date.</p> : <Calendar value={date} slot={slot} onSelect={pickDate} onDisabled={calendarDisabled} />}
      <div className="mt-2 flex flex-wrap gap-2">
        {date && !calendarOff && <button type="button" className={ghost} onClick={() => { onMinimise(); bookDate(date, slot); }}>Request appointment</button>}
        <button type="button" className={ghost} onClick={() => setEnquiry({ template: settings.messages.appointment, date, event: "assistant_whatsapp" })}>Ask on WhatsApp</button>
      </div>
    </div>
  );

  const hidden = (info.hiddenActions ?? "").split(",").map((k) => k.trim());
  const plan = (key: string, label: string, icon: React.ReactNode, intent: Record<string, unknown>): QuickAction => ({ key, label, icon, run: () => chat.quickPlan(intent, label) });
  // Only actions that fit the page the customer is on, and only features that are switched on.
  const quickActions: QuickAction[] = (() => {
    const list: QuickAction[] = [];
    const on = (key: string) => !hidden.includes(key);
    if (path.startsWith("/favourites")) {
      list.push(plan("share-fav", "Share my Favourites", <icons.Share2 size={17} />, { intent: "share", scope: "favourites" }));
      list.push({ key: "to-lookbook", label: "Add to Lookbook", icon: <icons.BookPlus size={17} />, run: () => favourites.ids?.length && lookbook.pick(favourites.ids) });
      if (on("explore")) list.push(plan("explore", "Explore Gallery", <icons.Compass size={17} />, { intent: "navigate", page: "gallery" }));
    } else if (path.startsWith("/lookbook/")) {
      list.push(plan("share-book", "Share this Lookbook", <icons.Share2 size={17} />, { intent: "share", scope: "lookbook" }));
      if (on("explore")) list.push(plan("explore", "Add photographs", <icons.Compass size={17} />, { intent: "navigate", page: "gallery" }));
      if (on("lookbooks")) list.push(plan("lookbooks", "My Lookbooks", <icons.BookImage size={17} />, { intent: "lookbooks" }));
    } else {
      if (on("explore")) list.push(plan("explore", path.startsWith("/gallery") ? "Show all looks" : "Explore Gallery", <icons.Compass size={17} />, { intent: "navigate", page: "gallery" }));
      // Generated from the published categories that have photographs.
      for (const c of chat.quick.slice(0, path.startsWith("/gallery") ? 2 : 3)) list.push({ key: `find-${c.label}`, label: `Find ${c.label}`, icon: <icons.Sparkles size={17} />, run: () => chat.quickPlan(c.plan as Record<string, unknown>, `Find ${c.label}`) });
      if (path.startsWith("/gallery") && chat.chips.length) list.push(plan("share-results", "Share these looks", <icons.Share2 size={17} />, { intent: "share", scope: "results" }));
      if (on("favourites")) list.push(plan("fav", "My Favourites", <icons.Heart size={17} />, { intent: "favourites" }));
      if (on("lookbooks")) list.push(plan("lookbooks", "My Lookbooks", <icons.BookImage size={17} />, { intent: "lookbooks" }));
      if (on("book")) list.push(plan("book", "Book Appointment", <icons.CalendarDays size={17} />, { intent: "appointment" }));
      if (on("contact")) list.push(plan("contact", "Contact Us", <icons.Phone size={17} />, { intent: "navigate", page: "contact" }));
    }
    return list.slice(0, 8);
  })();

  const intro = !started && !reply && !chat.state.messages.length && (
    <div className="space-y-3">
      <p className="rounded-2xl bg-white p-3 text-sm text-[#333] shadow-sm">{info.welcomeMessage}</p>
      <button type="button" className={solid} onClick={() => ask({ answers: {}, skipped: [] })}>
        <Sparkles size={16} aria-hidden="true" /> Find my look
      </button>
      <QuickActions actions={quickActions} disabled={chat.busy} />
      <button type="button" className={ghost} onClick={() => setCalendar(true)}>
        <CalendarIcon size={14} aria-hidden="true" /> Check availability
      </button>
    </div>
  );

  const messages = chat.state.messages;
  const lastIndex = messages.length - 1;
  const renderMessage = (m: (typeof messages)[number], i: number) => (
    <div key={m.id} className="space-y-2">
      {m.text && <Bubble role={m.role}>{m.text}</Bubble>}
      {m.choice && (
        <div className={m.closed || i !== lastIndex ? "opacity-60" : ""}>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#7b1fa2]">{m.choice.title}</p>
          <ChoiceCards cards={m.choice.cards} disabled={chat.busy || Boolean(m.closed) || i !== lastIndex} onPick={(card) => chat.pick(card)} />
        </div>
      )}
      {m.share && <ShareBubble share={m.share} />}
      {m.contact && <ContactBubble onEnquire={() => setEnquiry({ template: info.whatsappMessage, event: "assistant_whatsapp" })} />}
    </div>
  );
  const chatDesktop = !reply && messages.map(renderMessage);
  // Phones show only the current step: the latest assistant message with its options.
  const currentIndex = messages.map((m) => m.role).lastIndexOf("assistant");
  const chatMobile = !reply && currentIndex >= 0 && lastIndex === currentIndex && renderMessage(messages[currentIndex], currentIndex);
  const chipRow = !reply && chat.chips.length > 0 && <FilterChips chips={chat.chips} disabled={chat.busy} onRemove={chat.removeChip} />;

  const textForm = (
    <form onSubmit={send} className="flex gap-2">
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={300}
        placeholder="Tell me what you're looking for"
        aria-label="Tell us what you're looking for"
        autoFocus={!desktop}
        className="min-w-0 flex-1 rounded-full border border-[#efd9f5] px-4 py-2.5 text-base text-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7b1fa2] sm:text-sm"
      />
      <button type="submit" disabled={busy || !text.trim()} aria-label="Send" className="flex h-10 w-10 items-center justify-center rounded-full bg-[#7b1fa2] text-white disabled:opacity-40">
        <Send size={16} aria-hidden="true" />
      </button>
    </form>
  );

  const errorView = failed && (
    <p role="alert" className="rounded-2xl bg-red-50 p-3 text-sm text-red-800">
      {failed}{" "}
      <button type="button" className="font-semibold underline" onClick={() => setFailed("")}>Dismiss</button>
    </p>
  );

  const header = (compact: boolean): ReactNode => (
    <header className="flex items-center gap-3 bg-[linear-gradient(90deg,#7b1fa2,#d81b60)] px-4 py-3 text-white">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20" aria-hidden="true"><Sparkles size={18} /></span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate font-semibold">Beauty Assistant</span>
        {!compact && <span className="block truncate text-xs text-white/85">{info.subtitle || "Your personal beauty consultant"}</span>}
      </span>
      {(started || chat.state.messages.length > 0) && <button type="button" onClick={restart} aria-label="Start new conversation" title="Start new conversation" className="rounded-full p-1.5 hover:bg-white/15"><RotateCcw size={17} /></button>}
      <button type="button" onClick={onMinimise} aria-label="Minimise assistant" className="rounded-full p-1.5 hover:bg-white/15"><Minus size={19} /></button>
      <button type="button" onClick={() => { restart(); onClose(); }} aria-label="Close assistant" className="rounded-full p-1.5 hover:bg-white/15"><X size={19} /></button>
    </header>
  );

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") onMinimise();
  };

  // ---- desktop: floating conversation ----------------------------------------------------------
  if (desktop) {
    return (
      <div
        ref={panel}
        tabIndex={-1}
        onKeyDown={onKey}
        role="dialog"
        aria-label="Beauty assistant"
        hidden={!open}
        className={`fixed bottom-5 right-4 z-[10001] ${open ? "flex" : "hidden"} h-[min(640px,78dvh)] w-[min(440px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-[#ead3f1] bg-[#fff8fc] shadow-2xl outline-none motion-safe:animate-[fadeUp_.2s_ease-out]`}
      >
        {header(false)}
        <div ref={scroller} className="flex-1 space-y-3 overflow-y-auto overscroll-contain p-4 text-sm text-[#333]" aria-live="polite">
          {intro}
          {/* Earlier answers stay in the conversation and can be edited. */}
          {history.map((dimension) => (
            <div key={dimension} className="space-y-1.5">
              <p className="w-fit max-w-[88%] rounded-2xl bg-white px-3 py-2 text-xs text-[#6a6270] shadow-sm">{texts[dimension] || dimension.replaceAll("-", " ")}</p>
              <button type="button" onClick={() => change(dimension)} aria-label={`Change answer: ${reply?.labels[dimension] ?? "Skipped"}`} className="ml-auto flex w-fit max-w-[88%] items-center gap-2 rounded-2xl bg-[#7b1fa2] px-3 py-2 text-left text-white">
                <span>{reply?.labels[dimension] ?? "Skipped"}</span> <Pencil size={11} aria-hidden="true" />
              </button>
            </div>
          ))}
          {chatDesktop}
          {message && <p className="w-fit max-w-[88%] rounded-2xl bg-white px-3 py-2 shadow-sm">{message}</p>}
          {question && (
            <div>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[#7b1fa2]">Question {number}</p>
              <p className="mb-3 w-fit max-w-[92%] rounded-2xl bg-white p-3 font-semibold text-[#3d1a47] shadow-sm">{question.text}</p>
              {cards}
              {questionActions}
            </div>
          )}
          {resultView}
          {calendarView}
          {(busy || chat.busy) && <Thinking text={results || question ? "Finding your perfect look" : "One moment"} />}
          {errorView}
        </div>
        <div className="space-y-2 border-t border-[#ead3f1] bg-white p-3">{chipRow}{textForm}</div>
        {enquiry && <EnquirySheet request={enquiry} onClose={() => setEnquiry(null)} />}
      </div>
    );
  }

  // ---- mobile: compact bottom sheet, one question at a time -------------------------------------
  const maxHeight = visible ? Math.min(Math.round(visible * 0.8), visible - 12) : undefined;
  return (
    <div
      className={`fixed inset-0 z-[10001] ${open ? "block" : "hidden"}`}
      onKeyDown={onKey}
    >
      <button type="button" aria-label="Minimise assistant" className="absolute inset-0 bg-black/30" onClick={onMinimise} tabIndex={-1} />
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-label="Beauty assistant"
        style={{ maxHeight: maxHeight ?? "78dvh", bottom: 0 }}
        className="absolute inset-x-0 bottom-0 flex min-h-[40dvh] flex-col overflow-hidden rounded-t-3xl bg-[#fff8fc] shadow-2xl outline-none motion-safe:animate-[sheetUp_.22s_ease-out]"
      >
        {header(true)}
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-4" aria-live="polite">
          <div key={`${step}:${messages.length}`} className="space-y-3 motion-safe:animate-[fadeUp_.2s_ease-out]">
            {intro}
            {chatMobile}
            {question && (
              <>
                <div>
                  <div className="mb-2 flex items-center gap-2" aria-label={`Question ${number}`}>
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[#7b1fa2]">Question {number}</span>
                    <span className="flex flex-1 gap-1" aria-hidden="true">
                      {Array.from({ length: number }, (_, i) => <span key={i} className={`h-1 flex-1 rounded-full ${i < number - 1 ? "bg-[#7b1fa2]" : "bg-[#e3c6ec]"}`} />)}
                    </span>
                  </div>
                  <h2 className="text-lg font-semibold leading-snug text-[#3d1a47]">{question.text}</h2>
                  <p className="mt-0.5 text-xs text-[#6a6270]">{question.multiple ? "Choose one or more, then continue." : "Tap an option to continue."}</p>
                </div>
                {message && <p className="rounded-xl bg-white p-2.5 text-xs text-[#6a6270]">{message}</p>}
                {cards}
              </>
            )}
            {!question && message && !results && <p className="rounded-xl bg-white p-3 text-sm shadow-sm">{message}</p>}
            {resultView}
            {calendarView}
            {(busy || chat.busy) && <Thinking />}
            {errorView}
          </div>
        </div>
        <div className="space-y-2 border-t border-[#ead3f1] bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          {chipRow}
          {typing && textForm}
          {question && (
            <div className="flex items-center gap-2">
              <button type="button" onClick={back} disabled={!history.length || busy} aria-label="Previous question" className={`${ghost} !px-3 disabled:opacity-40`}>
                <ArrowLeft size={16} aria-hidden="true" />
              </button>
              {question.multiple ? (
                <button type="button" className={`${solid} flex-1`} disabled={!picks.length || busy} onClick={() => answer(question.options.filter((o) => picks.includes(o.value)))}>
                  Continue <ChevronRight size={15} aria-hidden="true" />
                </button>
              ) : (
                <button type="button" className={`${ghost} flex-1 justify-center`} onClick={skip}>{question.optional ? "Skip" : "Not sure"}</button>
              )}
              <button type="button" className={`${ghost} whitespace-nowrap`} onClick={() => ask({ showResults: true })}>Show looks</button>
            </div>
          )}
          {!typing && (
            <button type="button" onClick={() => setTyping(true)} className="flex w-full items-center justify-center gap-1.5 text-xs font-semibold text-[#6d227f] underline">
              <Wand2 size={13} aria-hidden="true" /> Tell us what you&apos;re looking for
            </button>
          )}
        </div>
        {enquiry && <EnquirySheet request={enquiry} onClose={() => setEnquiry(null)} />}
      </div>
    </div>
  );
}
