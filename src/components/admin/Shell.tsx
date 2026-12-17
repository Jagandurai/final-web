"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useLiveEnquiries } from "./useLiveEnquiries";
import {
  BarChart3, ExternalLink, FileText, FolderTree, Images, Layers, LayoutDashboard, LogOut,
  Menu, MessageSquare, Search, Settings, Share2, X,
} from "lucide-react";

/** The admin is signed out after this long without any activity. */
const IDLE_MS = 20 * 60 * 1000;
const ACTIVE_KEY = "ll_admin_last_active";

const modules = [
  ["/admin", "Dashboard", LayoutDashboard, "Home"],
  ["/admin/gallery", "Gallery Management", Images, "Gallery"],
  ["/admin/categories", "Categories & Tags", FolderTree, ""],
  ["/admin/collections", "Customer Collections", Layers, ""],
  ["/admin/share", "Quick Share", Share2, "Share"],
  ["/admin/enquiries", "Enquiries & Appointments", MessageSquare, "Enquiries"],
  ["/admin/content", "Website Content", FileText, ""],
  ["/admin/seo", "SEO Management", Search, ""],
  ["/admin/analytics", "Analytics", BarChart3, ""],
  ["/admin/settings", "Settings", Settings, ""],
] as const;

const groups = [
  ["Overview", ["/admin", "/admin/analytics"]],
  ["Studio", ["/admin/gallery", "/admin/categories", "/admin/collections", "/admin/share"]],
  ["Clients", ["/admin/enquiries"]],
  ["Website", ["/admin/content", "/admin/seo", "/admin/settings"]],
] as const;

export default function Shell({ email, role, children }: { email: string; role: string; children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const newEnquiries = useLiveEnquiries();
  const within = (href: string) => pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`));
  // Form pages have their own bottom bar.
  const form = /^\/admin\/(gallery|categories|collections|content)\//.test(pathname);
  // Pages reached only through the drawer light up "More" in the bottom bar.
  const inMore = !modules.some(([href, , , short]) => short && within(href));

  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", close);
      document.body.style.overflow = "";
    };
  }, [open]);

  const logout = async (expired = false) => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    localStorage.removeItem("isLoggedIn");
    localStorage.removeItem("userEmail");
    localStorage.removeItem(ACTIVE_KEY);
    window.location.href = expired ? "/admin/login?expired=1" : "/admin/login";
  };

  // Sign out after 20 minutes without activity. The last activity is kept across tabs, so a tab
  // left open (or a laptop that slept) is also signed out as soon as it wakes up.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let lastWrite = 0;
    const idleFor = () => Date.now() - Number(localStorage.getItem(ACTIVE_KEY) || Date.now());
    const check = () => {
      if (idleFor() >= IDLE_MS) void logout(true);
      else timer = setTimeout(check, IDLE_MS - idleFor() + 500);
    };
    const touch = () => {
      const now = Date.now();
      // Writing on every mouse move would be wasteful; once a few seconds is enough.
      if (now - lastWrite < 5000) return;
      lastWrite = now;
      localStorage.setItem(ACTIVE_KEY, String(now));
    };
    const wake = () => document.visibilityState === "visible" && (clearTimeout(timer), check());
    localStorage.setItem(ACTIVE_KEY, String(Date.now()));
    const events = ["pointerdown", "keydown", "scroll", "touchstart", "mousemove"] as const;
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    document.addEventListener("visibilitychange", wake);
    timer = setTimeout(check, IDLE_MS);
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, touch));
      document.removeEventListener("visibilitychange", wake);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const current = modules.find(([href]) => within(href)) ?? modules[0];
  const group = groups.find(([, hrefs]) => (hrefs as readonly string[]).includes(current[0]))?.[0];

  const tab = "flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold";

  return (
    <div className="min-h-dvh lg:flex">
      {open && <div className="fixed inset-0 z-40 bg-[#1a0b24]/60 backdrop-blur-sm lg:hidden" onClick={() => setOpen(false)} />}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[min(18rem,85vw)] shrink-0 flex-col border-r border-[#e9c78c]/15 bg-[radial-gradient(120%_55%_at_0%_0%,rgba(194,24,91,0.28),transparent_60%),linear-gradient(180deg,#220a31,#170622_55%,#10041a)] text-white transition-[transform,visibility] duration-300 lg:visible lg:sticky lg:top-0 lg:h-dvh lg:w-[17rem] lg:translate-x-0 ${open ? "visible translate-x-0 shadow-2xl" : "invisible -translate-x-full"}`}
      >
        <div className="relative px-5 pb-4 pt-5">
          <div className="flex flex-col items-center">
            <img src="/header-logo-12.png" alt="Lovely Looks" width={563} height={150} className="!h-11 w-auto max-w-full" />
            <p className="mt-2 flex w-full items-center gap-3 text-[10px] font-semibold uppercase tracking-[0.35em] text-[#e9c78c]">
              <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#e9c78c]/50" />
              Admin panel
              <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#e9c78c]/50" />
            </p>
          </div>
          <button type="button" aria-label="Close menu" className="absolute right-1 top-1 flex h-10 w-10 items-center justify-center rounded-full text-white/70 active:bg-white/10 lg:hidden" onClick={() => setOpen(false)}>
            <X size={18} />
          </button>
        </div>

        <nav aria-label="Admin sections" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {groups.map(([title, hrefs]) => (
            <div key={title} className="mt-3 first:mt-0">
              <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-white/35">{title}</p>
              <div className="space-y-0.5">
                {modules
                  .filter(([href]) => (hrefs as readonly string[]).includes(href))
                  .map(([href, label, Icon]) => {
                    const active = within(href);
                    return (
                      <Link
                        key={href}
                        href={href}
                        onClick={() => setOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={`group relative flex min-h-11 items-center gap-3 rounded-xl px-2 text-[13.5px] font-medium transition ${active ? "bg-gradient-to-r from-white/[0.14] to-white/[0.04] text-white ring-1 ring-inset ring-[#e9c78c]/25" : "text-white/65 hover:bg-white/[0.06] hover:text-white"}`}
                      >
                        {active && <span aria-hidden="true" className="absolute -left-3 h-6 w-[3px] rounded-r-full bg-gradient-to-b from-[#f6dfae] to-[#c99a4e]" />}
                        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${active ? "bg-gradient-to-br from-[#f6dfae] to-[#c99a4e] text-[#2b0b3d] shadow-[0_4px_14px_rgba(233,199,140,0.35)]" : "bg-white/[0.06] text-white/70 group-hover:text-[#f6dfae]"}`}>
                          <Icon size={16} aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1 truncate">{label}</span>
                        {href === "/admin/enquiries" && newEnquiries > 0 && (
                          <span aria-label={`${newEnquiries} new`} className="mr-1 min-w-5 rounded-full bg-gradient-to-br from-[#e91e63] to-[#c2185b] px-1.5 text-center text-[11px] font-bold leading-5 text-white shadow">{newEnquiries > 99 ? "99+" : newEnquiries}</span>
                        )}
                      </Link>
                    );
                  })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-white/10 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-xs">
          <div className="flex items-center gap-3 px-1">
            <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7b1fa2] to-[#c2185b] text-sm font-bold uppercase ring-2 ring-[#e9c78c]/50">
              {email.charAt(0)}
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold" title={email}>{email}</p>
              <p className="capitalize text-[#e9c78c]/80">{role}</p>
            </div>
          </div>
          <div className="mt-3">
            <button type="button" onClick={() => logout()} className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-rose-300/20 font-semibold text-rose-200 hover:bg-rose-400/10">
              <LogOut size={14} aria-hidden="true" /> Log out
            </button>
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-[#e9c78c]/20 bg-[radial-gradient(60%_160%_at_100%_0%,rgba(194,24,91,0.35),transparent_70%),linear-gradient(95deg,#220a31,#170622_60%,#2b0b3d)] pt-[env(safe-area-inset-top)] text-white shadow-[0_6px_24px_rgba(23,6,34,0.25)]">
          <div className="flex h-14 items-center gap-2 px-2 sm:gap-3 sm:px-4 lg:h-16 lg:px-8">
            <button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#f6dfae] active:bg-white/10 lg:hidden" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(true)}>
              <Menu size={22} />
            </button>
            <div className="min-w-0 flex-1">
              <span className="block truncate text-[10px] font-semibold uppercase tracking-[0.25em] text-[#e9c78c]">{group}</span>
              <span className="block truncate text-sm font-semibold sm:text-base">{current[1]}</span>
            </div>
            <Link href="/" aria-label="View website" className="flex h-10 min-w-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/10 text-xs font-semibold text-white/85 hover:bg-white/10 sm:px-3">
              <ExternalLink size={16} aria-hidden="true" />
              <span className="hidden sm:inline">View website</span>
            </Link>
          </div>
        </header>

        <main className={`px-4 pt-4 lg:px-8 lg:pb-10 lg:pt-7 ${form ? "pb-4" : "pb-28"}`}>
          <div className="mx-auto min-w-0 max-w-[1280px]">{children}</div>
        </main>
      </div>

      <nav aria-label="Quick navigation" className={`${form ? "hidden" : "grid"} fixed inset-x-0 bottom-0 z-30 grid-cols-5 border-t border-[#ece6f1] bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_rgba(60,20,80,0.10)] backdrop-blur lg:hidden`}>
        {modules.map(([href, , Icon, short]) =>
          short ? (
            <Link key={href} href={href} aria-current={within(href) ? "page" : undefined} className={`${tab} ${within(href) ? "text-purple-700" : "text-gray-500"}`}>
              <span className={`flex h-7 w-12 items-center justify-center rounded-full ${within(href) ? "bg-purple-100" : ""}`}>
                <Icon size={20} aria-hidden="true" />
              </span>
              {short}
            </Link>
          ) : null,
        )}
        <button type="button" className={`${tab} ${inMore ? "text-purple-700" : "text-gray-500"}`} onClick={() => setOpen(true)}>
          <span className={`relative flex h-7 w-12 items-center justify-center rounded-full ${inMore ? "bg-purple-100" : ""}`}>
            <Menu size={20} aria-hidden="true" />
            {newEnquiries > 0 && <span aria-label={`${newEnquiries} new enquiries`} className="absolute right-1 top-0 min-w-4 rounded-full bg-[#e91e63] px-1 text-center text-[10px] font-bold leading-4 text-white">{newEnquiries > 99 ? "99+" : newEnquiries}</span>}
          </span>
          More
        </button>
      </nav>
    </div>
  );
}
