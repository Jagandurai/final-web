import type { ReactNode } from "react";
import { card } from "./ui";

/** Form on the left, live preview on the right (below on small screens). */
export function WithPreview({ children, preview }: { children: ReactNode; preview: ReactNode }) {
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="min-w-0 space-y-4">{children}</div>
      <aside className="space-y-4 xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:overflow-y-auto xl:[scrollbar-width:none]">{preview}</aside>
    </div>
  );
}

export function Section({ step, title, text, children }: { step?: number; title: string; text?: string; children: ReactNode }) {
  return (
    <section className={`${card} sm:!p-5`}>
      <div className="mb-3 flex items-start gap-3">
        {step && <span aria-hidden="true" className="hidden h-8 w-8 shrink-0 sm:flex items-center justify-center rounded-full bg-[#eadcf5] text-sm font-bold text-[#4a1063]">{step}</span>}
        <div className="min-w-0">
          <h2 className="text-base font-bold">{title}</h2>
          {text && <p className="text-xs text-gray-500">{text}</p>}
        </div>
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

/** A message as it looks in a WhatsApp chat. */
export function Bubble({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-[#efe7de] p-3">
      <p className="ml-auto w-fit max-w-[92%] whitespace-pre-line break-words rounded-xl rounded-tr-sm bg-[#d9fdd3] px-3 py-2 text-sm text-gray-900 shadow-sm">{children}</p>
    </div>
  );
}
