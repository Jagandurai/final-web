"use client";

import DateInput from "@/src/components/DateInput";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft, CalendarDays, Check, Clock, Home, Images, Minus, Scissors, Send, Sparkles, Wand2, X, Brush, Flower2,
} from "lucide-react";
import Calendar from "@/src/components/Availability/Calendar";
import { GALLERY_APPLY, GALLERY_PENDING, GALLERY_STATE, OPEN_LIKED, RESULTS_ID, whenGalleryLoaded } from "@/src/lib/galleryBridge";
import { claimScroll, scrollToSection } from "@/src/lib/scroll";
import { businessToday, niceDate, track } from "@/src/lib/shared";
import type { Catalogue, Receipt, Understood } from "@/src/lib/assistant";
import type { AssistantInfo } from "./AssistantLauncher";
import {
  EMPTY, MENU_GREETING, afterRole, needsRole, chosen, hasAnother, options, question, recommend, sectionFor, serviceNamed, tidy, withRoot,
  type Data, type Option, type Saved, type Step,
} from "./flow";

export const STORE = "ll_assistant_flow";
type Message = { role: "user" | "assistant"; text: string; private?: boolean };
type State = Omit<Saved, "log"> & { log: Message[] };
const START: State = { step: "menu", data: EMPTY, history: [], log: [{ role: "assistant", text: MENU_GREETING }], receipt: null };

/** Name and number are never written to the browser; a reload asks for them again. */
function restore(): State {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE) ?? "null") as State | null;
    if (saved?.data && Array.isArray(saved.log)) {
      const step = saved.step === "phone" ? "name" : saved.step === "done" ? "menu" : saved.step;
      return { ...saved, step, receipt: null, data: { ...EMPTY, ...saved.data } };
    }
  } catch {}
  return START;
}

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
/** Height actually visible above a phone keyboard. */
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

const get = async <T,>(url: string, body?: unknown): Promise<T> => {
  const res = await fetch(url, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error || "Something went wrong"), { status: res.status });
  return json.data;
};

const iconFor = (label: string) =>
  /hair|bun|braid|curl/i.test(label) ? Scissors
    : /gallery|look(s)?$|view/i.test(label) ? Images
      : /book|appointment|send/i.test(label) ? CalendarDays
        : /makeup/i.test(label) ? Brush
          : /spa|facial|tan|nail|wax|thread|keratin/i.test(label) ? Flower2
            : /find|suggest/i.test(label) ? Wand2 : Sparkles;

const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7b1fa2]";
const pill = `inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#e9d5f1] bg-white px-3.5 text-xs font-semibold text-[#6d227f] transition hover:bg-[#f8eefb] disabled:opacity-40 ${focus}`;

/** `preview` shows the chat inside admin with unsaved settings: nothing is stored, counted, booked or opened. */
export default function AssistantPanel({ info, open, onMinimise, onClose, preview }: { info: AssistantInfo; open: boolean; onMinimise: () => void; onClose: () => void; preview?: Catalogue }) {
  const router = useRouter();
  const path = usePathname();
  const desktop = useDesktop() || Boolean(preview);
  const visible = useVisibleHeight();
  const [state, setState] = useState<State>(preview ? START : restore);
  const [fetched, setCatalogue] = useState<Catalogue | null>(null);
  const catalogue = preview ?? fetched;
  const count = (type: string, ref = "") => void (preview || track(type, ref));
  const [failed, setFailed] = useState("");
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  /** Extra choices for one turn, when a typed request matches several looks. */
  const [choices, setChoices] = useState<Option[] | null>(null);
  const [times, setTimes] = useState<{ date: string; slots: string[] } | null>(null);
  const [calendarOff, setCalendarOff] = useState(false);
  const running = useRef(false);
  const dated = useRef(false);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef(state);
  latest.current = state;
  const { step, data, history, log, receipt } = state;

  useEffect(() => {
    if (preview) return;
    try {
      const keep = { ...state, receipt: null, data: { ...state.data, name: "", phone: "" }, log: state.log.filter((m) => !m.private).slice(-30) };
      sessionStorage.setItem(STORE, JSON.stringify(keep));
    } catch {}
  }, [state]);

  // Fetched on every opening, so what the owner changed appears at once.
  const load = useCallback(() => {
    get<Catalogue>("/api/assistant/catalogue").then((c) => (setCatalogue(c), setFailed("")), (e: Error) => setFailed(e.message));
  }, []);
  useEffect(() => {
    if (open && !preview) load();
  }, [open, load, Boolean(preview)]);

  useEffect(() => {
    const box = scroller.current;
    if (!open || !box) return;
    const scroll = () => box.scrollTo({ top: desktop ? box.scrollHeight : 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    scroll();
    // The calendar and receipt can grow after they first appear.
    const observer = new ResizeObserver(scroll);
    for (const child of box.children) observer.observe(child);
    return () => observer.disconnect();
  }, [open, desktop, log.length, busy, times, choices, catalogue]);

  // The gallery's own filters are the truth: follow changes the customer makes by hand.
  useEffect(() => {
    if (!catalogue) return;
    const sync = () => {
      const applied = window.llGallery;
      if (!applied || latest.current.step !== "viewing") return;
      const params = new URLSearchParams(applied.query);
      const has = (key: string, value: string) => (params.get(key)?.split(",") ?? []).includes(value);
      const sections = catalogue.gallery;
      const looks = sections.flatMap((g) => g.looks.filter((l) => has(l.key, l.value)).map((l) => ({ l, g })));
      const section = looks[0]?.g ?? sections.find((g) => has(g.root.key, g.root.value));
      setState((s) => ({ ...s, data: { ...s.data, look: looks.map((x) => x.l.label).join(", ") || section?.root.label || "", section: section?.root.id ?? "" } }));
    };
    sync();
    window.addEventListener(GALLERY_STATE, sync);
    return () => window.removeEventListener(GALLERY_STATE, sync);
  }, [catalogue, open, path]);

  useEffect(() => {
    if (step !== "time" || times?.date === data.date || !data.date) return;
    get<{ slots: string[] }>(`/api/assistant/catalogue?date=${data.date}`).then(
      (r) => setTimes({ date: data.date, slots: r.slots }),
      () => setTimes({ date: data.date, slots: [] }),
    );
  }, [step, data.date, times]);

  const say = (message: string, role: Message["role"] = "assistant", secret = false) =>
    setState((s) => ({ ...s, log: [...s.log.slice(-60), { role, text: message, private: secret }] }));

  /** Moves to a step and asks its question. Answers already given are not asked again. */
  const go = (to: Step, patch: Partial<Data> = {}, note = "") => {
    if (!catalogue) return;
    let next = tidy(latest.current.data, patch);
    let target = to;
    if (target === "occasion" && next.occasion) target = "role";
    if (target === "role" && (next.role || !needsRole(catalogue, next))) target = afterRole(next);
    if (target === "preference" && next.preference) target = "hair_length";
    if ((target === "preference" || target === "hair_length") && next.flow === "makeup" && (target === "hair_length" || next.preference)) target = "recommend";
    if (target === "hair_length" && next.hairLength) target = "recommend";
    if (target === "recommend") {
      next = {
        ...next,
        makeup: next.flow === "hairstyle" ? "" : recommend(catalogue, next, "makeup")?.name ?? "",
        hairstyle: next.flow === "makeup" ? "" : recommend(catalogue, next, "hairstyle")?.name ?? "",
      };
    }
    if (target === "recommend") count("assistant_recommend");
    // Once per booking attempt, however often the customer goes back.
    if (target === "date" && !dated.current) {
      dated.current = true;
      count("assistant_date");
    }
    if (target === "phone" && !next.requestId) next = { ...next, requestId: crypto.randomUUID() };
    latest.current = { ...latest.current, step: target, data: next };
    setChoices(null);
    setState((s) => ({
      ...s,
      step: target,
      data: next,
      receipt: null,
      history: s.step === target || s.step === "done" ? s.history : [...s.history.slice(-30), s.step],
      log: [...s.log.slice(-60), ...(note ? [{ role: "assistant" as const, text: note }] : []), { role: "assistant", text: question(target, next, catalogue), private: target === "phone" }],
    }));
  };

  const menu = () => {
    dated.current = false;
    setChoices(null);
    setState((s) => ({ step: "menu", data: EMPTY, history: [], receipt: null, log: [...s.log.slice(-60), { role: "assistant", text: catalogue?.greeting || MENU_GREETING }] }));
  };
  const back = () => {
    if (!catalogue) return;
    setChoices(null);
    setState((s) => {
      // A typing step is skipped: going back returns to the question before it.
      const rest = [...s.history];
      let previous = rest.pop() ?? "menu";
      while ((previous === "type" || previous === "unlisted") && rest.length) previous = rest.pop()!;
      return { ...s, step: previous, history: rest, log: [...s.log, { role: "assistant", text: question(previous, s.data, catalogue) }] };
    });
  };

  const showPage = (to: string, message: string) => {
    say(message);
    if (preview) return;
    if (window.location.pathname !== to) router.push(to);
    if (info.autoMinimize !== false) onMinimise();
  };

  /** Applies filters in the existing gallery and minimises once the photographs are really there. */
  const openGallery = async (params: Record<string, string[]>, patch: Partial<Data> = {}, liked = false) => {
    if (preview) return say("Preview: on your website this opens the gallery with these looks.");
    const query = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, v.join()])).toString();
    const url = `/gallery${query ? `?${query}` : ""}`;
    setBusy(true);
    try {
      sessionStorage.setItem(GALLERY_PENDING, JSON.stringify({ sort: "latest" }));
      if (liked) sessionStorage.setItem(OPEN_LIKED, "1");
    } catch {}
    const waiting = whenGalleryLoaded(query, liked);
    const elsewhere = window.location.pathname !== "/gallery";
    // Arriving from another page, the saved gallery position must not be restored.
    if (elsewhere) claimScroll();
    if (!elsewhere) {
      sessionStorage.removeItem(GALLERY_PENDING);
      sessionStorage.removeItem(OPEN_LIKED);
      window.history.replaceState(window.history.state, "", url);
      window.dispatchEvent(new CustomEvent(GALLERY_APPLY, { detail: { query, sort: "latest", liked } }));
    } else router.push(url);
    const loaded = await waiting;
    setBusy(false);
    if (!loaded || !loaded.total) claimScroll(false);
    if (!loaded) return say("The gallery is taking longer than expected. Please try again.");
    // Stay open and offer something else.
    if (!loaded.total) return go("gallery", {}, liked ? "None of your Favourites match that. Here is what you can explore." : "There are no photographs for that just now. Here is what you can explore.");
    count("assistant_view");
    if (patch.look) count("assistant_look", patch.look);
    go("viewing", patch, `${loaded.total} look${loaded.total === 1 ? "" : "s"} shown in the gallery.`);
    if (info.autoMinimize !== false) onMinimise();
    scrollToSection(RESULTS_ID);
  };

  const another = () => {
    if (!catalogue) return;
    if (!hasAnother(catalogue, data)) return say("That is everything we have to suggest for this right now. You can book it, or tell me what you have in mind.");
    go("recommend", { seen: [...data.seen, data.makeup, data.hairstyle].filter(Boolean) });
  };

  const pick = (option: Option) => {
    if (running.current || busy) return;
    say(option.label, "user");
    count("assistant_tap", option.label);
    if (option.menu) return menu();
    if (option.type) {
      go("type");
      setTimeout(() => input.current?.focus(), 50);
      return;
    }
    if (option.effect && "gallery" in option.effect) {
      const section = catalogue && sectionFor(catalogue, data.group);
      return void openGallery(option.effect.gallery.params, { look: "", section: data.section || section?.root.id || "", ...option.set }, option.effect.gallery.liked);
    }
    if (option.effect) return showPage(option.effect.page, `Opening ${option.label}.`);
    if (option.to) return go(option.to, option.set);
    another();
  };

  /** A typed message, at any stage. */
  const interpret = async (message: string, context: Step) => {
    if (!catalogue) return;
    if (preview) return say("Preview: typed messages are answered on your website.");
    const c = catalogue;
    const lower = message.toLowerCase();
    if (/\b(remove|clear)\b.*\bfilters?\b/.test(lower)) return openGallery({}, { look: "", section: "" });
    if (/\bchange\b.*\bfilters?\b/.test(lower)) return go(data.section ? "looks" : "gallery");
    const u = await get<Understood>("/api/assistant/understand", { message });

    if (u.intent === "menu") return menu();
    if (u.intent === "back") return back();
    if (u.intent === "off_topic") return say("I can only help with Lovely Looks services, looks and appointments.");
    if (u.intent === "change_date") return chosen(latest.current.data).length || data.custom ? go("date", { date: "", slot: "" }) : say("Let's choose a service first.");
    if (u.intent === "another" && context === "recommend") return another();
    if (u.source === "lookbook") return showPage("/lookbook", "Opening your Lookbooks. Choose the one you'd like to see.");

    const all = c.gallery.flatMap((g) => [g.root, ...g.looks].map((look) => ({ look, root: g.root, group: g.group })));
    const looks = all.filter((x) => u.looks.includes(x.look.label) && (!u.groups.length || !x.group || u.groups.includes(x.group)));
    const wantsGallery = u.intent === "gallery" || context === "looks" || context === "gallery" || context === "viewing";
    if (u.source === "favourites") return openGallery(looks[0] ? withRoot(looks[0].root, looks[0].look) : {}, { look: "Favourites" }, true);
    if (wantsGallery && u.intent !== "book") {
      const tags = looks.filter((x) => x.look.id !== x.root.id);
      const found = tags.length ? tags : looks;
      const apply = (x: (typeof all)[number]) => openGallery(withRoot(x.root, x.look), { look: x.look.label, section: x.root.id, group: x.group ?? "makeup" });
      if (found.length === 1) return apply(found[0]);
      if (found.length > 1) {
        say("I found a few that match. Which would you like?");
        return setChoices(found.slice(0, 8).map((x) => ({ label: x.look.label, set: { look: x.look.label, section: x.root.id }, effect: { gallery: { params: withRoot(x.root, x.look) } } })));
      }
      const section = c.gallery.find((g) => g.group && u.groups.includes(g.group));
      if (section) {
        return /\ball\b/.test(lower)
          ? openGallery({ [section.root.key]: [section.root.value] }, { look: section.root.label, section: section.root.id })
          : go("looks", { section: section.root.id, group: section.group! }, /\b(show|see|view)\b/.test(lower) && lower.split(/\s+/).length > 2 ? "I couldn't find that exact look. These are available:" : "");
      }
      return go("gallery", {}, context === "type" || context === "looks" ? "That look isn't available just now. Here is what you can explore." : "");
    }

    const patch: Partial<Data> = { ...(u.occasion && { occasion: u.occasion, role: u.role }), ...(u.date && { date: u.date, slot: "" }), custom: "" };
    const picked = u.services.flatMap((n) => serviceNamed(c, n) ?? []);
    if (u.intent === "find") {
      const flow = u.groups.length === 1 && u.groups[0] !== "beauty" ? u.groups[0] : u.groups.length ? "complete" : null;
      return flow ? go("occasion", { ...patch, flow: flow as Data["flow"], finding: true }) : go("find", patch);
    }
    if (picked.length) {
      for (const s of picked) patch[s.group] = s.name;
      const next = tidy(latest.current.data, patch);
      patch.group = picked[0].group;
      if (picked[0].group === "beauty") return go(next.date ? "time" : "beauty_done", patch);
      patch.flow = next.makeup && next.hairstyle ? "complete" : picked[0].group;
      return go(next.makeup && next.hairstyle ? "both" : "offer", patch);
    }
    if (u.groups.length) {
      if (u.groups[0] === "beauty") return go("beauty", { ...patch, group: "beauty" });
      const flow = u.groups.includes("makeup") && u.groups.includes("hairstyle") ? "complete" : u.groups[0];
      return go("occasion", { ...patch, flow: flow as Data["flow"], group: u.groups.includes("makeup") ? "makeup" : "hairstyle", finding: false });
    }
    if (u.occasion) return go("occasion", patch);
    if (u.intent === "services") return go("explore", patch);
    if (u.intent === "gallery") return go("gallery");
    // Nothing on the list matches: offer to pass it on, never promise it.
    if (u.intent === "book" || context === "type") return go("unlisted", { custom: message.slice(0, 300) });
    say("Sorry, I didn't quite catch that. You can pick an option below, or tell me in another way.");
  };

  const submitBooking = async (phone: string) => {
    const d = latest.current.data;
    if (preview) return say("Preview only: nothing is booked or emailed.");
    setBusy(true);
    try {
      const done = await get<Receipt>("/api/assistant/book", {
        requestId: d.requestId, name: d.name, phone, date: d.date, slot: d.slot, services: chosen(d), custom: d.custom,
        occasion: d.occasion, role: d.role, preference: [d.preference, d.hairLength && `Hair: ${d.hairLength}`].filter(Boolean).join(", "),
      });
      setState((s) => ({
        ...s, step: "done", history: [], receipt: done, data: EMPTY,
        log: [...s.log, { role: "assistant", private: true, text: done.confirmed
          ? `Thank you, ${done.name}! 💜 Your appointment has been booked successfully. We look forward to seeing you!`
          : `Thank you, ${done.name}! 💜 Your request has been submitted. Our team will confirm it with you shortly.` }],
      }));
    } catch (error) {
      const conflict = (error as { status?: number }).status === 409;
      if (conflict) {
        setTimes(null);
        go("date", { slot: "" }, (error as Error).message);
      } else say((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const send = async (event: FormEvent) => {
    event.preventDefault();
    const message = text.trim();
    if (!message || running.current || busy || !catalogue) return;
    const private_ = step === "name" || (step === "phone" && message.replace(/\D/g, "").length >= 8);
    setText("");
    setChoices(null);
    say(message, "user", private_);
    running.current = true;
    try {
      if (step === "name" && /^[\p{L}][\p{L}\p{M} .'-]{1,59}$/u.test(message) && message.split(/\s+/).length <= 5) return go("phone", { name: message });
      if (step === "name") {
        if (message.split(/\s+/).length <= 2) return say("Please enter your name using letters only.");
      }
      if (step === "phone" && message.replace(/\D/g, "").length >= 8) {
        const digits = message.replace(/[\s-]/g, "").replace(/^\+?91(?=\d{10}$)/, "");
        if (!/^[6-9]\d{9}$/.test(digits)) return say("That doesn't look like a 10-digit mobile number. Please check it.");
        return await submitBooking(digits);
      }
      if (step === "type") {
        // The typed answer belongs to the question that offered "Other".
        const from = history[history.length - 1];
        if (from === "occasion") return go(data.finding ? "preference" : "pick", { occasion: message.slice(0, 40) });
        if (from === "role") return go(data.finding ? "preference" : "pick", { role: message.slice(0, 40) });
        if (from === "preference") return go(data.flow === "complete" ? "hair_length" : "recommend", { preference: message.slice(0, 80) });
      }
      setBusy(true);
      await interpret(message, step === "type" ? history[history.length - 1] === "looks" || history[history.length - 1] === "gallery" ? "looks" : "type" : step);
    } catch (error) {
      say(`${(error as Error).message}. Please choose an option below.`);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const restartClose = () => {
    try {
      if (!preview) sessionStorage.removeItem(STORE);
    } catch {}
    setState(START);
    setChoices(null);
    onClose();
  };
  const calendarDisabled = useCallback(() => setCalendarOff(true), []);
  const chooseDate = (date: string) => {
    if (!date || date < businessToday()) return;
    say(niceDate(date), "user");
    setTimes(null);
    go("time", { date, slot: "" });
  };
  const chooseTime = (slot: string) => {
    say(slot || "Any time", "user");
    go(data.name ? "phone" : "name", { slot });
  };

  const list = choices ?? (catalogue ? options(step, data, catalogue) : []);
  const selected = [...chosen(data), data.custom && "Custom request"].filter(Boolean) as string[];
  // Phones show only the current step: what was said since the customer's last turn.
  const lastUser = log.map((m) => m.role).lastIndexOf("user");
  const current = log.slice(lastUser + 1);
  const shown = desktop ? log : current.length ? current : log.slice(-1);

  const summary = (rows: [string, string][]) => (
    <dl className="divide-y divide-[#f3e6f7] rounded-2xl border border-[#ead3f1] bg-white px-3.5 text-[13px] shadow-sm">
      {rows.filter(([, v]) => v).map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3 py-2">
          <dt className="shrink-0 text-[#7a7280]">{k}</dt>
          <dd className="min-w-0 break-words text-right font-semibold text-[#2b0a3d]">{v}</dd>
        </div>
      ))}
    </dl>
  );

  const widget = () => {
    if (!catalogue) return null;
    if (step === "date") {
      return (
        <div className="rounded-2xl border border-[#ead3f1] bg-white p-3 shadow-sm">
          {calendarOff ? (
            <label className="block text-sm font-semibold text-[#3d1a47]">
              Preferred date
              <DateInput  min={businessToday()} defaultValue={data.date} onChange={(e) => chooseDate(e.target.value)} className={`mt-1.5 min-h-12 w-full rounded-xl border border-[#e9d5f1] px-3 text-base text-black ${focus}`} />
            </label>
          ) : (
            <Calendar value={data.date} hideSlots onSelect={chooseDate} onDisabled={calendarDisabled} />
          )}
        </div>
      );
    }
    if (step === "time") {
      if (times?.date !== data.date) return <p role="status" className="text-xs text-[#7a7280]">Checking times…</p>;
      return (
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Time slots">
          {times.slots.map((slot) => (
            <button key={slot} type="button" onClick={() => chooseTime(slot)} className={`${pill} !min-h-11 justify-center !rounded-xl !px-2`}>
              <Clock size={13} aria-hidden="true" /> {slot}
            </button>
          ))}
          {!times.slots.length && ["Morning", "Afternoon", "Evening"].map((slot) => (
            <button key={slot} type="button" onClick={() => chooseTime(slot)} className={`${pill} !min-h-11 justify-center !rounded-xl`}>{slot}</button>
          ))}
        </div>
      );
    }
    if (step === "phone") {
      return (
        <div className="space-y-2">
          {summary([["Services", selected.join(" + ")], ["Date", niceDate(data.date)], ["Time", data.slot || "Any time"]])}
          <p className="rounded-xl bg-[#fdf3fb] px-3 py-2 text-xs leading-5 text-[#8a1f5c]">
            Sending your mobile number {data.custom ? "submits your request" : "books this appointment"}.
          </p>
        </div>
      );
    }
    if (step === "done" && receipt) {
      return (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#1d6b3a]">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#e3f6ea]"><Check size={16} aria-hidden="true" /></span>
            {receipt.confirmed ? "Appointment confirmed" : "Request submitted"}
          </div>
          {summary([
            ["Reference", receipt.reference], ["Services", receipt.services], ["Name", receipt.name], ["Mobile", receipt.phone],
            ["Date", niceDate(receipt.date)], ["Time", receipt.slot || "Any time"], ["Status", receipt.confirmed ? "Confirmed" : "Pending review"],
          ])}
        </div>
      );
    }
    return null;
  };

  const placeholder = step === "name" ? "Your name" : step === "phone" ? "10-digit mobile number" : step === "type" ? "Type what you have in mind" : "Type a message…";

  return (
    <div className={open ? "" : "hidden"}>
      {!desktop && <button type="button" aria-label="Minimise assistant" tabIndex={-1} onClick={onMinimise} className="fixed inset-0 z-[10000] bg-[#1a0b24]/35 backdrop-blur-[2px]" />}
      <div
        role="dialog"
        aria-label="Beauty assistant"
        hidden={!open}
        onKeyDown={(e) => e.key === "Escape" && !preview && onMinimise()}
        style={desktop ? undefined : { maxHeight: visible ? Math.min(Math.round(visible * 0.86), visible - 12) : "82dvh" }}
        className={`${preview ? "relative" : "fixed z-[10001]"} flex flex-col overflow-hidden bg-[#fdf9fd] shadow-[0_24px_70px_rgba(60,10,80,0.28)] motion-safe:animate-[fadeUp_.22s_ease-out] ${
          preview ? "h-[min(640px,80dvh)] w-full rounded-[28px] border border-[#ead3f1] !shadow-none" : desktop ? "bottom-5 right-4 h-[min(680px,82dvh)] w-[min(432px,calc(100vw-2rem))] rounded-[28px] border border-[#ead3f1]" : "inset-x-0 bottom-0 min-h-[46dvh] rounded-t-[28px]"
        }`}
      >
        <header className="flex items-center gap-3 bg-[linear-gradient(115deg,#5b1280,#8e1f9e_55%,#d81b60)] px-4 py-3.5 text-white">
          <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-[#f6dc9b]/60">
            <Sparkles size={19} className="text-[#f6dc9b]" />
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-[15px] font-bold">Beauty Assistant</span>
            <span className="flex items-center gap-1.5 text-xs text-white/80"><i className="h-1.5 w-1.5 rounded-full bg-[#5ee08a]" />{info.subtitle || "Your personal beauty consultant"}</span>
          </span>
          {!preview && <button type="button" onClick={onMinimise} aria-label="Minimise assistant" className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/15"><Minus size={19} /></button>}
          <button type="button" onClick={restartClose} aria-label={preview ? "Restart preview" : "Close assistant"} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/15"><X size={19} /></button>
        </header>

        <div ref={scroller} className="flex min-h-0 flex-1 flex-col gap-2.5 [&>*]:shrink-0 overflow-y-auto overflow-x-hidden overscroll-contain px-4 py-4" aria-live="polite">
          {shown.map((m, i) =>
            m.role === "user" ? (
              <p key={i} className="w-fit max-w-[82%] self-end break-words rounded-2xl rounded-br-md bg-[linear-gradient(115deg,#7b1fa2,#a11f8c)] px-3.5 py-2 text-sm text-white shadow-sm">{m.text}</p>
            ) : (
              <p key={i} className={`w-fit max-w-[90%] self-start rounded-2xl rounded-bl-md border border-[#f1e2f6] bg-white px-3.5 py-2.5 leading-6 text-[#2b0a3d] shadow-sm ${!desktop && i === shown.length - 1 ? "text-base font-semibold" : "text-sm"}`}>{m.text === MENU_GREETING && catalogue?.greeting ? catalogue.greeting : m.text}</p>
            ),
          )}

          {catalogue && !busy && (
            <div className="space-y-2.5 motion-safe:animate-[fadeUp_.2s_ease-out]">
              {widget()}
              {list.length > 0 && (
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Choices">
                  {list.map((o, i) => {
                    const Icon = iconFor(o.label);
                    return (
                      <button
                        key={`${o.label}-${i}`}
                        type="button"
                        onClick={() => pick(o)}
                        className={`group flex min-h-[52px] items-center gap-2.5 rounded-2xl border-2 border-dotted px-3 py-2 text-left text-[13px] font-semibold leading-snug shadow-sm transition motion-safe:active:scale-[0.97] ${focus} ${
                          o.primary ? "border-white/80 bg-[linear-gradient(115deg,#7b1fa2,#d81b60)] text-white" : "border-[#b77bcb] bg-white text-[#3d1a47] hover:border-[#7b1fa2] hover:bg-[#fcf5fe]"
                        }`}
                      >
                        <span aria-hidden="true" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${o.primary ? "bg-white/20" : "bg-[#f5e8fa] text-[#7b1fa2]"}`}><Icon size={15} /></span>
                        <span className="min-w-0 flex-1 break-words">{o.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          {(busy || (!catalogue && !failed)) && (
            <p role="status" aria-label="Please wait" className="flex w-fit gap-1.5 self-start rounded-2xl rounded-bl-md border border-[#f1e2f6] bg-white px-4 py-3.5 shadow-sm">
              {[0, 150, 300].map((delay) => <i key={delay} className="h-1.5 w-1.5 rounded-full bg-[#8e1f9e] motion-safe:animate-bounce" style={{ animationDelay: `${delay}ms` }} />)}
            </p>
          )}
          {failed && (
            <p role="alert" className="rounded-2xl bg-red-50 p-3 text-sm text-red-800">
              {failed}. <button type="button" className="font-semibold underline" onClick={load}>Try again</button>
            </p>
          )}
        </div>

        <div className="border-t border-[#f1e2f6] bg-white px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5">
          {step !== "menu" && step !== "done" && (
            <div className="mb-2 flex gap-2">
              <button type="button" className={pill} disabled={busy} onClick={back}><ArrowLeft size={14} aria-hidden="true" /> Back</button>
              <button type="button" className={pill} disabled={busy} onClick={menu}><Home size={14} aria-hidden="true" /> Main Menu</button>
            </div>
          )}
          <form onSubmit={send} className="flex items-center gap-2">
            <input
              ref={input}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={300}
              placeholder={placeholder}
              aria-label={step === "name" || step === "phone" ? placeholder : "Message"}
              type={step === "phone" ? "tel" : "text"}
              inputMode={step === "phone" ? "tel" : "text"}
              autoComplete={step === "phone" ? "tel-national" : step === "name" ? "given-name" : "off"}
              enterKeyHint="send"
              className="min-h-11 min-w-0 flex-1 rounded-full border border-[#e9d5f1] bg-[#fdf9fd] px-4 text-base text-black outline-none focus:border-[#8e1f9e] focus:ring-4 focus:ring-[#f1e2f6] sm:text-sm"
            />
            <button type="submit" disabled={busy || !catalogue || !text.trim()} aria-label="Send" className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(115deg,#7b1fa2,#d81b60)] text-white shadow-md disabled:opacity-40 ${focus}`}>
              <Send size={17} aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
