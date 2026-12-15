"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { ChevronDown, MessageCircle } from "lucide-react";
import ShareActions from "@/src/components/Share/ShareActions";
import { useBookingContext } from "@/src/components/Booking/BookingContext";
import { useSettings } from "@/src/context/SettingsContext";
import { track, whatsappLink } from "@/src/lib/shared";

/** Counts one view, and a visit that came from a tagged Google Business Profile link. No visitor details are stored. */
export function ViewTracker({ id }: { id: string }) {
  useEffect(() => {
    track("blog_view", id);
    if (new URLSearchParams(window.location.search).get("utm_source") === "google_business_profile") track("blog_gbp_visit", id);
  }, [id]);
  return null;
}

/** The article text (rendered on the server) with link clicks counted. */
export function ArticleBody({ html, id }: { html: string; id: string }) {
  return (
    <div
      className="blog-article"
      onClick={(e) => {
        const link = (e.target as HTMLElement).closest("a");
        if (link?.getAttribute("href")?.startsWith("/")) track("blog_service_click", id);
      }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

const pill = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#e4dcea] bg-white px-4 text-sm font-semibold text-[#4f235d] transition hover:bg-[#f6effa]";

export function ShareBar({ id, title, url }: { id: string; title: string; url: string }) {
  return (
    <div aria-label="Share this article">
      <ShareActions
        variant="light"
        target={{ kind: "blog", title, url, ref: id }}
        onAction={(action) => {
          // Keeps the older article counters going alongside the new sharing counts.
          if (action === "whatsapp") track("blog_whatsapp_share", id);
          if (action === "copy") track("blog_copy_link", id);
        }}
      />
    </div>
  );
}

export function Cta({ id, title, children }: { id: string; title: string; children?: ReactNode }) {
  const { business } = useSettings();
  const { openForm } = useBookingContext() as unknown as { openForm: () => void };
  return (
    <aside className="my-10 rounded-3xl bg-[linear-gradient(135deg,#f6effa,#fde8f1)] p-6 text-center sm:p-8" aria-label="Book or enquire">
      <h2 className="text-xl font-extrabold text-[#4f235d]">Planning your look with {business.name}?</h2>
      <p className="mx-auto mt-2 max-w-xl text-sm leading-7 text-[#5f5866]">Tell us about your occasion and we will help you choose what suits you.</p>
      <div className="mt-4 flex flex-wrap justify-center gap-3">
        <button type="button" className="inline-flex min-h-11 items-center rounded-full bg-[linear-gradient(95deg,#7b1fa2,#d81b60)] px-6 text-sm font-bold text-white shadow-md" onClick={() => { track("blog_appointment_click", id); openForm(); }}>
          Book an appointment
        </button>
        <a
          className={pill}
          href={whatsappLink(`Hi ${business.name}! I read your article "${title}" and would like to enquire.`, business.whatsapp)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track("blog_enquiry_click", id)}
        >
          <MessageCircle size={16} aria-hidden="true" /> Enquire on WhatsApp
        </a>
      </div>
      {children}
    </aside>
  );
}

/** A thin bar under the site header that fills as the visitor reads down the article. */
export function ReadingProgress() {
  const [done, setDone] = useState(0);
  useEffect(() => {
    const update = () => {
      const el = document.querySelector("[data-article]");
      if (!el) return;
      const box = el.getBoundingClientRect();
      const total = box.height - window.innerHeight * 0.6;
      setDone(Math.max(0, Math.min(1, total > 0 ? -box.top / total : 0)));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-1">
      <div className="h-full origin-left bg-gradient-to-r from-[#f1d089] via-[#e8479a] to-[#7b1fa2]" style={{ transform: `scaleX(${done})` }} />
    </div>
  );
}

/** Share buttons that stay beside the article while it is read, on wide screens. */
export function ShareRail({ id, title, url }: { id: string; title: string; url: string }) {
  return (
    <div className="sticky top-32 z-10 hidden flex-col items-center gap-3 xl:flex" aria-label="Share this article">
      <ShareActions
        variant="round"
        labels={false}
        className="!flex-col"
        target={{ kind: "blog", title, url, ref: id }}
        onAction={(action) => {
          if (action === "whatsapp") track("blog_whatsapp_share", id);
          if (action === "copy") track("blog_copy_link", id);
        }}
      />
    </div>
  );
}

/** Opens and closes with a click or tap; the arrow on the right turns to show the state. */
export function Disclosure({ title, children, defaultOpen = false, tone = "box" }: { title: ReactNode; children: ReactNode; defaultOpen?: boolean; tone?: "box" | "row" }) {
  const [open, setOpen] = useState(defaultOpen);
  const uid = useId();
  // With a mouse, hovering opens and leaving closes. Touch screens keep tap to toggle.
  const hover = (value: boolean) => (e: React.PointerEvent) => { if (e.pointerType === "mouse") setOpen(value); };
  return (
    <div onPointerEnter={hover(true)} onPointerLeave={hover(false)} className={tone === "box" ? `rounded-2xl border-2 bg-white transition-colors ${open ? "border-[#4a1463]" : "border-[#4a1463]/70"}` : ""}>
      <button
        type="button"
        id={`${uid}-b`}
        aria-expanded={open}
        aria-controls={`${uid}-p`}
        onClick={(e) => { if ((e.nativeEvent as PointerEvent).pointerType !== "mouse" || !open) setOpen(!open); }}
        className={`flex w-full items-center justify-between gap-4 text-left text-[#2b0a3d] ${tone === "box" ? "px-5 py-4 text-[15px] font-extrabold" : "py-4 text-base font-bold"}`}
      >
        <span>{title}</span>
        <span aria-hidden="true" className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition duration-300 ${open ? "rotate-180 bg-[#4a1463] text-white" : "bg-[#f3e6fa] text-[#4a1463]"}`}>
          <ChevronDown size={18} strokeWidth={2.6} />
        </span>
      </button>
      <div id={`${uid}-p`} role="region" aria-labelledby={`${uid}-b`} className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div className="overflow-hidden">
          <div className={tone === "box" ? "px-5 pb-5" : "pb-4"}>{children}</div>
        </div>
      </div>
    </div>
  );
}
