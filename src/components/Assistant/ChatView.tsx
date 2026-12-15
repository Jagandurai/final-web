"use client";

import Link from "next/link";
import {
  BookImage, BookPlus, CalendarDays, Check, Compass, Heart, Phone, Share2, SlidersHorizontal, Sparkles, X,
} from "lucide-react";
import ShareActions from "@/src/components/Share/ShareActions";
import { createShareLink } from "@/src/components/Enquiry/share";
import { useFavorites } from "@/src/context/FavoritesContext";
import { useLookbook } from "@/src/context/LookbookContext";
import { useSettings } from "@/src/context/SettingsContext";
import { track } from "@/src/lib/shared";
import type { ShareTarget } from "@/src/lib/sharing";
import type { Card, Chip, Msg } from "./useChat";

/** Reusable conversation pieces. Desktop and mobile draw the same ones. */

export const ghost = "inline-flex items-center gap-1.5 rounded-full border border-[#e3c6ec] bg-white px-3.5 py-2 text-sm font-semibold text-[#6d227f] transition hover:bg-[#f8eefb] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7b1fa2] active:scale-[0.98] disabled:opacity-40";
export const solid = "inline-flex items-center justify-center gap-1.5 rounded-full bg-[#7b1fa2] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#6a1b8a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7b1fa2] disabled:opacity-40";

export function Bubble({ role, children }: { role: "user" | "assistant"; children: React.ReactNode }) {
  return (
    <p className={`w-fit max-w-[88%] whitespace-pre-line rounded-2xl px-3 py-2 text-sm shadow-sm ${role === "user" ? "ml-auto bg-[#7b1fa2] text-white" : "bg-white text-[#333]"}`}>
      {children}
    </p>
  );
}

/** Single-selection cards: each carries a validated plan or a local action, never a link. */
export function ChoiceCards({ cards, disabled, onPick }: { cards: Card[]; disabled: boolean; onPick: (card: Card) => void }) {
  return (
    <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2" role="group">
      {cards.map((card, i) => (
        <button
          key={`${card.label}-${i}`}
          type="button"
          disabled={disabled}
          onClick={() => onPick(card)}
          className="group flex min-h-[52px] items-center gap-3 rounded-2xl border border-[#ead3f1] bg-white p-3 text-left transition hover:border-[#c9a0d6] hover:bg-[#fcf6fe] motion-safe:active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7b1fa2] disabled:opacity-50"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f4e6f9] text-[#7b1fa2]">
            {card.local?.type === "open_lookbook" ? <BookImage size={17} aria-hidden="true" /> : card.local?.type === "confirm_delete" ? <X size={17} aria-hidden="true" /> : card.local?.type === "keep" ? <Check size={17} aria-hidden="true" /> : <Sparkles size={17} aria-hidden="true" />}
          </span>
          <span className="min-w-0 flex-1 break-words text-sm font-semibold text-[#3d1a47]">{card.label}</span>
          {typeof card.count === "number" && <span className="shrink-0 rounded-full bg-[#f4e6f9] px-2 py-0.5 text-xs font-semibold text-[#6d227f]">{card.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Active filters. Removing one removes only that filter. */
export function FilterChips({ chips, disabled, onRemove }: { chips: Chip[]; disabled: boolean; onRemove: (chip: Chip) => void }) {
  if (!chips.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Active filters">
      {chips.map((chip) => (
        <li key={`${chip.dimension}:${chip.value}`}>
          <button type="button" disabled={disabled} onClick={() => onRemove(chip)} aria-label={`Remove ${chip.label}`} className="flex items-center gap-1 rounded-full bg-[#f1e2f6] px-2.5 py-1 text-xs font-medium text-[#5b2168] hover:bg-[#e8d0f0] disabled:opacity-50">
            {chip.label} <X size={11} aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export type QuickAction = { key: string; label: string; icon: React.ReactNode; run: () => void };

export function QuickActions({ actions, disabled }: { actions: QuickAction[]; disabled: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {actions.map((a) => (
        <button key={a.key} type="button" disabled={disabled} onClick={a.run} className="flex min-h-[48px] items-center gap-2 rounded-2xl border border-[#ead3f1] bg-white px-3 py-2 text-left text-sm font-semibold text-[#3d1a47] transition hover:border-[#c9a0d6] hover:bg-[#fcf6fe] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7b1fa2] disabled:opacity-50">
          <span className="text-[#7b1fa2]" aria-hidden="true">{a.icon}</span>
          <span className="min-w-0 break-words">{a.label}</span>
        </button>
      ))}
    </div>
  );
}

export const icons = { Compass, Heart, BookImage, BookPlus, CalendarDays, Phone, Share2, SlidersHorizontal, Sparkles };

/** Share, Copy Link and WhatsApp for what the assistant is talking about. Nothing is sent until a button is pressed. */
export function ShareBubble({ share }: { share: NonNullable<Msg["share"]> }) {
  const favourites = useFavorites();
  const lookbook = useLookbook();
  let target: ShareTarget;
  if (share.scope === "favourites") {
    const ids = favourites.ids ?? [];
    target = { kind: "collection", title: "My Favourites", count: ids.length, resolveUrl: () => createShareLink(ids) };
  } else if (share.scope === "lookbook" && share.id) {
    const book = lookbook.get(share.id);
    target = { kind: "lookbook", title: book?.name ?? share.label, name: book?.name ?? share.label, count: book?.imageIds.length, resolveUrl: () => lookbook.link(share.id!) };
  } else {
    target = {
      kind: "recommendation",
      title: "Looks picked for you",
      resolveUrl: async () => {
        const res = await fetch(`/api/gallery?${share.query}${share.query ? "&" : ""}idsOnly=1`);
        const body = await res.json().catch(() => ({}));
        if (!res.ok || !Array.isArray(body.data) || !body.data.length) throw new Error("Nothing to share");
        return createShareLink(body.data);
      },
    };
  }
  return <ShareActions variant="light" target={target} onAction={() => track("assistant_share")} />;
}

export function ContactBubble({ onEnquire }: { onEnquire: () => void }) {
  const { business } = useSettings();
  return (
    <div className="flex flex-wrap gap-2">
      {business.phone && <a href={`tel:${business.phone.replace(/[^\d+]/g, "")}`} className={ghost}><Phone size={14} aria-hidden="true" /> Call us</a>}
      <button type="button" className={`${ghost} !border-[#25D366] !bg-[#25D366] !text-white`} onClick={onEnquire}>Enquire with Lovely Looks</button>
      <Link href="/contact" className={ghost}>Contact page</Link>
    </div>
  );
}
