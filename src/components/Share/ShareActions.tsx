"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Link2, Loader2, Share2 } from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import type { ShareAction, ShareTarget } from "@/src/lib/sharing";
import { useShare } from "./useShare";
import styles from "./ShareActions.module.scss";

type Variant = "light" | "dark" | "round" | "lightbox" | "dock";

/**
 * Share, Copy Link and WhatsApp for anything that can be sent to a friend.
 * `light` / `dark` are labelled buttons for a page; `round`, `lightbox` and `dock` are icons for tight spaces.
 */
export default function ShareActions({
  target,
  variant = "light",
  labels,
  onAction,
  className = "",
}: {
  target: ShareTarget;
  variant?: Variant;
  /** Words next to the icons. Defaults to on for the page variants. */
  labels?: boolean;
  /** Called after the visitor uses an action (for extra counting). */
  onAction?: (action: ShareAction) => void;
  className?: string;
}) {
  const share = useShare();
  const [active, setActive] = useState<ShareAction | null>(null);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const withLabels = labels ?? (variant === "light" || variant === "dark");

  useEffect(() => () => clearTimeout(timer.current), []);

  const go = async (action: ShareAction) => {
    if (active) return;
    setActive(action);
    const ok = await share.run(action, target);
    setActive(null);
    if (ok) onAction?.(action);
    if (ok && action === "copy") {
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1800);
    }
  };

  const icon = (action: ShareAction, node: React.ReactNode) =>
    active === action ? <Loader2 size={18} className={styles.spin} /> : node;

  const button = (action: ShareAction, label: string, title: string, node: React.ReactNode) => (
    <button
      type="button"
      className={`${styles.btn} ${styles[action]}`}
      title={title}
      aria-label={title}
      aria-busy={active === action}
      disabled={active !== null}
      onClick={(e) => {
        e.stopPropagation(); // never opens the photograph underneath
        go(action);
      }}
    >
      {icon(action, node)}
      {withLabels && <span>{label}</span>}
    </button>
  );

  return (
    <div className={`${styles.row} ${styles[variant]} ${className}`} role="group" aria-label="Share">
      {button("share", "Share", `Share ${target.title || "this"}`, <Share2 size={18} />)}
      {button("copy", copied ? "Copied" : "Copy link", copied ? "Link copied" : "Copy link", copied ? <Check size={18} /> : <Link2 size={18} />)}
      {button("whatsapp", "WhatsApp", "Share on WhatsApp", <FaWhatsapp size={20} />)}
      {share.sheet}
    </div>
  );
}
