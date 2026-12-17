"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { toast } from "react-toastify";
import { createRoot, type Root } from "react-dom/client";
import { AlertTriangle, HelpCircle, SlidersHorizontal, Trash2 } from "lucide-react";

/** Filter icon button that shows/hides a filter panel on mobile; the badge counts active filters. */
export function FilterToggle({ open, onClick, active, controls }: { open: boolean; onClick: () => void; active: number; controls: string }) {
  return (
    <button type="button" aria-expanded={open} aria-controls={controls} aria-label="Toggle filters" onClick={onClick} className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition ${open ? "border-transparent bg-gradient-to-br from-[#7b1fa2] to-[#d81b60] text-white shadow" : "border-[#e4dcea] bg-white text-[#6a1b9a]"}`}>
      <SlidersHorizontal size={18} aria-hidden="true" />
      {active > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#d81b60] px-1 text-[11px] font-bold text-white ring-2 ring-white">{active}</span>}
    </button>
  );
}

/** Calls an admin API; throws the server's message on failure. */
export async function api<T = unknown>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(`/api/admin/${path}`, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) {
    window.location.href = "/admin/login";
  }
  const result = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(result.error || `Request failed (${res.status})`);
  // Lets the Undo and Redo buttons update at once after a category or tag is changed.
  if (method !== "GET" && /^(categories|tags)\//.test(path)) window.dispatchEvent(new Event("ll:catalog-changed"));
  return result.data as T;
}

/** Runs an action and reports the outcome. Resolves true on success. */
export async function attempt(action: () => Promise<unknown>, success?: string) {
  try {
    await action();
    if (success) toast.success(success);
    return true;
  } catch (error) {
    toast.error((error as Error).message);
    return false;
  }
}

/** Where dialogs mount: inside .admin, so they get the admin fonts and colours. */
export const portalRoot = () => (document.querySelector(".admin") as HTMLElement | null) ?? document.body;

let closeAsking: (() => void) | undefined;

function Confirm({ message, action, onAnswer }: { message: string; action: string; onAnswer: (yes: boolean) => void }) {
  const destructive = /delete|remove|leave|discard|switch off/i.test(action);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onAnswer(false);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onAnswer]);
  const Icon = /delete|remove/i.test(action) ? Trash2 : destructive ? AlertTriangle : HelpCircle;
  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-[#1a0b24]/60 p-4 backdrop-blur-sm" onClick={() => onAnswer(false)}>
      <div role="alertdialog" aria-modal="true" aria-label={message} onClick={(e) => e.stopPropagation()} className="w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-black/5">
        <div className="flex flex-col items-center px-6 pb-2 pt-7 text-center">
          <span className={`mb-4 flex h-14 w-14 items-center justify-center rounded-full ${destructive ? "bg-rose-50 text-rose-600 ring-8 ring-rose-50/60" : "bg-[#f3e8fb] text-[#6a1b9a] ring-8 ring-[#f3e8fb]/60"}`}>
            <Icon size={26} aria-hidden="true" />
          </span>
          <h2 className="text-lg font-extrabold text-[#2b0a3d]">{destructive ? "Are you sure?" : "Please confirm"}</h2>
          <p className="mt-2 text-sm leading-relaxed text-gray-600">{message}</p>
        </div>
        <div className="grid grid-cols-2 gap-3 px-6 pb-6 pt-5">
          <button type="button" autoFocus className="h-11 rounded-xl border border-[#e4dcea] bg-white text-sm font-semibold text-gray-700 transition hover:bg-gray-50 active:scale-[0.98]" onClick={() => onAnswer(false)}>Cancel</button>
          <button type="button" className={`h-11 rounded-xl text-sm font-bold text-white shadow-md transition hover:brightness-110 active:scale-[0.98] ${destructive ? "bg-gradient-to-r from-rose-600 to-red-600 shadow-rose-900/25" : "bg-[linear-gradient(95deg,#7b1fa2,#d81b60)] shadow-purple-900/20"}`} onClick={() => onAnswer(true)}>{action}</button>
        </div>
      </div>
    </div>
  );
}

/** A centred confirmation dialog, used in place of the browser confirm box. Resolves true only if confirmed. */
export function ask(message: string, action = "Confirm") {
  closeAsking?.();
  return new Promise<boolean>((resolve) => {
    const host = document.createElement("div");
    // Inside .admin so it uses the admin fonts.
    (document.querySelector(".admin") ?? document.body).appendChild(host);
    const root: Root = createRoot(host);
    let done = false;
    const finish = (yes: boolean) => {
      if (done) return;
      done = true;
      closeAsking = undefined;
      resolve(yes);
      setTimeout(() => { root.unmount(); host.remove(); });
    };
    closeAsking = () => finish(false);
    root.render(<Confirm message={message} action={action} onAnswer={finish} />);
  });
}

export function useApi<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let current = true;
    setLoading(true);
    api<T>(path)
      .then((value) => current && (setData(value), setError("")))
      .catch((e: Error) => current && setError(e.message))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [path, version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data, error, loading, reload, setData };
}

// Phones get 44px touch targets and 16px text (smaller text makes iOS zoom on focus).
export const input =
  "w-full min-h-11 rounded-xl border border-[#e4dcea] bg-white px-3.5 py-2 text-base text-gray-900 shadow-sm outline-none transition focus:border-purple-500 focus:ring-4 focus:ring-purple-100 sm:min-h-10 sm:text-sm";
export const button =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#e4dcea] bg-white px-3.5 py-2 text-sm font-semibold text-gray-700 shadow-sm transition hover:border-purple-300 hover:bg-purple-50 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 sm:min-h-10";
export const primary =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[linear-gradient(95deg,#7b1fa2,#d81b60)] px-5 py-2 text-sm font-semibold text-white shadow-md shadow-purple-900/20 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50 sm:min-h-10";
export const danger = `${button} !border-red-200 !text-red-600 hover:!bg-red-50`;
export const card = "rounded-2xl border border-[#ece6f1] bg-white p-4 shadow-[0_2px_12px_rgba(60,20,80,0.05)] sm:p-5";

/** The red star that marks a field you must fill in. */
export function Required() {
  return <span aria-hidden="true" className="ml-0.5 font-bold text-red-600">*</span>;
}

export function Field({ label, children, hint, required }: { label: string; children: ReactNode; hint?: string; required?: boolean }) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-semibold text-gray-700">{label}{required && <Required />}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-gray-500">{hint}</span>}
    </label>
  );
}

/** Every on/off choice is a switch. */
export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium text-gray-800">
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden="true" className="relative h-7 w-12 shrink-0 rounded-full bg-gray-300 transition after:absolute after:left-0.5 after:top-0.5 after:h-6 after:w-6 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-purple-700 peer-checked:after:translate-x-5 peer-focus-visible:ring-4 peer-focus-visible:ring-purple-200" />
      <span className="min-w-0">{label}</span>
    </label>
  );
}

export function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <h1 className="text-2xl font-extrabold tracking-tight text-gray-900">{title}</h1>
      {children && <div className="grid grid-cols-2 gap-2 empty:hidden sm:flex sm:flex-wrap [&>:only-child]:col-span-2">{children}</div>}
    </div>
  );
}

export function Tabs({ tabs, active, onChange }: { tabs: string[]; active: string; onChange: (tab: string) => void }) {
  return (
    <div role="tablist" className="mb-4 flex gap-2 overflow-x-auto rounded-2xl border border-[#ddcdea] bg-[#eadcf5] p-2 [scrollbar-width:none] sm:flex-wrap [&::-webkit-scrollbar]:hidden">
      {tabs.map((tab) => (
        <button
          key={tab}
          role="tab"
          type="button"
          aria-selected={tab === active}
          onClick={() => onChange(tab)}
          className={`min-h-11 flex-1 shrink-0 whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition ${tab === active ? "bg-[linear-gradient(135deg,#6a1b9a,#8e24aa_60%,#ad1457)] text-white shadow-md shadow-purple-900/25" : "bg-white/70 text-[#4a1063] hover:bg-white"}`}
        >
          {tab}
        </button>
      ))}
    </div>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#1a0b24]/60 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl bg-white px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-2xl sm:rounded-3xl sm:px-6"
      >
        <div className="sticky top-0 z-20 -mx-4 mb-4 flex items-center justify-between gap-3 border-b border-[#ece6f1] bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
          <h2 className="text-lg font-bold text-gray-900">{title}</h2>
          <button type="button" className={button} onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function State({ loading, error, empty }: { loading?: boolean; error?: string; empty?: string | false | null }) {
  if (error) return <p role="alert" className="my-3 rounded-2xl bg-red-50 px-4 py-6 text-center text-sm text-red-700">{error}</p>;
  if (loading) {
    return (
      <p role="status" className="flex items-center justify-center gap-2 py-8 text-sm text-gray-500">
        <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-purple-200 border-t-purple-700" />
        Loading…
      </p>
    );
  }
  return empty ? <p className="my-3 rounded-2xl border border-dashed border-[#ddd2e6] px-4 py-8 text-center text-sm text-gray-500">{empty}</p> : null;
}
