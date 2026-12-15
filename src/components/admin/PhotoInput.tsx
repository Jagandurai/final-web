"use client";

import { useRef, useState } from "react";
import { Crop, ImagePlus, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import ImageCropper, { type CropResult } from "./ImageCropper";
import { addPending, dropPending, infoOf, isPending, previewOf } from "./pendingImages";
import { ACCEPT, fileProblem } from "./upload";
import { ask, button, danger } from "./ui";
import { thumb } from "@/src/lib/shared";

/** Address to show for a saved value or a not-yet-saved token. */
export const photoSrc = (value: string, width = 300) =>
  isPending(value) ? previewOf(value) : value.startsWith("http") ? thumb(value, width) : value ? `/${value.replace(/^\//, "")}` : "";

/**
 * A photograph field. Choosing a photograph shows it at once and lets the admin adjust it, but nothing is
 * uploaded: the form keeps a local "pending" photograph until the page's own Save button is pressed.
 */
export default function PhotoInput({
  value, onChange, aspect, recommended, label = "Photograph", compact,
}: {
  value: string;
  onChange: (v: string) => void;
  aspect?: number;
  recommended?: { width: number; height: number };
  label?: string;
  compact?: boolean;
}) {
  const [source, setSource] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const pending = isPending(value);
  const info = pending ? infoOf(value) : undefined;

  const choose = (f?: File) => {
    if (!f) return;
    const problem = fileProblem(f);
    if (problem) return void toast.error(problem);
    setSource(f);
  };

  const adjust = async () => {
    if (pending) return setSource(infoOf(value)?.blob ?? null);
    setBusy(true);
    try {
      const res = await fetch(value.startsWith("http") ? thumb(value, 2400) : `/${value.replace(/^\//, "")}`, { mode: "cors" });
      if (!res.ok) throw new Error();
      setSource(await res.blob());
    } catch {
      toast.error("This photograph could not be loaded for adjusting. Choose a new one instead.");
    }
    setBusy(false);
  };

  const done = (r: CropResult) => {
    if (pending) dropPending(value);
    onChange(addPending(r.blob, { width: r.width, height: r.height, lowRes: r.lowRes }));
    setSource(null);
  };

  const remove = async () => {
    if (!(await ask("Remove this photograph?", "Remove"))) return;
    if (pending) dropPending(value);
    onChange("");
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      {value ? (
        <img src={photoSrc(value, 300)} alt="" className={`${compact ? "h-16 w-16" : "h-24 w-36"} shrink-0 rounded-xl border border-[#e8def0] object-cover`} />
      ) : (
        <span className={`${compact ? "h-16 w-16" : "h-24 w-36"} flex shrink-0 items-center justify-center rounded-xl border border-dashed border-[#d9cce6] bg-[#fbf9fd] p-1 text-center text-[11px] leading-tight text-gray-400`}>{compact ? "No photo" : "No photograph"}</span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {pending && (
          <span className="text-xs font-semibold text-amber-700">
            Not saved yet. It is stored on the website when you press Save.
            {info?.lowRes && " This photograph is small and may look soft."}
          </span>
        )}
        <div className="flex flex-wrap gap-2">
          <label className={`${button} cursor-pointer`}>
            <ImagePlus size={15} aria-hidden="true" /> {value ? "Replace" : `Choose ${label.toLowerCase()}`}
            <input ref={file} type="file" accept={ACCEPT} className="sr-only" onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          {value && (
            <button type="button" className={button} onClick={adjust} disabled={busy}>
              <Crop size={15} aria-hidden="true" /> {busy ? "Loading…" : "Crop / adjust"}
            </button>
          )}
          {value && (
            <button type="button" className={danger} onClick={remove}>
              <Trash2 size={15} aria-hidden="true" /> Remove
            </button>
          )}
        </div>
      </div>
      {source && <ImageCropper source={source} aspect={aspect} recommended={recommended} label={`Adjust ${label.toLowerCase()}`} onCancel={() => setSource(null)} onConfirm={done} />}
    </div>
  );
}
