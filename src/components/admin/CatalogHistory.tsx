"use client";

import { useCallback, useEffect } from "react";
import { Redo2, Undo2 } from "lucide-react";
import { api, ask, attempt, useApi } from "@/src/components/admin/ui";

type Entry = { id: string; label: string } | null;

/**
 * Undo and Redo for edits and deletions of categories and tags (kept for 30 days).
 * `refreshKey` changes whenever the lists reload, so the buttons always match what is on screen.
 */
export default function CatalogHistory({ refreshKey, onChanged }: { refreshKey: unknown; onChanged: () => void }) {
  const { data, reload } = useApi<{ undo: Entry; redo: Entry }>("catalog/history");

  useEffect(() => { reload(); }, [refreshKey, reload]);
  useEffect(() => {
    const refresh = () => document.visibilityState === "visible" && reload();
    const timer = setInterval(refresh, 15000);
    const changed = () => reload();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("ll:catalog-changed", changed);
    return () => {
      clearInterval(timer);
      window.removeEventListener("ll:catalog-changed", changed);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [reload]);

  const run = useCallback(
    async (kind: "undo" | "redo", entry: NonNullable<Entry>) => {
      const verb = kind === "undo" ? "Undo" : "Redo";
      if (!(await ask(`${verb}: ${entry.label}?`, verb))) return;
      if (await attempt(() => api(`catalog/${kind}/${entry.id}`, "POST", {}), kind === "undo" ? "Undone" : "Redone")) {
        reload();
        onChanged();
      }
    },
    [reload, onChanged],
  );

  if (!data?.undo && !data?.redo) return null;
  const btn = "flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-[#6a1b9a] transition hover:bg-[#f3e8fb] disabled:opacity-35 disabled:hover:bg-transparent";
  return (
    <div role="group" aria-label="Undo and redo" className="mb-4 inline-flex rounded-xl border border-[#e4dcea] bg-white p-1 shadow-sm">
      <button type="button" className={btn} disabled={!data.undo} title={data.undo ? `Undo: ${data.undo.label}` : "Nothing to undo"} aria-label="Undo last change" onClick={() => data.undo && run("undo", data.undo)}>
        <Undo2 size={17} aria-hidden="true" />Undo
      </button>
      <span aria-hidden="true" className="mx-1 my-1.5 w-px bg-[#e4dcea]" />
      <button type="button" className={btn} disabled={!data.redo} title={data.redo ? `Redo: ${data.redo.label}` : "Nothing to redo"} aria-label="Redo the change you undid" onClick={() => data.redo && run("redo", data.redo)}>
        <Redo2 size={17} aria-hidden="true" />Redo
      </button>
    </div>
  );
}
