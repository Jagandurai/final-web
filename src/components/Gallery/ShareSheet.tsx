"use client";

import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Check, Image as ImageIcon, Link2, MessageSquareText, X } from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import { thumb, whatsappLink } from "@/src/lib/shared";
import { copyToClipboard } from "@/src/lib/sharing";
import styles from "./ShareSheet.module.scss";

export type ShareRequest = {
  /** The public address being shared. */
  url: string;
  title: string;
  /** The full message, with the address in it. */
  text: string;
  /** Photographs that may also be shared as files on devices that support it. */
  images?: string[];
  /** Reports what the visitor chose, for counting. It does not mean anything was delivered. */
  onAction?: (action: "whatsapp" | "copy" | "message" | "image") => void;
};

export default function ShareSheet({ request, onClose }: { request: ShareRequest; onClose: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [copied, setCopied] = useState<"" | "copy" | "message">("");
  const previews = (request.images ?? []).slice(0, 3);

  // Files are fetched up front: sharing must follow the tap immediately.
  useEffect(() => {
    let current = true;
    const images = request.images ?? [];
    if (!images.length || images.length > 10 || typeof navigator === "undefined" || !navigator.canShare) return;
    Promise.all(
      images.map(async (url, i) => {
        const blob = await (await fetch(thumb(url, 1400).replace("f_auto", "f_jpg"))).blob();
        return new File([blob], `lovely-looks-${i + 1}.jpg`, { type: "image/jpeg" });
      }),
    )
      .then((list) => current && navigator.canShare({ files: list }) && setFiles(list))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [request]);

  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);

  const copy = async (what: "copy" | "message") => {
    const ok = await copyToClipboard(what === "copy" ? request.url : request.text);
    request.onAction?.(what);
    if (!ok) return;
    setCopied(what);
    toast.success(what === "copy" ? "Link copied successfully" : "Message copied", { toastId: "share-copy" });
    setTimeout(onClose, 700);
  };

  const sendFiles = async () => {
    try {
      await navigator.share({ files });
      request.onAction?.("image");
      onClose();
    } catch (error) {
      if ((error as Error).name !== "AbortError") toast.error("Could not share from this device");
    }
  };

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Share" onClick={(e) => e.stopPropagation()} className={styles.sheet}>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
        <span className={styles.grab} aria-hidden="true" />

        <header className={styles.head}>
          {previews.length > 0 && (
            <div className={styles.stack} aria-hidden="true">
              {previews.map((src, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={src} src={thumb(src, 160)} alt="" style={{ transform: `rotate(${(i - (previews.length - 1) / 2) * 9}deg)`, zIndex: i === 1 ? 2 : 1 }} />
              ))}
            </div>
          )}
          <span className={styles.kicker}>✦ Share ✦</span>
          <h3>{request.title}</h3>
        </header>

        <div className={styles.options}>
          <a
            className={`${styles.option} ${styles.wa}`}
            target="_blank"
            rel="noopener noreferrer"
            title="Share on WhatsApp"
            aria-label="Share on WhatsApp"
            href={whatsappLink(request.text)}
            onClick={() => {
              request.onAction?.("whatsapp");
              onClose();
            }}
          >
            <span className={styles.disc}><FaWhatsapp size={30} /></span>
            <span className={styles.label}>WhatsApp</span>
          </a>
          <button type="button" className={`${styles.option} ${styles.link}`} title="Copy link" aria-label="Copy link" onClick={() => copy("copy")}>
            <span className={styles.disc}>{copied === "copy" ? <Check size={28} /> : <Link2 size={28} />}</span>
            <span className={styles.label}>Copy</span>
          </button>
          <button type="button" className={`${styles.option} ${styles.msg}`} title="Copy message with link" aria-label="Copy message with link" onClick={() => copy("message")}>
            <span className={styles.disc}>{copied === "message" ? <Check size={28} /> : <MessageSquareText size={28} />}</span>
            <span className={styles.label}>Message</span>
          </button>
          {files.length > 0 && (
            <button
              type="button"
              className={`${styles.option} ${styles.photo}`}
              title={files.length === 1 ? "Send the photo" : `Send ${files.length} photos`}
              aria-label={files.length === 1 ? "Send the photo" : `Send ${files.length} photos`}
              onClick={sendFiles}
            >
              <span className={styles.disc}><ImageIcon size={28} /></span>
              <span className={styles.label}>Image</span>
            </button>
          )}
        </div>

        <button type="button" className={styles.cancel} onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}
