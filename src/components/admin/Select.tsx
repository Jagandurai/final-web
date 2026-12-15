"use client";

import { Children, Fragment, isValidElement, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, X } from "lucide-react";

type Option = { value: string; label: string; disabled?: boolean };

/** Plain text of an <option>'s children (they can be strings, numbers or arrays of both). */
const text = (node: ReactNode): string =>
  Children.toArray(node)
    .map((c) => (typeof c === "string" || typeof c === "number" ? String(c) : isValidElement(c) ? text((c.props as { children?: ReactNode }).children) : ""))
    .join("");

/** Reads <option> elements, including those inside fragments and mapped arrays. */
function readOptions(children: ReactNode): Option[] {
  const out: Option[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    const el = child as ReactElement<{ value?: string | number; children?: ReactNode; disabled?: boolean }>;
    if (el.type === Fragment) out.push(...readOptions(el.props.children));
    else if (el.type === "option") out.push({ value: String(el.props.value ?? text(el.props.children)), label: text(el.props.children), disabled: el.props.disabled });
  });
  return out;
}

type Props = {
  value?: string | number;
  onChange?: (event: { target: { value: string } }) => void;
  className?: string;
  children?: ReactNode;
  disabled?: boolean;
  "aria-label"?: string;
};

/**
 * A designed dropdown that replaces the browser's <select>. Same props, so it drops in anywhere:
 * `onChange` receives `{ target: { value } }`. On phones the list opens as a bottom sheet.
 */
export default function Select({ value, onChange, className = "", children, disabled, "aria-label": ariaLabel }: Props) {
  const options = useMemo(() => readOptions(children), [children]);
  const current = String(value ?? "");
  const selected = options.find((o) => o.value === current);
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const [box, setBox] = useState<{ left: number; top: number; width: number; up: boolean; max: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const searchable = options.length > 8;
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);

  const place = useCallback(() => {
    const r = trigger.current?.getBoundingClientRect();
    if (!r) return;
    const width = Math.min(Math.max(r.width, 200), window.innerWidth - 16);
    const left = Math.min(Math.max(8, r.left), window.innerWidth - width - 8);
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const up = below < 220 && above > below;
    setBox({ left, top: up ? r.top - 6 : r.bottom + 6, width, up, max: Math.max(160, Math.min(320, up ? above : below)) });
  }, []);

  const show = () => {
    if (disabled) return;
    setSheet(window.matchMedia("(max-width: 639px)").matches);
    setQuery("");
    setCursor(Math.max(0, options.findIndex((o) => o.value === current)));
    place();
    setOpen(true);
  };
  const close = useCallback(() => {
    setOpen(false);
    trigger.current?.focus();
  }, []);
  const pick = (o: Option) => {
    if (o.disabled) return;
    onChange?.({ target: { value: o.value } });
    close();
  };

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!trigger.current?.contains(t) && !list.current?.closest("[data-select-panel]")?.contains(t)) setOpen(false);
    };
    const move = () => (sheet ? undefined : place());
    document.addEventListener("mousedown", away);
    window.addEventListener("resize", move);
    window.addEventListener("scroll", move, true);
    return () => {
      document.removeEventListener("mousedown", away);
      window.removeEventListener("resize", move);
      window.removeEventListener("scroll", move, true);
    };
  }, [open, sheet, place]);

  useLayoutEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-i="${cursor}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, cursor, shown]);

  const key = (e: React.KeyboardEvent) => {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor((c) => Math.min(shown.length - 1, c + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => Math.max(0, c - 1));
    } else if (e.key === "Enter" && shown[cursor]) {
      e.preventDefault();
      pick(shown[cursor]);
    }
  };

  const items = (
    <ul ref={list} role="listbox" aria-label={ariaLabel} className="overflow-y-auto overscroll-contain py-1.5" style={{ maxHeight: sheet ? "52dvh" : box?.max }}>
      {shown.length === 0 && <li className="px-4 py-6 text-center text-sm text-gray-500">No matches</li>}
      {shown.map((o, i) => {
        const on = o.value === current;
        return (
          <li
            key={o.value + i}
            data-i={i}
            role="option"
            aria-selected={on}
            aria-disabled={o.disabled}
            onMouseEnter={() => setCursor(i)}
            onClick={() => pick(o)}
            className={`mx-1.5 flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-[15px] transition sm:min-h-10 sm:text-sm ${o.disabled ? "cursor-not-allowed opacity-40" : ""} ${on ? "bg-[#f3e8fb] font-semibold text-[#4a1063]" : i === cursor ? "bg-[#faf6fd] text-[#2b0a3d]" : o.value === "" ? "text-gray-500" : "text-[#2b0a3d]"}`}
          >
            <span className="min-w-0 flex-1 break-words">{o.label || "—"}</span>
            {on && <Check size={16} aria-hidden="true" className="shrink-0 text-[#6a1b9a]" />}
          </li>
        );
      })}
    </ul>
  );

  const search = searchable && (
    <div className="relative border-b border-[#f1e8f7] p-2">
      <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-[#8e44ad]" />
      <input
        autoFocus={!sheet}
        value={query}
        onChange={(e) => { setQuery(e.target.value); setCursor(0); }}
        onKeyDown={key}
        placeholder="Search…"
        aria-label="Search options"
        className="h-10 w-full rounded-lg border border-[#e4dcea] bg-[#faf6fd] pl-9 pr-3 text-base outline-none focus:border-purple-500 sm:text-sm"
      />
    </div>
  );

  const panel = !open ? null : sheet ? (
    <div className="fixed inset-0 z-[9999] flex items-end bg-[#1a0b24]/55 backdrop-blur-sm" onMouseDown={() => setOpen(false)}>
      <div data-select-panel onMouseDown={(e) => e.stopPropagation()} className="w-full overflow-hidden rounded-t-3xl bg-white pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#f1e8f7] px-4 py-3">
          <p className="text-base font-bold text-[#2b0a3d]">{ariaLabel || "Choose"}</p>
          <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-gray-600"><X size={16} aria-hidden="true" /></button>
        </div>
        {search}
        {items}
      </div>
    </div>
  ) : box ? (
    <div
      data-select-panel
      className="fixed z-[9999] overflow-hidden rounded-2xl border border-[#e4d3f0] bg-white shadow-2xl shadow-purple-900/20 ring-1 ring-black/5"
      style={{ left: box.left, width: box.width, ...(box.up ? { bottom: window.innerHeight - box.top } : { top: box.top }) }}
    >
      {search}
      {items}
    </div>
  ) : null;

  return (
    <>
      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? close() : show())}
        onKeyDown={key}
        className={`${className} flex items-center justify-between gap-2 text-left ${disabled ? "cursor-not-allowed opacity-55" : "cursor-pointer"}`}
      >
        <span className={`min-w-0 flex-1 truncate ${selected && selected.value !== "" ? "" : "text-gray-500"}`}>{selected?.label || options[0]?.label || "Select…"}</span>
        <ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-[#6a1b9a] transition ${open ? "rotate-180" : ""}`} />
      </button>
      {panel && createPortal(panel, (document.querySelector(".admin") as HTMLElement | null) ?? document.body)}
    </>
  );
}
