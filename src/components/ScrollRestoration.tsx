"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  cancelScroll, memory, pageKey, persist, remembersFilters, restorePosition, scrollBusy, takeClaim, visibleAnchor,
} from "@/src/lib/scroll";

/** Remembers where each public page was left during this browsing session, and returns there. */
export default function ScrollRestoration() {
  const pathname = usePathname();
  /** The page actually on screen: the address changes a moment before the page does. */
  const current = useRef("");

  useLayoutEffect(() => {
    const arriving = current.current !== pathname;
    current.current = pathname;
    if (!arriving) return;
    cancelScroll();
    const assistant = takeClaim();
    // A link to a section wins, and the assistant scrolls to its own results.
    if (window.location.hash || assistant) return;
    const { positions, last } = memory();
    let key = pageKey(pathname, window.location.search);
    if (key === pathname && remembersFilters(pathname)) key = last[pathname] ?? key;
    const position = positions[key];
    if (position?.y) restorePosition(position);
    else window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);

  useEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    let timer = 0;

    const record = (withAnchor: boolean) => {
      // Ignore movement while another page is taking over, or while we are doing the scrolling.
      if (scrollBusy() || window.location.pathname !== current.current) return;
      // A photo preview or menu holds the page still; what is behind it has not moved.
      if (document.body.style.overflow === "hidden") return;
      const key = pageKey(current.current, window.location.search);
      const { positions, last } = memory();
      const y = window.scrollY;
      positions[key] = { y, anchor: withAnchor ? visibleAnchor() : positions[key]?.anchor };
      last[current.current] = key;
    };
    const flush = () => {
      timer = 0;
      record(true);
      persist();
    };
    const onScroll = () => {
      record(false);
      timer ||= window.setTimeout(flush, 150);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", persist);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", persist);
      window.history.scrollRestoration = previous;
    };
  }, []);

  return null;
}
