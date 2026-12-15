"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Maximize2, X } from "lucide-react";
import ShareActions from "@/src/components/Share/ShareActions";
import { cld } from "@/src/lib/shared";
import { publicUrl } from "@/src/lib/sharing";

export type Comparison = { id: string; title: string; before: string; after: string };

// Both photographs get the same crop, so they line up.
const frame = (url: string) => cld(url, "c_fill,g_auto:faces,ar_4:5,w_900,q_auto,f_auto");
const label = "pointer-events-none absolute top-2 rounded-full bg-black/55 px-3 py-1 text-xs font-semibold text-white";

/** A range input gives mouse, touch and keyboard control without extra libraries. */
function Slider({ item }: { item: Comparison }) {
  const [position, setPosition] = useState(50);
  const name = item.title || "Transformation";
  return (
    <div className="relative aspect-[4/5] w-full select-none overflow-hidden rounded-2xl bg-[#f4eaf7]">
      <img src={frame(item.after)} alt={`${name}: after`} loading="lazy" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
      <img src={frame(item.before)} alt={`${name}: before`} loading="lazy" draggable={false} className="absolute inset-0 h-full w-full object-cover" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }} />
      <span className={`${label} left-2`}>Before</span>
      <span className={`${label} right-2`}>After</span>
      <div className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white" style={{ left: `${position}%` }}>
        <span className="absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-sm font-bold text-[#6d227f] shadow">⇆</span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={position}
        onChange={(e) => setPosition(Number(e.target.value))}
        aria-label={`Compare before and after: ${name}`}
        aria-valuetext={`${position}% before`}
        className="absolute inset-0 m-0 h-full w-full cursor-ew-resize opacity-0"
        style={{ touchAction: "pan-y" }}
      />
    </div>
  );
}

export default function BeforeAfter({ item, onEnquire }: { item: Comparison; onEnquire?: () => void }) {
  const [full, setFull] = useState(false);
  return (
    <figure className="w-full">
      <Slider item={item} />
      <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-[#4f235d]">
        <span className="font-semibold">{item.title}</span>
        <span className="flex items-center gap-3">
          <ShareActions variant="round" labels={false} target={{ kind: "photo", title: item.title || "Before & After", url: publicUrl(`/gallery/transformation/${item.id}`), images: [item.after], ref: item.id }} />
          {onEnquire && <button type="button" className="font-semibold text-[#1a8f46]" onClick={onEnquire}>Enquire</button>}
          <button type="button" className="flex items-center gap-1 text-[#6d227f]" onClick={() => setFull(true)}>
            <Maximize2 size={14} /> Full screen
          </button>
        </span>
      </figcaption>
      {full &&
        createPortal(
          <div role="dialog" aria-modal="true" aria-label="Before and after" className="fixed inset-0 z-[10002] flex items-center justify-center bg-black/90 p-4" onKeyDown={(e) => e.key === "Escape" && setFull(false)}>
            <button type="button" autoFocus aria-label="Close" className="absolute right-4 top-4 text-white" onClick={() => setFull(false)}>
              <X size={28} />
            </button>
            <div style={{ width: "min(100%, 68dvh)" }}>
              <Slider item={item} />
            </div>
          </div>,
          document.body,
        )}
    </figure>
  );
}
