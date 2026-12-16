"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "react-toastify";
import { ArrowDown, ArrowLeft, ArrowUp, Check, ImageUp, Link2, Pencil, Plus, Send, Trash2, X } from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import Lightbox from "@/src/components/Gallery/Lightbox";
import PreviewActions from "@/src/components/Gallery/PreviewActions";
import ShareActions from "@/src/components/Share/ShareActions";
import EnquirySheet, { type EnquiryRequest } from "@/src/components/Enquiry/EnquirySheet";
import { useImages } from "@/src/components/Lookbook/useImages";
import { useLookbook } from "@/src/context/LookbookContext";
import { useSettings } from "@/src/context/SettingsContext";
import { copyToClipboard, shareMessage, type ShareTarget } from "@/src/lib/sharing";
import { refCode, thumb, whatsappLink } from "@/src/lib/shared";
import styles from "../Lookbook.module.scss";

export default function LookbookDetail({ id }: { id: string }) {
  const lookbook = useLookbook();
  const settings = useSettings();
  const router = useRouter();
  const editing = useSearchParams().get("edit") === "1";
  const book = lookbook.get(id);
  const { byId, loading } = useImages(book ? book.imageIds : null);
  const [edit, setEdit] = useState(editing);
  const [form, setForm] = useState({ name: "", description: "" });
  const [chosen, setChosen] = useState<string[]>([]);
  const [preview, setPreview] = useState<number | null>(null);
  const [enquiry, setEnquiry] = useState<EnquiryRequest | null>(null);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (book) setForm({ name: book.name, description: book.description });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book?.id]);

  if (lookbook.books === null) return <main className={styles.page}><div className={styles.wrap}><div className={styles.skeleton} /></div></main>;
  if (!book) {
    return (
      <main className={styles.page}><div className={styles.wrap}>
        <div className={styles.empty}><h2>Lookbook not found</h2><p>It may have been deleted, or it belongs to another account.</p><Link href="/lookbook" className={styles.cta}>My Lookbooks</Link></div>
      </div></main>
    );
  }

  // Photographs that were unpublished or deleted drop out of view without breaking the Lookbook.
  const images = book.imageIds.flatMap((i) => byId.get(i) ?? []);
  const cover = byId.get(book.coverId ?? "") ?? images[0];
  const move = (index: number, by: number) => {
    const ids = [...book.imageIds];
    const a = ids.indexOf(images[index].id);
    const b = ids.indexOf(images[index + by]?.id);
    if (a < 0 || b < 0) return;
    [ids[a], ids[b]] = [ids[b], ids[a]];
    lookbook.update(id, { imageIds: ids });
  };
  const removeIds = async (ids: string[]) => {
    if (await lookbook.update(id, { imageIds: book.imageIds.filter((i) => !ids.includes(i)) })) setChosen([]);
  };
  const saveDetails = async () => {
    if (await lookbook.update(id, form)) {
      setEdit(false);
      toast.success("Lookbook saved");
    }
  };
  const target: ShareTarget = {
    kind: "lookbook",
    title: book.name,
    name: book.name,
    count: book.imageIds.length,
    images: images.slice(0, 3).map((i) => i.image_url),
    resolveUrl: () => lookbook.link(id),
  };
  const copy = async () => {
    try {
      if (await copyToClipboard((await lookbook.link(id)).url)) toast.success("Link copied successfully");
    } catch (error) {
      toast.error((error as Error).message);
    }
  };
  const whatsapp = async () => {
    const tab = window.open("", "_blank");
    try {
      const { url } = await lookbook.link(id);
      const text = shareMessage(target, url, settings.messages, settings.business.name);
      if (tab) { tab.opener = null; tab.location.href = whatsappLink(text); }
    } catch (error) {
      tab?.close();
      toast.error((error as Error).message);
    }
  };
  // The salon enquiry carries the Lookbook's own public link, and only opens WhatsApp after the customer confirms.
  const sendToSalon = async () => {
    try {
      const { url } = await lookbook.link(id);
      setEnquiry({ template: settings.messages.lookbook, collectionUrl: url, images: images.slice(0, 3).map((i) => i.image_url), count: book.imageIds.length, event: "lookbook_enquiry" });
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <main className={styles.page}>
      <section className={styles.band}>
        <div className={styles.bandInner}>
          <Link href="/lookbook" className={styles.back}><ArrowLeft size={16} /> My Lookbooks</Link>
          <div className={styles.row}>
            <header className={styles.head}>
              <span className={styles.kicker}>Lookbook</span>
              {edit ? (
                <div className={styles.inline}>
                  <input value={form.name} maxLength={80} aria-label="Lookbook name" onChange={(e) => setForm({ ...form, name: e.target.value })} />
                  <textarea value={form.description} maxLength={300} rows={2} placeholder="Description (optional)" aria-label="Description" onChange={(e) => setForm({ ...form, description: e.target.value })} />
                  <div className={styles.formActions}><button type="button" className={styles.ghostBtnLight} onClick={() => setEdit(false)}>Cancel</button><button type="button" className={styles.cta} onClick={saveDetails}>Save</button></div>
                </div>
              ) : (
                <>
                  <h1>{book.name}</h1>
                  {book.description && <p className={styles.desc}>{book.description}</p>}
                  <p className={styles.count}><b>{book.imageIds.length}</b> photograph{book.imageIds.length === 1 ? "" : "s"}</p>
                </>
              )}
            </header>
            <div className={styles.actions} role="toolbar" aria-label="Lookbook actions">
              {!edit && <button type="button" className={styles.act} onClick={() => setEdit(true)}><Pencil size={16} /> Rename</button>}
              <Link href="/gallery" className={styles.act}><Plus size={16} /> Add Photos</Link>
              {images.length > 0 && (
                <>
                  <ShareActions variant="dark" target={target} />
                  <button type="button" className={`${styles.act} ${styles.book}`} onClick={sendToSalon}><Send size={16} /> Send to Lovely Looks</button>
                </>
              )}
            </div>
          </div>
          {book.shareEnabled && (
            <p className={styles.shared}>Shared link is on. <button type="button" className={styles.linkBtnLight} onClick={() => lookbook.revoke(id)}>Turn off link</button></p>
          )}
        </div>
      </section>

      <div className={styles.wrap}>
        {lookbook.guest && <p className={styles.guestNote}>Saved in this browser only. Sign in to keep this Lookbook on all your devices.</p>}
        {chosen.length > 0 && (
          <div className={styles.bulk} role="toolbar" aria-label="Selected photographs">
            <b>{chosen.length} selected</b>
            <button type="button" onClick={() => removeIds(chosen)}><Trash2 size={15} /> Remove from this Lookbook</button>
            <button type="button" onClick={() => setChosen([])}>Clear</button>
          </div>
        )}
        {loading && book.imageIds.length > 0 ? (
          <div className={styles.grid} aria-busy="true">{Array.from({ length: 4 }, (_, i) => <div key={i} className={styles.skeleton} />)}</div>
        ) : !images.length ? (
          <div className={styles.empty}>
            <h2>This Lookbook is empty</h2>
            <p>Use the Lookbook icon on any photograph in the gallery to add it here.</p>
            <Link href="/gallery" className={styles.cta}>Explore the gallery</Link>
          </div>
        ) : (
          <div className={styles.grid}>
            {images.map((image, index) => (
              <article key={image.id} className={styles.card}>
                <button type="button" className={styles.photo} onClick={() => setPreview(index)} aria-label={`Open look ${refCode(image.id)}`}>
                  <img src={thumb(image.image_url, 700)} alt={image.alt || image.title || `Look ${refCode(image.id)}`} loading="lazy" />
                  <span className={styles.shade} />
                  <span className={styles.name}>{image.title || refCode(image.id)}</span>
                </button>
                {cover?.id === image.id && <span className={styles.coverTag}>Cover</span>}
                <button type="button" className={`${styles.tickBtn} ${chosen.includes(image.id) ? styles.tickOn : ""}`} aria-pressed={chosen.includes(image.id)} aria-label={`Select look ${refCode(image.id)}`} onClick={() => setChosen((c) => (c.includes(image.id) ? c.filter((i) => i !== image.id) : [...c, image.id]))}><Check size={15} /></button>
                <div className={styles.tools}>
                  <button type="button" disabled={index === 0} onClick={() => move(index, -1)} aria-label="Move earlier" title="Move earlier"><ArrowUp size={18} strokeWidth={2.8} /></button>
                  <button type="button" disabled={index === images.length - 1} onClick={() => move(index, 1)} aria-label="Move later" title="Move later"><ArrowDown size={18} strokeWidth={2.8} /></button>
                  <button type="button" disabled={cover?.id === image.id} onClick={() => lookbook.update(id, { coverId: image.id })} aria-label="Use as cover" title="Change Cover"><ImageUp size={18} strokeWidth={2.4} /></button>
                  <button type="button" onClick={() => removeIds([image.id])} aria-label="Remove from this Lookbook" title="Remove from this Lookbook"><Trash2 size={18} strokeWidth={2.4} /></button>
                </div>
              </article>
            ))}
          </div>
        )}
        <div className={styles.foot}>
          {confirm ? (
            <>
              <span>Delete this Lookbook? Favourites and gallery photographs stay untouched.</span>
              <button type="button" className={`${styles.clear} ${styles.sure}`} onClick={async () => { if (await lookbook.remove(id)) { toast.success("Lookbook deleted"); router.push("/lookbook"); } }}>Yes, delete</button>
              <button type="button" className={styles.linkBtn} onClick={() => setConfirm(false)}>Cancel</button>
            </>
          ) : (
            <button type="button" className={styles.clear} onClick={() => setConfirm(true)}><Trash2 size={15} /> Delete Lookbook</button>
          )}
        </div>
      </div>

      {preview !== null && images[preview] && (
        <Lightbox images={images} index={preview} onIndex={setPreview} onClose={() => setPreview(null)} protect={!settings.gallery.allowDownload} actions={(image) => <PreviewActions image={image} selected={chosen.includes(image.id)} onSelect={() => setChosen((c) => (c.includes(image.id) ? c.filter((i) => i !== image.id) : [...c, image.id]))} />} />
      )}
      {enquiry && <EnquirySheet request={enquiry} onClose={() => setEnquiry(null)} />}
    </main>
  );
}
