"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Sparkles, X } from "lucide-react";
import { track } from "@/src/lib/shared";

export type AssistantInfo = {
  enabled: boolean;
  buttonText: string;
  welcomeMessage: string;
  whatsappMessage: string;
  subtitle?: string;
  /** Minimise the panel automatically once a requested result has loaded. */
  autoMinimize?: boolean;
  /** Quick actions the owner switched off, comma separated. */
  hiddenActions?: string;
  blog?: boolean;
};

// Only the button ships with each page; the panel loads on first use.
const Panel = dynamic(() => import("./AssistantPanel"), { ssr: false });
const STORE = "ll_assistant_flow";
const CHAT = "ll_assistant_flow";
const HIDDEN = "ll_assistant_greeting";

export default function AssistantLauncher({ info }: { info: AssistantInfo }) {
  const [open, setOpen] = useState(false);
  // Kept mounted once used, so minimising keeps the conversation.
  const [used, setUsed] = useState(false);
  const [greeting, setGreeting] = useState(false);
  const [resume, setResume] = useState(false);

  useEffect(() => {
    try {
      setResume(sessionStorage.getItem(STORE) !== null || sessionStorage.getItem(CHAT) !== null);
      setGreeting(sessionStorage.getItem(HIDDEN) === null);
    } catch {}
  }, []);

  const dismiss = () => {
    setGreeting(false);
    try {
      sessionStorage.setItem(HIDDEN, "1");
    } catch {}
  };
  const launch = () => {
    if (!used) track("assistant_session");
    setUsed(true);
    setOpen(true);
    dismiss();
  };

  return (
    <>
      {!open && (
        <div className="fixed bottom-5 right-4 z-[900] flex max-w-[calc(100vw-2rem)] items-end gap-2 pb-[env(safe-area-inset-bottom)]">
          {greeting && !used && (
            <div className="relative hidden rounded-2xl rounded-br-sm bg-white py-2 pl-3 pr-8 text-sm font-medium text-[#4f235d] shadow-lg motion-safe:animate-[fadeUp_.3s_ease-out] min-[420px]:block">
              {info.buttonText}
              <button type="button" onClick={dismiss} aria-label="Dismiss greeting" className="absolute right-1.5 top-1.5 rounded-full p-0.5 text-[#6a6270] hover:bg-[#f1e2f6]">
                <X size={14} />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={launch}
            aria-label={info.buttonText}
            title={resume ? "Resume your conversation" : undefined}
            className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#7b1fa2,#d81b60)] text-white shadow-lg transition motion-safe:hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7b1fa2]"
          >
            <Sparkles size={22} aria-hidden="true" />
            {resume && <span className="absolute right-0.5 top-0.5 h-3 w-3 rounded-full border-2 border-white bg-[#25D366]" aria-hidden="true" />}
          </button>
        </div>
      )}
      {used && <Panel info={info} open={open} onMinimise={() => setOpen(false)} onClose={() => { setOpen(false); setUsed(false); setResume(false); }} />}
    </>
  );
}
