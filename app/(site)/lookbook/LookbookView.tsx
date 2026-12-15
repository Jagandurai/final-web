"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import { ArrowLeft, BookImage, Copy, Eye, MoreHorizontal, Pencil, Plus, Share2, Trash2 } from "lucide-react";
import { useLookbook, type Lookbook } from "@/src/context/LookbookContext";
import { useImages } from "@/src/components/Lookbook/useImages";
import { thumb } from "@/src/lib/shared";
import { copyToClipboard } from "@/src/lib/sharing";
import styles from "./Lookbook.module.scss";

export const updated = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** The cover: the chosen one, else the first photograph that is still published. */
export const coverOf = (book: Lookbook, byId: Map<string, { image_url: string }>) =>
  byId.get(book.coverId ?? "")?.image_url ?? book.imageIds.map((id) => byId.get(id)?.image_url).find(Boolean) ?? "";

function Menu({ book, onDelete }: { book: Lookbook; onDelete: () => void }) {
  const lookbook = useLookbook();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  return (
    <div className={styles.menuWrap} ref={ref}>
      <button type="button" className={styles.round} aria-haspopup="menu" aria-expanded={open} aria-label={`More options for ${book.name}`} onClick={() => setOpen(!open)}>
        <MoreHorizontal size={18} />
      </button>
      {open && (
        <div role="menu" className={styles.menu}>
          <button type="button" role="menuitem" onClick={async () => { setOpen(false); const copy = await lookbook.duplicate(book.id); if (copy) { toast.success("Lookbook duplicated"); router.push(`/lookbook/${copy.id}`); } }}><Copy size={15} /> Duplicate</button>
          <button type="button" role="menuitem" className={styles.danger} onClick={() => { setOpen(false); onDelete(); }}><Trash2 size={15} /> Delete</button>
        </div>
      )}
    </div>
  );
}

export default function LookbookView() {
  const lookbook = useLookbook();
  const router = useRouter();
  const books = lookbook.books;
  const { byId } = useImages(books ? [...new Set(books.flatMap((b) => [b.coverId ?? "", ...b.imageIds.slice(0, 6)]).filter(Boolean))] : null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: "", description: "" });
  const [removing, setRemoving] = useState<Lookbook | null>(null);

  const create = async () => {
    const book = await lookbook.create(form);
    if (book) router.push(`/lookbook/${book.id}`);
  };
  const share = async (book: Lookbook) => {
    try {
      const { url } = await lookbook.link(book.id);
      if (await copyToClipboard(url)) toast.success("Link copied successfully");
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <main className={styles.page}>
      <section className={styles.band}>
        <div className={styles.bandInner}>
          <Link href="/gallery" className={styles.back}><ArrowLeft size={16} /> Back to gallery</Link>
          <div className={styles.row}>
            <header className={styles.head}>
              <span className={styles.kicker}>Your personal collections</span>
              <h1>My <em>Lookbooks</em></h1>
              {books && books.length > 0 && <p className={styles.count}><BookImage size={15} /> <b>{books.length}</b> Lookbook{books.length > 1 ? "s" : ""}</p>}
            </header>
            <div className={styles.actions}>
              <Link href="/favourites" className={styles.act}>Favourites</Link>
              <button type="button" className={`${styles.act} ${styles.book}`} onClick={() => setCreating(true)}><Plus size={17} /> Create New Lookbook</button>
            </div>
          </div>
        </div>
      </section>

      <div className={styles.wrap}>
        {lookbook.guest && books !== null && (
          <p className={styles.guestNote}>Your Lookbooks are saved in this browser only. Sign in to keep them on all your devices; the ones you made here will be merged into your account.</p>
        )}
        {creating && (
          <form className={styles.form} onSubmit={(e) => { e.preventDefault(); create(); }}>
            <h2 className={styles.formTitle}>Name your new Lookbook</h2>
            <input autoFocus required maxLength={80} placeholder="Lookbook name, e.g. My Wedding Looks" aria-label="Lookbook name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <textarea maxLength={300} rows={2} placeholder="Description (optional)" aria-label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <div className={styles.formActions}><button type="button" className={styles.ghostBtn} onClick={() => setCreating(false)}>Cancel</button><button type="submit" className={styles.cta}>Create Lookbook</button></div>
          </form>
        )}
        {books === null ? (
          <div className={styles.grid} aria-busy="true">{Array.from({ length: 4 }, (_, i) => <div key={i} className={styles.skeleton} />)}</div>
        ) : !books.length && !creating ? (
          <div className={styles.empty}>
            <span className={styles.heart}><BookImage size={34} /></span>
            <h2>No Lookbooks yet</h2>
            <p>Create a Lookbook for your wedding, engagement or party looks, then add photographs from the gallery using the Lookbook icon.</p>
            <button type="button" className={styles.cta} onClick={() => setCreating(true)}>Create New Lookbook</button>
          </div>
        ) : (
          <div className={styles.grid}>
            {books.map((book) => {
              const cover = coverOf(book, byId);
              return (
                <article key={book.id} className={styles.bookCard}>
                  <Link href={`/lookbook/${book.id}`} className={styles.photo} aria-label={`View ${book.name}`}>
                    {cover ? <img src={thumb(cover, 600)} alt="" loading="lazy" /> : <span className={styles.noCover}><BookImage size={36} /></span>}
                    <span className={styles.shade} />
                  </Link>
                  <div className={styles.bookInfo}>
                    <h3>{book.name}</h3>
                    <small>{book.imageIds.length} photograph{book.imageIds.length === 1 ? "" : "s"} · Updated {updated(book.updatedAt)}</small>
                    <div className={styles.bookActions}>
                      <Link href={`/lookbook/${book.id}`} className={styles.round} aria-label="View" title="View"><Eye size={17} /></Link>
                      <Link href={`/lookbook/${book.id}?edit=1`} className={styles.round} aria-label="Edit" title="Edit"><Pencil size={16} /></Link>
                      <button type="button" className={styles.round} aria-label="Share" title="Share (copies link)" onClick={() => share(book)}><Share2 size={16} /></button>
                      <Menu book={book} onDelete={() => setRemoving(book)} />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {removing && (
        <div className={styles.confirmBack} onClick={() => setRemoving(null)}>
          <div role="alertdialog" aria-modal="true" className={styles.confirm} onClick={(e) => e.stopPropagation()}>
            <h3>Delete “{removing.name}”?</h3>
            <p>Only this Lookbook is deleted. Your Favourites, other Lookbooks and the gallery photographs are not affected.{removing.shareEnabled && " Its shared link will stop working."}</p>
            <div>
              <button type="button" className={styles.linkBtn} onClick={() => setRemoving(null)}>Cancel</button>
              <button type="button" className={styles.danger2} onClick={async () => { const b = removing; setRemoving(null); if (await lookbook.remove(b.id)) toast.success("Lookbook deleted"); }}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
