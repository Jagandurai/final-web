"use client";

import { useEffect, useState } from "react";

export const ENQUIRY_EVENT = "enquiries:changed";

/** Number of new enquiries, kept current by a live stream (with a slow poll as a safety net). */
export function useLiveEnquiries() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let last = -1;
    const apply = (value: number) => {
      setCount(value);
      if (last !== -1 && value !== last) window.dispatchEvent(new CustomEvent(ENQUIRY_EVENT, { detail: { count: value, previous: last } }));
      last = value;
    };
    const source = new EventSource("/api/admin/stream");
    const onMessage = (e: MessageEvent) => { try { apply(Number(JSON.parse(e.data).new) || 0); } catch {} };
    source.addEventListener("count", onMessage);
    source.addEventListener("enquiry", (e) => {
      onMessage(e as MessageEvent);
      // A status change keeps the count equal, so lists always refresh on a push.
      window.dispatchEvent(new CustomEvent(ENQUIRY_EVENT, { detail: { count: last, previous: last } }));
    });
    const poll = setInterval(async () => {
      try {
        const r = await fetch("/api/admin/enquiries?status=new&page=1", { cache: "no-store" });
        const j = await r.json();
        if (j?.success) apply(j.data.total);
      } catch {}
    }, 30_000);
    return () => { source.close(); clearInterval(poll); };
  }, []);
  return count;
}
