"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RotateCw, ZoomIn } from "lucide-react";
import { button, portalRoot, primary } from "./ui";

export type CropResult = { blob: Blob; width: number; height: number; lowRes: boolean };

const PRESETS: [string, number | "original"][] = [["Original shape", "original"], ["16:9", 16 / 9], ["3:2", 3 / 2], ["4:3", 4 / 3], ["1:1", 1], ["3:4", 3 / 4]];
const MAX_OUT = 2400;

/**
 * Crop, zoom, move and rotate a photograph. Everything happens in the browser: the result is a new
 * image (never stretched) that the caller keeps locally until an explicit save.
 */
export default function ImageCropper({
  source, aspect, recommended, label, onCancel, onConfirm,
}: {
  source: Blob;
  /** Fixed crop shape (width / height). Without it the admin may pick one. */
  aspect?: number;
  /** Recommended pixel size of the final image. */
  recommended?: { width: number; height: number };
  label?: string;
  onCancel: () => void;
  onConfirm: (result: CropResult) => void;
}) {
  const [bmp, setBmp] = useState<ImageBitmap | null>(null);
  const [error, setError] = useState("");
  const [preset, setPreset] = useState<number | "original">(aspect ?? "original");
  const [zoom, setZoom] = useState(1);
  const [rot, setRot] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [box, setBox] = useState({ w: 480, h: 270 });
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    let live = true;
    createImageBitmap(source).then(
      (b) => live && setBmp(b),
      () => live && setError("This photograph could not be opened. Please choose a JPG, PNG or WebP photograph."),
    );
    return () => { live = false; };
  }, [source]);

  const rw = bmp ? (rot % 180 ? bmp.height : bmp.width) : 1;
  const rh = bmp ? (rot % 180 ? bmp.width : bmp.height) : 1;
  const ratio = typeof preset === "number" ? preset : rw / rh;

  // The crop window: as wide as fits, never taller than the screen allows.
  useEffect(() => {
    const fit = () => {
      const maxW = Math.min(560, window.innerWidth - 56);
      const maxH = Math.max(180, window.innerHeight * 0.45);
      const w = Math.min(maxW, maxH * ratio);
      setBox({ w: Math.round(w), h: Math.round(w / ratio) });
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [ratio]);

  const base = Math.max(box.w / rw, box.h / rh);
  const scale = base * zoom;
  const clamp = useCallback((o: { x: number; y: number }) => {
    const mx = Math.max(0, (rw * scale - box.w) / 2);
    const my = Math.max(0, (rh * scale - box.h) / 2);
    return { x: Math.min(mx, Math.max(-mx, o.x)), y: Math.min(my, Math.max(-my, o.y)) };
  }, [rw, rh, scale, box]);
  const pos = clamp(offset);

  /** One drawing routine for the screen and for the saved file, so the preview is exact. */
  const draw = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number, f: number) => {
    if (!bmp) return;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2 + pos.x * f, h / 2 + pos.y * f);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.scale(scale * f, scale * f);
    ctx.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
    ctx.restore();
  }, [bmp, pos.x, pos.y, rot, scale]);

  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = box.w * dpr;
    c.height = box.h * dpr;
    draw(ctx, c.width, c.height, dpr);
  }, [draw, box]);

  const srcWidth = box.w / scale; // source pixels across the crop
  const outW = Math.min(Math.round(srcWidth), MAX_OUT, ...(recommended ? [Math.max(recommended.width, 1)] : []));
  const outH = Math.round(outW / ratio);
  const lowRes = recommended ? srcWidth < recommended.width * 0.8 : srcWidth < 600;

  const confirm = () => {
    const out = document.createElement("canvas");
    out.width = outW;
    out.height = outH;
    const ctx = out.getContext("2d");
    if (!ctx) return;
    draw(ctx, outW, outH, outW / box.w);
    out.toBlob((blob) => blob && onConfirm({ blob, width: outW, height: outH, lowRes }), "image/jpeg", 0.9);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onCancel]);

  const nudge = (e: React.KeyboardEvent) => {
    const step = 12;
    const d: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (!d[e.key]) return;
    e.preventDefault();
    setOffset(clamp({ x: pos.x + d[e.key][0], y: pos.y + d[e.key][1] }));
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto bg-[#1a0b24]/70 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Adjust photograph">
      <div className="w-full max-w-xl rounded-3xl bg-white p-4 shadow-2xl sm:p-5">
        <h2 className="text-lg font-extrabold text-[#2b0a3d]">{label ?? "Adjust photograph"}</h2>
        <p className="mt-1 text-xs text-gray-500">
          Drag the photograph to reposition it. The picture is never stretched.
          {recommended && <> Recommended size: <b>{recommended.width} × {recommended.height}</b> px.</>}
        </p>

        {error ? (
          <p role="alert" className="my-6 rounded-2xl bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</p>
        ) : (
          <>
            {!aspect && (
              <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Shape">
                {PRESETS.map(([name, value]) => (
                  <button key={name} type="button" className={`rounded-full border px-3 py-1 text-xs font-semibold ${preset === value ? "border-purple-700 bg-purple-700 text-white" : "border-[#e4dcea] bg-white text-gray-700"}`} onClick={() => { setPreset(value); setOffset({ x: 0, y: 0 }); }}>{name}</button>
                ))}
              </div>
            )}
            <div className="mt-3 flex justify-center rounded-2xl bg-[#f3eef7] p-2">
              <canvas
                ref={canvas}
                tabIndex={0}
                aria-label="Crop area. Drag or use the arrow keys to move the photograph."
                style={{ width: box.w, height: box.h, touchAction: "none", cursor: "grab" }}
                className="rounded-lg bg-white shadow ring-2 ring-purple-300"
                onKeyDown={nudge}
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, ox: pos.x, oy: pos.y }; }}
                onPointerMove={(e) => drag.current && setOffset(clamp({ x: drag.current.ox + e.clientX - drag.current.x, y: drag.current.oy + e.clientY - drag.current.y }))}
                onPointerUp={() => (drag.current = null)}
                onPointerCancel={() => (drag.current = null)}
                onWheel={(e) => setZoom((z) => Math.min(4, Math.max(1, z - e.deltaY * 0.002)))}
              />
            </div>
            <div className="mt-3 flex items-center gap-3">
              <ZoomIn size={16} aria-hidden="true" className="shrink-0 text-gray-500" />
              <input type="range" min={1} max={4} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} aria-label="Zoom" className="min-w-0 flex-1 accent-purple-700" />
              <button type="button" className={button} onClick={() => { setRot((r) => (r + 90) % 360); setOffset({ x: 0, y: 0 }); }}>
                <RotateCw size={15} aria-hidden="true" /> Rotate
              </button>
            </div>
            <p className="mt-2 text-xs text-gray-600" aria-live="polite">
              Final photograph: <b>{outW} × {outH}</b> px · shape {typeof preset === "number" ? preset.toFixed(2) : "original"}
            </p>
            {lowRes && (
              <p role="alert" className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                This photograph is small for this spot ({Math.round(srcWidth)} px wide{recommended ? `, ${recommended.width} px recommended` : ""}). It may look soft. A larger photograph will look better.
              </p>
            )}
          </>
        )}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button type="button" className={button} onClick={onCancel}>Cancel</button>
          <button type="button" className={primary} disabled={!bmp || Boolean(error)} onClick={confirm}>Use this photograph</button>
        </div>
      </div>
    </div>,
    portalRoot(),
  );
}
