"use client";

import { toast } from "react-toastify";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check as Tick, Pencil, Save, Trash2 } from "lucide-react";
import { button, card, primary, ask } from "@/src/components/admin/ui";

export type Step = {
  title: string;
  hint?: string;
  content: ReactNode;
  /** A message when the section is not ready to leave, otherwise "". */
  validate?: () => string;
  /** What the review screen shows for this section. */
  summary: [label: string, value: ReactNode][];
};

/**
 * A full-page form in sections. The values live in the calling form, so moving between
 * steps never loses anything.
 */
export default function Wizard({
  title,
  backHref,
  steps,
  dirty,
  busy,
  submitLabel = "Review & Submit",
  onSubmit,
  quickSave = true,
  onDelete,
  secondary,
  reviewTop,
}: {
  title: string;
  backHref: string;
  steps: Step[];
  dirty: boolean;
  busy?: boolean;
  submitLabel?: string;
  onSubmit: () => Promise<boolean>;
  /** Shows "Save & exit" on every section so a form can be saved without stepping through to the review. On by default. */
  quickSave?: boolean;
  /** Adds a Delete button before "Save & exit". It confirms itself and resolves true once deleted. */
  onDelete?: () => Promise<boolean>;
  /** An extra button on the review screen. It saves, then returns where to go next (or false to stay). */
  secondary?: { label: string; run: () => Promise<string | false> };
  /** Shown above the section summaries on the review screen. */
  reviewTop?: ReactNode;
}) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [reached, setReached] = useState(0);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const review = index === steps.length;
  const titles = [...steps.map((s) => s.title), "Review"];
  const working = busy || sending;
  // The message goes away as soon as the section is put right.
  const problem = error && (review || steps[index].validate?.() ? error : "");

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const show = (next: number) => {
    setError("");
    setIndex(next);
    setReached((r) => Math.max(r, next));
    top.current?.scrollIntoView({ block: "start" });
  };

  /** Moving forward checks every section on the way. */
  const go = (next: number) => {
    for (let i = 0; i < Math.min(next, steps.length); i++) {
      const problem = steps[i].validate?.();
      if (problem) {
        show(i);
        setError(problem);
        toast.warning(problem, { toastId: problem });
        return false;
      }
    }
    show(next);
    return true;
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    // Enter inside a field moves on; only the review screen saves.
    if (!review) return void go(index + 1);
    await save();
  };

  const save = async () => {
    // Stops at the first section that is not ready.
    if (steps.some((step) => step.validate?.())) return void go(steps.length);
    setSending(true);
    const saved = await onSubmit();
    setSending(false);
    if (saved) router.push(backHref);
  };

  const saveThen = async () => {
    if (!secondary) return;
    if (steps.some((step) => step.validate?.())) return void go(steps.length);
    setSending(true);
    const next = await secondary.run();
    setSending(false);
    if (next) router.push(next);
  };

  const remove = async () => {
    if (!onDelete) return;
    setSending(true);
    const deleted = await onDelete();
    setSending(false);
    if (deleted) router.push(backHref);
  };

  const leave = async () => {
    if (!dirty || (await ask("Leave without saving your changes?", "Leave"))) router.push(backHref);
  };

  return (
    <div ref={top} className="mx-auto max-w-3xl scroll-mt-20">
      <div className="mb-4 flex items-center gap-3">
        <button type="button" className={`${button} !w-11 !px-0`} aria-label="Back to list" onClick={leave} disabled={working}>
          <ArrowLeft size={18} />
        </button>
        <h1 className="min-w-0 text-xl font-extrabold tracking-tight text-gray-900 sm:text-2xl">{title}</h1>
      </div>

      <nav aria-label="Progress" className="mb-4">
        <p className="mb-2 text-xs font-semibold text-gray-500 sm:hidden">
          Step {index + 1} of {titles.length} · {titles[index]}
        </p>
        <ol className="flex items-start">
          {titles.map((name, i) => (
            <li key={name} className="flex flex-1 flex-col items-center gap-1.5">
              <div className="flex w-full items-center">
                <span className={`h-1 flex-1 rounded-full ${i === 0 ? "invisible" : i <= index ? "bg-purple-600" : "bg-[#e4dcea]"}`} />
                <button
                  type="button"
                  disabled={working || i > reached}
                  onClick={() => go(i)}
                  aria-current={i === index ? "step" : undefined}
                  aria-label={`Step ${i + 1}: ${name}`}
                  className={`mx-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold transition ${i === index ? "border-purple-700 bg-purple-700 text-white ring-4 ring-purple-100" : i < index ? "border-purple-600 bg-white text-purple-700" : "border-[#e4dcea] bg-white text-gray-400"}`}
                >
                  {i < index ? <Tick size={16} aria-hidden="true" /> : i + 1}
                </button>
                <span className={`h-1 flex-1 rounded-full ${i === titles.length - 1 ? "invisible" : i < index ? "bg-purple-600" : "bg-[#e4dcea]"}`} />
              </div>
              <span className={`hidden text-center text-xs font-semibold sm:block ${i === index ? "text-purple-800" : "text-gray-500"}`}>{name}</span>
            </li>
          ))}
        </ol>
      </nav>

      <form onSubmit={submit} noValidate>
        {problem && (
          <p role="alert" className="mb-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
            {problem}
          </p>
        )}

        {review ? (
          <div className="space-y-3">
            {reviewTop}
            {steps.map((step, i) => (
              <section key={step.title} className={card}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold">{step.title}</h2>
                  <button type="button" className={button} aria-label={`Edit ${step.title}`} onClick={() => show(i)} disabled={working}>
                    <Pencil size={14} aria-hidden="true" /> Edit
                  </button>
                </div>
                <dl className="divide-y divide-[#f0ebf4] text-sm">
                  {step.summary.map(([label, value]) => (
                    <div key={label} className="grid gap-1 py-2 sm:grid-cols-[11rem_1fr]">
                      <dt className="text-gray-500">{label}</dt>
                      <dd className="min-w-0 break-words font-medium text-gray-900">{value || "—"}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        ) : (
          <section className={card} aria-label={steps[index].title}>
            <h2 className="text-lg font-bold">{steps[index].title}</h2>
            {steps[index].hint && <p className="mt-1 text-sm text-gray-500">{steps[index].hint}</p>}
            <div className="mt-4 space-y-4">{steps[index].content}</div>
          </section>
        )}

        <div className="sticky bottom-0 z-20 -mx-4 mt-4 flex items-center gap-2 border-t border-[#ece6f1] bg-white/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_24px_rgba(60,20,80,0.06)] backdrop-blur sm:mx-0 sm:gap-3 sm:rounded-2xl sm:border sm:px-4">
          <button type="button" className={`${button} !h-11 !w-11 shrink-0 !px-0 sm:!w-auto sm:!px-5`} aria-label="Previous step" title="Previous" onClick={() => show(index - 1)} disabled={index === 0 || working}>
            <ArrowLeft size={18} aria-hidden="true" /> <span className="hidden sm:inline">Previous</span>
          </button>
          {onDelete && !review && (
            <button type="button" className={`${button} !h-11 !w-11 shrink-0 !border-red-200 !bg-red-50 !px-0 !text-red-600 hover:!bg-red-100 sm:!w-auto sm:!px-5 sm:ml-auto`} aria-label="Delete" title="Delete" onClick={remove} disabled={working}>
              <Trash2 size={18} aria-hidden="true" /> <span className="hidden sm:inline">Delete</span>
            </button>
          )}
          {quickSave && !review && (
            <button type="button" className={`${button} !h-11 min-w-0 flex-1 gap-1.5 !px-3 sm:flex-none sm:!px-5 ${onDelete ? "" : "sm:ml-auto"}`} onClick={save} disabled={working}>
              <Save size={16} aria-hidden="true" className="shrink-0" />
              <span className="truncate">{working ? "Saving…" : "Save & exit"}</span>
            </button>
          )}
          {review && secondary && (
            <button type="button" className={`${button} !h-11 min-w-0 flex-1 !px-3 sm:flex-none sm:!px-5`} onClick={saveThen} disabled={working}>
              <span className="truncate">{secondary.label}</span>
            </button>
          )}
          {review ? (
            <button key="submit" type="submit" className={`${primary} !h-11 min-w-0 flex-1 !px-4 sm:flex-none sm:!px-8`} disabled={working}>
              <span className="truncate">{working ? "Saving…" : submitLabel}</span>
            </button>
          ) : (
            <button key="next" type="button" className={`${primary} !h-11 min-w-0 flex-1 !px-4 sm:flex-none sm:!px-8`} onClick={() => go(index + 1)} disabled={working}>
              Next <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
