"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { BookImage, Check, Plus, X } from "lucide-react";
import { toast } from "react-toastify";
import { useLookbook } from "@/src/context/LookbookContext";
import { thumb } from "@/src/lib/shared";
import styles from "./Lookbook.module.scss";

type Props = { imageIds: string[]; previews?: string[]; onClose: () => void };

/**
 * "Add to Lookbook": tick the Lookbooks the photograph(s) should be in. Nothing changes until Save.
 * With several photographs a Lookbook shows a dash when only some of them are in it; leaving that alone
 * keeps things as they are, ticking adds the rest, unticking removes them.
 */
export default function LookbookPicker({ imageIds, previews = [], onClose }: Props) {
  const lookbook = useLookbook();
  const books = lookbook.books;
  const [state, setState] = useState<Record<string, boolean>>({});
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [photos, setPhotos] = useState<string[]>(previews);

  // How many of the chosen photographs each Lookbook already holds.
  const held = (id: string) => lookbook.get(id)?.imageIds.filter((i) => imageIds.includes(i)).length ?? 0;
  const initial = (id: string) => (held(id) === imageIds.length ? true : held(id) === 0 ? false : null);

  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);

  // A single photograph without a known preview: look it up.
  useEffect(() => {
    if (photos.length || !imageIds.length) return;
    let current = true;
    fetch(`/api/gallery?ids=${imageIds.slice(0, 3)}&limit=3`)
      .then((r) => r.json())
      .then((b) => current && setPhotos((b.data ?? []).map((i: { image_url: string }) => i.image_url)))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [photos.length, imageIds]);

  useEffect(() => {
    if (books && !books.length) setCreating(true);
  }, [books]);

  const checked = (id: string) => state[id] ?? initial(id);
  const toggle = (id: string) => setState((s) => ({ ...s, [id]: checked(id) !== true }));

  const save = async () => {
    setBusy(true);
    const add: string[] = [];
    const remove: string[] = [];
    for (const book of books ?? []) {
      const was = initial(book.id);
      const now = checked(book.id);
      if (now === true && was !== true) add.push(book.id);
      if (now === false && was !== false) remove.push(book.id);
    }
    let created = null;
    if (creating && name.trim()) {
      created = await lookbook.create({ name }, imageIds);
      if (!created) return setBusy(false);
    }
    if (add.length || remove.length) {
      if (!(await lookbook.apply(imageIds, add, remove))) return setBusy(false);
    }
    setBusy(false);
    if (created || add.length || remove.length) {
      toast.success(created ? `Saved to ${created.name}` : add.length ? "Lookbook updated" : "Removed from Lookbook", { toastId: "lookbook-saved" });
    }
    onClose();
  };

  const shots = [...new Set(photos)].slice(0, 3);
  const many = imageIds.length > 1;

  return createPortal(
    <div className={styles.backdrop} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Add to Lookbook" className={styles.dialog} onClick={(e) => e.stopPropagation()}>
        <header className={styles.dhead}>
          <span className={styles.stack} aria-hidden="true">
            {shots.length ? shots.map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={src} src={thumb(src, 120)} alt="" style={{ zIndex: 3 - i, transform: `translateX(${i * 14}px)` }} />
            )) : <BookImage size={22} />}
          </span>
          <div>
            <h2>Add to Lookbook</h2>
            <small>{many ? `${imageIds.length} photographs selected` : "1 photograph"}</small>
          </div>
          <button type="button" className={styles.x} onClick={onClose} aria-label="Cancel"><X size={18} /></button>
        </header>

        <div className={styles.dbody}>
          {books === null ? (
            <p className={styles.note}>Loading your Lookbooks…</p>
          ) : (
            <>
              {books.length === 0 && <p className={styles.note}>Create your first Lookbook to start collecting looks.</p>}
              <ul className={styles.list}>
                {books.map((book) => {
                  const on = checked(book.id);
                  return (
                    <li key={book.id}>
                      <label className={`${styles.option} ${on ? styles.on : ""}`}>
                        <input
                          type="checkbox"
                          checked={on === true}
                          ref={(el) => { if (el) el.indeterminate = on === null; }}
                          onChange={() => toggle(book.id)}
                        />
                        <span className={styles.box} aria-hidden="true">{on === true ? <Check size={14} /> : on === null ? "–" : null}</span>
                        <span className={styles.label}>
                          <b>{book.name}</b>
                          <small>{book.imageIds.length} photograph{book.imageIds.length === 1 ? "" : "s"}</small>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              {creating ? (
                <div className={styles.create}>
                  <input
                    autoFocus
                    value={name}
                    maxLength={80}
                    placeholder="Lookbook name, e.g. My Wedding Looks"
                    aria-label="New Lookbook name"
                    onChange={(e) => setName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && name.trim() && save()}
                  />
                  {(books?.length ?? 0) > 0 && <button type="button" onClick={() => { setCreating(false); setName(""); }} aria-label="Cancel new Lookbook"><X size={15} /></button>}
                </div>
              ) : (
                <button type="button" className={styles.new} onClick={() => setCreating(true)} disabled={(books?.length ?? 0) >= 50}>
                  <Plus size={16} /> Create New Lookbook
                </button>
              )}
              {lookbook.guest && (
                <p className={styles.hint}>Saved in this browser only. <Link href="/lookbook" onClick={onClose}>Sign in to keep them on all your devices.</Link></p>
              )}
            </>
          )}
        </div>

        <footer className={styles.dfoot}>
          <button type="button" className={styles.ghost} onClick={onClose}>Cancel</button>
          <button type="button" className={styles.save} onClick={save} disabled={busy || books === null || (creating && books?.length === 0 && !name.trim())}>
            {busy ? "Saving…" : "Save"}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
