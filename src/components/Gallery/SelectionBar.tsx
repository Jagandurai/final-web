"use client";

import { useEffect, useRef, useState } from "react";
import { BookImage, CheckCheck, Heart, ListChecks, MoreHorizontal, X } from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import ShareActions from "@/src/components/Share/ShareActions";
import type { ShareTarget } from "@/src/lib/sharing";
import { thumb } from "@/src/lib/shared";
import styles from "./SelectionBar.module.scss";

type Props = {
  count: number;
  previews: string[];
  loaded: number;
  total: number;
  /** What Share, Copy link and WhatsApp send: one public collection link for the selection. */
  shareTarget: ShareTarget;
  onSelectVisible: () => void;
  onSelectAll: () => void;
  onLookbook: () => void;
  onClear: () => void;
  onEnquire: () => void;
};

/** A compact dock for the photographs a visitor has ticked. */
export default function SelectionBar(p: Props) {
  const [more, setMore] = useState(false);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!more) return;
    const away = (e: MouseEvent) => !menu.current?.contains(e.target as Node) && setMore(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMore(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [more]);

  const item = (icon: React.ReactNode, label: string, run: () => void) => (
    <button type="button" role="menuitem" onClick={() => { run(); setMore(false); }}>
      {icon} {label}
    </button>
  );

  return (
    <div role="toolbar" aria-label="Selected looks" className={styles.bar}>
      <div className={styles.dock}>
        <div className={styles.who}>
          <div className={styles.stack} aria-hidden="true">
            {p.previews.slice(0, 3).map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={src} src={thumb(src, 120)} alt="" style={{ zIndex: 3 - i }} />
            ))}
            {p.previews.length === 0 && <span className={styles.ph}><Heart size={16} /></span>}
          </div>
          <span className={styles.count}>
            <b>{p.count}</b>
            <small>selected</small>
          </span>
        </div>

        <span className={styles.sep} aria-hidden="true" />

        <ShareActions variant="dock" target={p.shareTarget} className={styles.sharing} />

        <span className={styles.sep} aria-hidden="true" />

        <div className={styles.actions}>
          <button type="button" className={`${styles.act} ${styles.enquire}`} onClick={p.onEnquire} title="Send an enquiry to the salon on WhatsApp" aria-label="Enquire with the salon on WhatsApp">
            <FaWhatsapp size={20} /> <span>Enquire</span>
          </button>
          <button type="button" className={`${styles.act} ${styles.book}`} onClick={p.onLookbook} title="Add to Lookbook" aria-label="Add selected images to Lookbook">
            <BookImage size={18} /> <span>Add to Lookbook</span>
          </button>
        </div>

        <span className={styles.sep} aria-hidden="true" />

        <div className={styles.ends}>
          <div className={styles.moreWrap} ref={menu}>
            <button type="button" className={styles.round} aria-haspopup="menu" aria-expanded={more} onClick={() => setMore(!more)} aria-label="More actions">
              <MoreHorizontal size={20} />
            </button>
            {more && (
              <div role="menu" className={styles.menu}>
                {item(<CheckCheck size={16} />, `Select visible (${p.loaded})`, p.onSelectVisible)}
                {p.total > p.loaded && item(<ListChecks size={16} />, `Select all ${Math.min(p.total, 200)}`, p.onSelectAll)}
              </div>
            )}
          </div>
          <button type="button" className={`${styles.round} ${styles.x}`} onClick={p.onClear} aria-label="Clear selection">
            <X size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
