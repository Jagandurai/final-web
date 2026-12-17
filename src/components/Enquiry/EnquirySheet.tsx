"use client";

import DateInput from "@/src/components/DateInput";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, CalendarDays, MessageSquareText, Send, User, X } from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import { useSettings } from "@/src/context/SettingsContext";
import { buildEnquiry, type EnquiryContext, type EnquiryForm } from "@/src/lib/enquiry";
import { businessToday, niceDate, refCode, thumb, track, whatsappLink } from "@/src/lib/shared";
import { createShareLink } from "./share";
import styles from "./EnquirySheet.module.scss";

export type EnquiryRequest = EnquiryContext & {
  template: string;
  /** Selected photographs; a collection link is created for them. */
  imageIds?: string[];
  /** Photograph URLs to show in the sheet (a preview only; the message uses imageIds). */
  images?: string[];
  /** yyyy-mm-dd, to prefill the date field. */
  date?: string;
  event?: string;
};

export default function EnquirySheet({ request, onClose }: { request: EnquiryRequest; onClose: () => void }) {
  const { business } = useSettings();
  const [form, setForm] = useState<EnquiryForm>({ date: request.date ?? "" });
  const [link, setLink] = useState(request.collectionUrl ?? "");
  const [missing, setMissing] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const [waiting, setWaiting] = useState(Boolean(request.imageIds?.length && !request.collectionUrl));

  useEffect(() => {
    if (!request.imageIds?.length || request.collectionUrl) return;
    let current = true;
    createShareLink(request.imageIds)
      .then(({ url }) => current && setLink(url))
      .catch(() => {})
      .finally(() => current && setWaiting(false));
    return () => {
      current = false;
    };
  }, [request]);

  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);

  const ids = request.imageIds ?? [];
  let message = buildEnquiry(
    request.template,
    { ...request, collectionUrl: link, count: request.count ?? (ids.length || undefined) },
    { ...form, date: form.date ? niceDate(form.date) : "" },
  );
  // Reference codes let the owner identify photographs even without the link.
  if (ids.length) message += `\nRef: ${ids.slice(0, 20).map(refCode).join(", ")}`;

  const set = (key: keyof EnquiryForm) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const shots = [...new Set(request.images ?? [])].slice(0, 3);
  const shown = ids.length || shots.length;
  const topic = request.service || request.category;

  return createPortal(
    <div className={styles.backdrop} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="WhatsApp enquiry" onClick={(e) => e.stopPropagation()} className={styles.sheet}>
        <header className={styles.bar}>
          <span className={styles.avatar}><FaWhatsapp size={18} /></span>
          <span className={styles.who}>
            <strong>Lovely Looks</strong>
            <small><i /> online · replies quickly</small>
          </span>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </header>

        <div className={styles.chat}>
          <div className={`${styles.bubble} ${styles.them}`}>
            Hi! 👋 Tell us what you have in mind.
            <time>Only your name is required</time>
          </div>

          {(shots.length > 0 || shown > 0 || topic) && (
            <div className={`${styles.bubble} ${styles.me}`}>
              {shots.length > 0 && (
                <div className={styles.stack} aria-hidden="true">
                  {shots.map((src, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={src} src={thumb(src, 160)} alt="" style={{ transform: `rotate(${(i - (shots.length - 1) / 2) * 9}deg)`, zIndex: i === 1 ? 2 : 1 }} />
                  ))}
                </div>
              )}
              <span>
                {shown > 0 ? (shown === 1 ? "I like this look" : `I like these ${shown} looks`) : `I am interested in ${topic}`}
                {shown > 0 && topic ? ` · ${topic}` : ""}
              </span>
              <time>✓✓</time>
            </div>
          )}
        </div>

        <div className={styles.composer}>
          <div className={styles.two}>
            <div className={styles.group}>
              <label htmlFor="enq-name" className={styles.label}>Your name <b aria-hidden="true">*</b></label>
              <div className={`${styles.field} ${missing ? styles.bad : ""}`}>
                <User size={15} aria-hidden="true" />
                <input
                  id="enq-name"
                  ref={nameRef}
                  placeholder="Enter your name"
                  maxLength={60}
                  required
                  aria-required="true"
                  aria-invalid={missing}
                  autoComplete="name"
                  value={form.name ?? ""}
                  onChange={(e) => {
                    set("name")(e);
                    if (e.target.value.trim()) setMissing(false);
                  }}
                />
              </div>
            </div>
            <div className={styles.group}>
              <label htmlFor="enq-date" className={styles.label}>Event date</label>
              <div className={styles.field}>
                <CalendarDays size={15} aria-hidden="true" />
                <DateInput id="enq-date"  min={businessToday()} value={form.date ?? ""} onChange={set("date")} />
              </div>
            </div>
          </div>
          {missing && (
            <p className={styles.error} role="alert">
              <AlertCircle size={15} /> Please tell us your name so we can greet you.
            </p>
          )}

          <div className={styles.group}>
            <label htmlFor="enq-notes" className={styles.label}>
              Message <span>optional</span>
              <em>{(form.notes ?? "").length}/500</em>
            </label>
            <div className={`${styles.field} ${styles.area}`}>
              <MessageSquareText size={15} aria-hidden="true" />
              <textarea id="enq-notes" placeholder="Tell us about your event, timing or ideas…" rows={2} maxLength={500} value={form.notes ?? ""} onChange={set("notes")} />
            </div>
          </div>

          {waiting ? (
            <p className={styles.wait} role="status"><i /> Getting things ready…</p>
          ) : (
            <a
              className={styles.send}
              href={whatsappLink(message, business.whatsapp)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                if (!form.name?.trim()) {
                  e.preventDefault();
                  setMissing(true);
                  nameRef.current?.focus();
                  return;
                }
                track("whatsapp_click");
                if (request.event) track(request.event);
                onClose();
              }}
            >
              <FaWhatsapp size={20} /> Send on WhatsApp <Send size={16} />
            </a>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
