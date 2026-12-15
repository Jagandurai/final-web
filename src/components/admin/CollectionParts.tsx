"use client";

import { useState } from "react";
import { toast } from "react-toastify";
import { ChevronLeft, ChevronRight, Star, Trash2, Copy, ExternalLink, MessageCircle, RefreshCw, Share2, ClipboardCopy } from "lucide-react";
import { button } from "@/src/components/admin/ui";
import { refCode, thumb, whatsappLink, withPreviewVersion } from "@/src/lib/shared";

/** Native share sheet with the text and, where the device allows it, the banner image. */
export async function shareNative(title: string, text: string, url: string, cover: string) {
  try {
    if (navigator.share) {
      if (cover) {
        try {
          const blob = await (await fetch(thumb(cover, 1200))).blob();
          const file = new File([blob], `${title}.jpg`, { type: blob.type || "image/jpeg" });
          if (navigator.canShare?.({ files: [file] })) {
            await navigator.share({ files: [file], text, title });
            return;
          }
        } catch (e) {
          if ((e as Error).name === "AbortError") return;
        }
      }
      await navigator.share({ title, text, url });
      return;
    }
  } catch (e) {
    if ((e as Error).name === "AbortError") return;
  }
  // No native sharing here: open WhatsApp with the prepared text.
  window.open(whatsappLink(text), "_blank", "noopener");
}

/**
 * What the admin sees as an approximation of a WhatsApp message. WhatsApp builds the real
 * preview itself, from the page's Open Graph tags, and caches it.
 */
export function WhatsAppPreview({ cover, title, description, url, message }: { cover: string; title: string; description: string; url: string; message: string }) {
  let domain = "";
  try { domain = new URL(url).host; } catch {}
  return (
    <div className="rounded-2xl bg-[#e7ddd3] p-3">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-600">Admin preview, not the real WhatsApp preview</p>
      <div className="ml-auto max-w-sm rounded-xl rounded-tr-sm bg-[#d9fdd3] p-1.5 shadow-sm">
        <div className="overflow-hidden rounded-lg bg-[#c9ecc4]">
          {cover ? <img src={thumb(cover, 600)} alt="" className="aspect-[1.91/1] w-full object-cover" /> : <div className="flex aspect-[1.91/1] items-center justify-center bg-gray-200 text-xs text-gray-500">Lovely Looks branded image</div>}
          <div className="px-2.5 py-2">
            <p className="line-clamp-2 text-sm font-semibold text-gray-900">{title || "Lovely Looks"}</p>
            <p className="line-clamp-2 text-xs text-gray-600">{description}</p>
            <p className="mt-0.5 text-[11px] text-gray-500">{domain}</p>
          </div>
        </div>
        <p className="whitespace-pre-wrap break-words px-1.5 pb-1 pt-1.5 text-[13px] text-gray-900">
          {message.split(url).map((part, i, all) => (
            <span key={i}>
              {part}
              {i < all.length - 1 && <span className="text-[#027eb5] underline">{url}</span>}
            </span>
          ))}
        </p>
      </div>
      <p className="mt-2 text-[11px] text-gray-600">WhatsApp controls how its preview looks and may keep an older one for a while. It can differ between devices.</p>
    </div>
  );
}

/** Sharing actions. WhatsApp opens with the prepared message; the admin picks who to send it to. */
export function ShareActions({ title, message, url, cover, previewUrl, onShared }: { title: string; message: string; url: string; cover: string; previewUrl: string; onShared?: () => void }) {
  const [fresh, setFresh] = useState("");
  const link = fresh || url;
  const text = fresh ? message.split(url).join(fresh) : message;
  const copy = async (value: string, done: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(done);
      onShared?.();
    } catch {
      toast.error("Could not copy. Select the text and copy it manually.");
    }
  };
  const cell = `${button} !justify-start gap-2`;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <button type="button" className={`${cell} !text-green-700`} onClick={() => { window.open(whatsappLink(text), "_blank", "noopener"); onShared?.(); }}><MessageCircle size={16} aria-hidden="true" />Share via WhatsApp</button>
      <button type="button" className={cell} onClick={() => { shareNative(title, text, link, cover); onShared?.(); }}><Share2 size={16} aria-hidden="true" />Share (device)</button>
      <button type="button" className={cell} onClick={() => copy(link, "Link copied")}><Copy size={16} aria-hidden="true" />Copy link</button>
      <button type="button" className={cell} onClick={() => copy(text, "Message copied")}><ClipboardCopy size={16} aria-hidden="true" />Copy message with link</button>
      <a className={cell} href={previewUrl} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden="true" />View collection</a>
      <button type="button" className={cell} onClick={() => { setFresh(withPreviewVersion(url)); toast.info("Using a refreshed link. The collection link itself is unchanged."); }}><RefreshCw size={16} aria-hidden="true" />Use refreshed preview link</button>
      {fresh && <p className="break-all text-xs text-gray-500 sm:col-span-2">Sharing: {fresh}</p>}
    </div>
  );
}

/** Ordered photographs: drag to reorder (arrows work on touch), choose a cover, remove several at once. */
export function Organiser({ ids, urls, cover, onChange, onCover }: { ids: string[]; urls: Record<string, string>; cover: string | null; onChange: (ids: string[]) => void; onCover: (id: string) => void }) {
  const [drag, setDrag] = useState<number | null>(null);
  const [marked, setMarked] = useState<string[]>([]);
  const effectiveCover = cover && ids.includes(cover) ? cover : ids[0];
  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= ids.length) return;
    const next = [...ids];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
  };
  if (!ids.length) return <p className="text-sm text-gray-500">No photographs yet. Add some in the previous step.</p>;
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold">{ids.length} photographs</span>
        <button type="button" className={button} onClick={() => setMarked(marked.length === ids.length ? [] : [...ids])}>{marked.length === ids.length ? "Clear selection" : "Select all"}</button>
        <button type="button" className={`${button} !text-red-700`} disabled={!marked.length} onClick={() => { onChange(ids.filter((i) => !marked.includes(i))); setMarked([]); }}>Remove {marked.length || ""} selected</button>
        <span className="text-gray-500">Removing only takes a photograph out of this collection. The gallery is not changed.</span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {ids.map((id, index) => (
          <div
            key={id}
            draggable
            onDragStart={() => setDrag(index)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => { if (drag !== null) move(drag, index); setDrag(null); }}
            onDragEnd={() => setDrag(null)}
            className={`cursor-grab rounded-xl border-2 bg-white p-1 text-xs ${effectiveCover === id ? "border-purple-600" : "border-[#ece6f1]"} ${drag === index ? "opacity-40" : ""}`}
          >
            <div className="relative">
              {urls[id] ? <img src={thumb(urls[id], 300)} alt={refCode(id)} draggable={false} className="w-full rounded-lg object-contain" style={{ aspectRatio: "4 / 5", background: "#f6f1f9" }} /> : <div className="flex aspect-[4/5] items-center justify-center rounded-lg bg-gray-100">{refCode(id)}</div>}
              <input type="checkbox" aria-label={`Select ${refCode(id)}`} checked={marked.includes(id)} onChange={() => setMarked(marked.includes(id) ? marked.filter((m) => m !== id) : [...marked, id])} className="absolute left-1.5 top-1.5 h-5 w-5" />
              <span className="absolute bottom-1 right-1 rounded bg-black/60 px-1.5 text-[10px] font-bold text-white">{index + 1}</span>
            </div>
            <div className="mt-1 grid grid-cols-4 gap-1">
              <button type="button" title="Move earlier" className="flex h-9 items-center justify-center rounded-lg bg-[#f3e8fb] text-[#4a1063] transition hover:bg-[#e6d0f5] disabled:opacity-40" disabled={index === 0} aria-label="Move earlier" onClick={() => move(index, index - 1)}><ChevronLeft size={18} aria-hidden="true" /></button>
              <button type="button" title="Move later" className="flex h-9 items-center justify-center rounded-lg bg-[#f3e8fb] text-[#4a1063] transition hover:bg-[#e6d0f5] disabled:opacity-40" disabled={index === ids.length - 1} aria-label="Move later" onClick={() => move(index, index + 1)}><ChevronRight size={18} aria-hidden="true" /></button>
              <button type="button" title="Set as cover" aria-label="Set as cover" aria-pressed={effectiveCover === id} className={`flex h-9 items-center justify-center rounded-lg transition ${effectiveCover === id ? "bg-gradient-to-br from-[#7b1fa2] to-[#d81b60] text-white" : "bg-[#f3e8fb] text-[#4a1063] hover:bg-[#e6d0f5]"}`} onClick={() => onCover(id)}><Star size={16} fill={effectiveCover === id ? "currentColor" : "none"} aria-hidden="true" /></button>
              <button type="button" title="Remove from collection" className="flex h-9 items-center justify-center rounded-lg bg-rose-50 text-rose-600 transition hover:bg-rose-600 hover:text-white" aria-label="Remove from collection" onClick={() => onChange(ids.filter((i) => i !== id))}><Trash2 size={16} aria-hidden="true" /></button>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-gray-500">The filled star marks the cover photograph. Drag cards to reorder, or use the arrows on a phone.</p>
    </div>
  );
}
