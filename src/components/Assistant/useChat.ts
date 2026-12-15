"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import { useBookingContext } from "@/src/components/Booking/BookingContext";
import { useFavorites } from "@/src/context/FavoritesContext";
import { useLookbook } from "@/src/context/LookbookContext";
import { GALLERY_APPLY, GALLERY_PENDING, OPEN_LIKED, whenGalleryLoaded } from "@/src/lib/galleryBridge";
import type { AssistantInfo } from "./AssistantLauncher";

/**
 * One conversation for desktop and mobile. This hook owns the messages, the filters the assistant has applied,
 * the calls to the server and the execution of what comes back. The two layouts only draw it.
 * Groq (server side) proposes; the server validates; this code performs the validated action and decides,
 * from what the page actually reports, whether the assistant may minimise.
 */

type Selection = Record<string, string[]>;
type Local =
  | { type: "open_lookbook"; id: string }
  | { type: "confirm_delete"; id: string }
  | { type: "keep" }
  | { type: "share"; scope: "results" | "favourites" | "lookbook"; id?: string }
  | { type: "add_favourites_to_lookbook" };
export type Card = { label: string; count?: number; plan?: unknown; local?: Local };
export type Choice = { title: string; multiple: boolean; cards: Card[] };
export type Chip = { dimension: string; value: string; label: string };
export type Msg = {
  id: string;
  role: "user" | "assistant";
  text: string;
  choice?: Choice | null;
  /** Share actions are drawn from this; the target is rebuilt on screen because it holds functions. */
  share?: { scope: "results" | "favourites" | "lookbook"; id?: string; query: string; label: string } | null;
  contact?: boolean;
  /** The customer has moved on from this question. */
  closed?: boolean;
};
type Reply = {
  action: string;
  text: string;
  ok: boolean;
  selection: Selection;
  chips: Chip[];
  count: number | null;
  liked: boolean;
  sort: string;
  nav: { path: string; query: string; open?: "booking" } | null;
  choice: { title: string; multiple: boolean; cards: { label: string; count?: number; plan: unknown }[] } | null;
  client: { type: string; name?: string; newName?: string; scope?: string } | null;
  pending: Selection | null;
};
export type ChatState = {
  messages: Msg[];
  pending: Selection | null;
  /** Filters the assistant applied, oldest first, so "go back" works. */
  trail: Selection[];
  awaitingName: boolean;
  /** The last gallery query the assistant applied, for sharing "these looks". */
  applied: { query: string; liked: boolean; sort: string } | null;
};
export const CHAT_STORE = "ll_assistant_chat";
export const EMPTY_CHAT: ChatState = { messages: [], pending: null, trail: [], awaitingName: false, applied: null };

const load = (): ChatState => {
  try {
    const value = JSON.parse(sessionStorage.getItem(CHAT_STORE) ?? "null");
    if (value && Array.isArray(value.messages)) return { ...EMPTY_CHAT, ...value };
  } catch {}
  return EMPTY_CHAT;
};

const uid = () => Math.random().toString(36).slice(2, 10);
const norm = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const waitForPath = (path: string, timeout = 6000) =>
  new Promise<boolean>((resolve) => {
    const start = Date.now();
    const tick = () => {
      if (window.location.pathname === path) return setTimeout(() => resolve(true), 150);
      if (Date.now() - start > timeout) return resolve(false);
      setTimeout(tick, 80);
    };
    tick();
  });

export function useChat({ info, open, minimise }: { info: AssistantInfo; open: boolean; minimise: () => void }) {
  const router = useRouter();
  const favourites = useFavorites();
  const lookbook = useLookbook();
  const { openForm } = useBookingContext() as unknown as { openForm: () => void };
  const [state, setState] = useState<ChatState>(load);
  const [busy, setBusy] = useState(false);
  const [chips, setChips] = useState<Chip[]>([]);
  const [quick, setQuick] = useState<Card[]>([]);
  const running = useRef(false);
  const abort = useRef<AbortController | null>(null);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    try {
      sessionStorage.setItem(CHAT_STORE, JSON.stringify(state));
    } catch {}
  }, [state]);

  const context = useCallback(
    () => ({
      path: window.location.pathname,
      query: window.location.search,
      liked: window.llGallery?.liked === true,
      pending: stateRef.current.pending ?? undefined,
    }),
    [],
  );

  const post = useCallback(async (body: Record<string, unknown>, signal?: AbortSignal): Promise<Reply> => {
    const res = await fetch("/api/assistant/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || "Something went wrong");
    return json.data;
  }, []);

  // On opening, and whenever the gallery changes, learn the real filters (names included) and the quick actions.
  const sync = useCallback(async () => {
    try {
      const reply = await post({ sync: true, context: context() });
      setChips(reply.chips);
      setQuick(reply.choice?.cards ?? []);
    } catch {}
  }, [post, context]);
  useEffect(() => {
    if (open) sync();
  }, [open, sync]);
  useEffect(() => {
    if (!open) return;
    let timer: ReturnType<typeof setTimeout>;
    const changed = () => {
      clearTimeout(timer);
      timer = setTimeout(sync, 400);
    };
    window.addEventListener("gallery:state", changed);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("gallery:state", changed);
    };
  }, [open, sync]);

  const add = useCallback((msg: Omit<Msg, "id">) => setState((s) => ({ ...s, messages: [...s.messages.slice(-40), { ...msg, id: uid() }] })), []);
  const edit = useCallback((patch: (m: Msg) => Msg) => setState((s) => ({ ...s, messages: s.messages.map((m, i) => (i === s.messages.length - 1 ? patch(m) : m)) })), []);
  const closeChoices = () => setState((s) => ({ ...s, messages: s.messages.map((m) => (m.choice ? { ...m, closed: true } : m)) }));

  /** Minimise only after the requested result is really on screen, and say what was found. */
  const finish = useCallback(
    (message: string) => {
      toast.success(message);
      if (info.autoMinimize !== false) minimise();
    },
    [info.autoMinimize, minimise],
  );

  const openGallery = async (r: Reply) => {
    const query = r.nav!.query;
    const url = `/gallery${query ? `?${query}` : ""}`;
    try {
      sessionStorage.setItem(GALLERY_PENDING, JSON.stringify({ sort: r.sort }));
      if (r.liked) sessionStorage.setItem(OPEN_LIKED, "1");
    } catch {}
    const waiting = whenGalleryLoaded(query, r.liked);
    if (window.location.pathname === "/gallery") {
      sessionStorage.removeItem(GALLERY_PENDING);
      sessionStorage.removeItem(OPEN_LIKED);
      window.history.replaceState(window.history.state, "", url);
      window.dispatchEvent(new CustomEvent(GALLERY_APPLY, { detail: { query, sort: r.sort, liked: r.liked } }));
    } else router.push(url);
    const loaded = await waiting;
    if (!loaded) {
      add({ role: "assistant", text: "The gallery is taking longer than expected. Please check the gallery, or try again." });
      return;
    }
    if (loaded.total === 0) {
      add({ role: "assistant", text: r.liked ? "None of your Favourites match these filters." : "No photographs match that." });
      return;
    }
    setState((s) => ({ ...s, applied: { query, liked: r.liked, sort: r.sort }, trail: [...s.trail.slice(-9), r.selection], pending: null }));
    setChips(r.chips);
    const noun = `${loaded.total} look${loaded.total === 1 ? "" : "s"}`;
    edit((m) => (m.role === "assistant" ? { ...m, text: `${r.text} ${noun} found.` } : m));
    finish(`${noun} found`);
  };

  /** Pages with no filters: minimise only once the page has opened. */
  const openPage = async (path: string, text: string) => {
    if (window.location.pathname !== path) router.push(path);
    if (await waitForPath(path)) finish(text);
    else add({ role: "assistant", text: "That page did not open. Please try again." });
  };

  const books = () => lookbook.books ?? [];
  const lookbookCards = (list = books()): Card[] => list.map((b) => ({ label: b.name, count: b.imageIds.length, local: { type: "open_lookbook", id: b.id } }));
  const matchBooks = (name: string) => {
    const wanted = norm(name);
    if (!wanted) return [];
    const exact = books().filter((b) => norm(b.name) === wanted);
    return exact.length ? exact : books().filter((b) => norm(b.name).includes(wanted) || wanted.includes(norm(b.name)));
  };
  const currentBookId = () => /^\/lookbook\/([^/]+)/.exec(window.location.pathname)?.[1];

  const handleClient = async (r: Reply) => {
    const c = r.client!;
    switch (c.type) {
      case "favourites": {
        const n = favourites.ids?.length;
        if (n === undefined) return add({ role: "assistant", text: "Your Favourites are still loading. Please try again in a moment." });
        if (!n) return add({ role: "assistant", text: "You have no Favourites yet. Tap the heart on a look to save it." });
        add({ role: "assistant", text: `You have ${n} Favourite${n === 1 ? "" : "s"}. Opening them now.` });
        return openPage("/favourites", `${n} Favourite${n === 1 ? "" : "s"}`);
      }
      case "lookbooks": {
        const list = books();
        if (!list.length) return add({ role: "assistant", text: "You do not have any Lookbooks yet. Would you like to create one? Tell me what to call it." });
        return add({ role: "assistant", text: `You have ${list.length} Lookbook${list.length === 1 ? "" : "s"}. Choose one to open.`, choice: { title: "Your Lookbooks", multiple: false, cards: lookbookCards() } });
      }
      case "open_lookbook": {
        const found = c.name ? matchBooks(c.name) : [];
        if (found.length === 1) {
          add({ role: "assistant", text: `Opening ${found[0].name}.` });
          return openPage(`/lookbook/${found[0].id}`, found[0].name);
        }
        const list = found.length ? found : books();
        if (!list.length) return add({ role: "assistant", text: "You do not have any Lookbooks yet." });
        return add({ role: "assistant", text: found.length ? "Which Lookbook did you mean?" : "I could not find that Lookbook. Here are yours.", choice: { title: "Your Lookbooks", multiple: false, cards: lookbookCards(list) } });
      }
      case "create_lookbook": {
        if (!c.name) {
          setState((s) => ({ ...s, awaitingName: true }));
          return add({ role: "assistant", text: "What would you like to call your new Lookbook?" });
        }
        return createBook(c.name);
      }
      case "rename_lookbook": {
        const found = matchBooks(c.name ?? "");
        if (!c.newName || found.length !== 1) return add({ role: "assistant", text: "Tell me which Lookbook, and the new name. For example: rename Bridal to Wedding Day.", choice: books().length ? { title: "Your Lookbooks", multiple: false, cards: lookbookCards() } : null });
        if (await lookbook.update(found[0].id, { name: c.newName })) add({ role: "assistant", text: `Renamed to ${c.newName}.` });
        return;
      }
      case "delete_lookbook": {
        const found = matchBooks(c.name ?? "");
        if (found.length !== 1) return add({ role: "assistant", text: found.length ? "Which Lookbook would you like to delete?" : "Tell me which Lookbook to delete.", choice: books().length ? { title: "Your Lookbooks", multiple: false, cards: books().map((b) => ({ label: b.name, count: b.imageIds.length, local: { type: "confirm_delete" as const, id: b.id } })) } : null });
        return confirmDelete(found[0].id);
      }
      case "share": {
        const scope = (c.scope as "results" | "favourites" | "lookbook") || "results";
        const id = currentBookId();
        if (scope === "favourites") {
          if (!favourites.ids?.length) return add({ role: "assistant", text: "You have no Favourites to share yet." });
          return add({ role: "assistant", text: "Choose how to share your Favourites.", share: { scope, query: "", label: "My Favourites" } });
        }
        if (scope === "lookbook") {
          const book = (id && lookbook.get(id)) || (books().length === 1 ? books()[0] : undefined);
          if (!book) return add({ role: "assistant", text: "Which Lookbook would you like to share?", choice: { title: "Your Lookbooks", multiple: false, cards: books().map((b) => ({ label: b.name, count: b.imageIds.length, local: { type: "share" as const, scope: "lookbook" as const, id: b.id } })) } });
          return add({ role: "assistant", text: `Choose how to share ${book.name}.`, share: { scope, id: book.id, query: "", label: book.name } });
        }
        const applied = stateRef.current.applied;
        const query = applied ? applied.query : window.location.search.replace(/^\?/, "");
        return add({ role: "assistant", text: "Choose how to share these looks.", share: { scope: "results", query, label: "Matching looks" } });
      }
      case "contact":
        return add({ role: "assistant", text: r.text, contact: true });
      case "calendar":
        return add({ role: "assistant", text: r.text });
      case "back": {
        const trail = stateRef.current.trail;
        const previous = trail[trail.length - 2];
        setState((s) => ({ ...s, trail: s.trail.slice(0, -2) }));
        return run({ plan: { intent: "filter", set: previous ?? {}, broad: false }, context: context() }, "Going back.");
      }
    }
  };

  const createBook = async (name: string) => {
    setState((s) => ({ ...s, awaitingName: false }));
    if (matchBooks(name).some((b) => norm(b.name) === norm(name))) return add({ role: "assistant", text: `You already have a Lookbook called ${name}.`, choice: { title: "Your Lookbooks", multiple: false, cards: lookbookCards(matchBooks(name)) } });
    const book = await lookbook.create({ name });
    if (!book) return add({ role: "assistant", text: "I could not create that Lookbook. Please try again." });
    add({ role: "assistant", text: `Created ${book.name}. Opening it now.` });
    return openPage(`/lookbook/${book.id}`, `${book.name} created`);
  };

  const confirmDelete = (id: string) => {
    const book = lookbook.get(id);
    if (!book) return;
    add({
      role: "assistant",
      text: `Delete ${book.name}? Its ${book.imageIds.length} photograph${book.imageIds.length === 1 ? "" : "s"} stay in the gallery and in your Favourites, but the Lookbook itself will be gone.`,
      choice: { title: "Confirm", multiple: false, cards: [{ label: "Yes, delete it", local: { type: "confirm_delete", id: `!${id}` } }, { label: "Keep it", local: { type: "keep" } }] },
    });
  };

  /** Sends one request and carries out the answer. Typed text may reach the AI; tapped cards never do. */
  const run = async (body: Record<string, unknown>, working?: string) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    abort.current?.abort();
    const controller = (abort.current = new AbortController());
    try {
      const reply = await post({ ...body, context: context() }, controller.signal);
      if (controller.signal.aborted) return;
      if (reply.client) await handleClient(reply);
      else {
        add({ role: "assistant", text: reply.text || working || "", choice: reply.choice?.cards.length ? { ...reply.choice, cards: reply.choice.cards } : null });
        setState((s) => ({ ...s, pending: reply.pending }));
        if (reply.ok && reply.nav) {
          if (reply.nav.open === "booking") {
            openForm();
            finish("Appointment form opened");
          } else if (reply.nav.path === "/gallery") await openGallery(reply);
          else await openPage(reply.nav.path, reply.text);
        } else if (!reply.pending) setChips(reply.chips);
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError") add({ role: "assistant", text: `${(error as Error).message || "Network problem"}. Please try again, or browse the gallery.` });
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const send = (text: string) => {
    const message = text.trim();
    if (!message || running.current) return;
    closeChoices();
    add({ role: "user", text: message });
    if (stateRef.current.awaitingName) {
      running.current = true;
      createBook(message.slice(0, 60)).finally(() => (running.current = false));
      return;
    }
    const recent = stateRef.current.messages.filter((m) => m.role === "user").slice(-3).map((m) => m.text);
    run({ message, recent });
  };

  const pick = (card: Card, label?: string) => {
    if (running.current) return;
    closeChoices();
    add({ role: "user", text: label ?? card.label });
    if (card.plan) return void run({ plan: card.plan });
    const local = card.local;
    if (!local) return;
    if (local.type === "open_lookbook") {
      const book = lookbook.get(local.id);
      add({ role: "assistant", text: `Opening ${book?.name ?? "your Lookbook"}.` });
      return void openPage(`/lookbook/${local.id}`, book?.name ?? "Lookbook");
    }
    if (local.type === "confirm_delete") {
      if (local.id.startsWith("!")) {
        const id = local.id.slice(1);
        const name = lookbook.get(id)?.name ?? "Lookbook";
        return void lookbook.remove(id).then((ok) => add({ role: "assistant", text: ok ? `${name} was deleted.` : "I could not delete it. Please try again." }));
      }
      return confirmDelete(local.id);
    }
    if (local.type === "keep") return add({ role: "assistant", text: "Okay, nothing was changed." });
    if (local.type === "share") {
      const book = local.id ? lookbook.get(local.id) : undefined;
      return add({ role: "assistant", text: "Choose how to share.", share: { scope: local.scope, id: local.id, query: "", label: book?.name ?? "" } });
    }
  };

  /** Removing one chip removes only that filter. */
  const removeChip = (chip: Chip) => {
    if (running.current) return;
    add({ role: "user", text: `Remove ${chip.label}` });
    run({ plan: { intent: "filter", remove: { [chip.dimension]: [chip.value] }, broad: false } });
  };

  const quickPlan = (plan: Record<string, unknown>, label: string) => pick({ label, plan });

  const restart = () => {
    abort.current?.abort();
    running.current = false;
    setBusy(false);
    setState(EMPTY_CHAT);
    try {
      sessionStorage.removeItem(CHAT_STORE);
    } catch {}
  };

  return { state, busy, chips, quick, send, pick, quickPlan, removeChip, restart, openPage, sync, lookbooks: books };
}
