"use client";

import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Check, Heart } from "lucide-react";
import styles from "@/src/components/Gallery/BodyImage.module.scss";
import ShareActions from "@/src/components/Share/ShareActions";
import Lightbox from "@/src/components/Gallery/Lightbox";
import { useSettings } from "@/src/context/SettingsContext";
import { publicUrl } from "@/src/lib/sharing";
import { fillTemplate, refCode, thumb, track, whatsappLink, type GalleryImage } from "@/src/lib/shared";

/** Recipient view: shortlist with hearts (kept on this device) and send back. No account needed. */
export default function CollectionView({ token, name, description = "", images }: { token: string; name: string; description?: string; images: GalleryImage[] }) {
  const { business, gallery, messages } = useSettings();
  const [shortlist, setShortlist] = useState<string[]>([]);
  const [preview, setPreview] = useState<number | null>(null);
  const storage = `shortlist:${token}`;

  useEffect(() => {
    track("collection_view", token);
    try {
      const saved: string[] = JSON.parse(localStorage.getItem(storage) ?? "[]");
      setShortlist(saved.filter((id) => images.some((i) => i.id === id)));
    } catch {}
  }, [token, storage, images]);

  const toggle = (id: string) => {
    const next = shortlist.includes(id) ? shortlist.filter((i) => i !== id) : [...shortlist, id];
    if (next.length > shortlist.length) track("shortlist", id);
    setShortlist(next);
    localStorage.setItem(storage, JSON.stringify(next));
  };

  const send = async () => {
    const tab = window.open("", "_blank");
    let link = window.location.href;
    try {
      const res = await fetch("/api/share", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ imageIds: shortlist }),
      });
      if (res.ok) link = `${window.location.origin}/collection/${(await res.json()).data.token}`;
    } catch {
      toast.info("Sending the reference codes only");
    }
    const url = whatsappLink(fillTemplate(`${messages.enquiry} ${shortlist.map(refCode).join(", ")}`, link), business.whatsapp);
    track("whatsapp_click");
    if (tab) tab.location.href = url;
    else window.location.href = url;
  };

  const heart = (id: string, size = 20) => (
    <Heart size={size} fill={shortlist.includes(id) ? "#e91e63" : "none"} color={shortlist.includes(id) ? "#e91e63" : "currentColor"} />
  );

  return (
    <div className={`${styles.galleryContainer} !pt-28 ${shortlist.length ? "!pb-32" : ""}`}>
      {name && <h1 className="mb-2 text-2xl font-extrabold text-[#4f235d]">{name}</h1>}
      {description && <p className="mb-6 max-w-2xl text-sm leading-7 text-[#5f5866]">{description}</p>}
      <div className="mb-5">
        <ShareActions variant="light" target={{ kind: "collection", title: name || "Looks from Lovely Looks", name, description, count: images.length, url: publicUrl(`/collection/${token}`), images: images.slice(0, 3).map((i) => i.image_url), ref: token }} />
      </div>
      <div className={`${styles.gallery} [--column-count:2] md:[--column-count:3] lg:[--column-count:4]`}>
        {images.map((image, index) => (
          <div className={styles.item} key={image.id}>
            <img
              src={thumb(image.image_url, 900)}
              alt={image.alt || image.title || `Look ${refCode(image.id)}`}
              loading="lazy"
              onClick={() => setPreview(index)}
              onContextMenu={gallery.allowDownload ? undefined : (e) => e.preventDefault()}
            />
            <button type="button" className={`${styles.favoriteButton} text-black`} onClick={() => toggle(image.id)} aria-pressed={shortlist.includes(image.id)} aria-label={`Shortlist look ${refCode(image.id)}`}>
              {heart(image.id)}
            </button>
          </div>
        ))}
      </div>

      {shortlist.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-[10000] border-t border-[#efd9f5] bg-white/95 px-3 py-3 backdrop-blur">
          <button type="button" onClick={send} className="mx-auto block w-full max-w-md rounded-full bg-[#25D366] py-3 text-sm font-semibold text-white">
            Send {shortlist.length} shortlisted look{shortlist.length > 1 ? "s" : ""} on WhatsApp
          </button>
        </div>
      )}

      {preview !== null && (
        <Lightbox
          images={images}
          index={preview}
          onIndex={setPreview}
          onClose={() => setPreview(null)}
          protect={!gallery.allowDownload}
          actions={(image) => (
            <button type="button" className={`${styles.iconButton} text-white`} onClick={() => toggle(image.id)} aria-label="Shortlist this look">
              {shortlist.includes(image.id) ? <Check size={22} /> : heart(image.id, 22)}
            </button>
          )}
        />
      )}
    </div>
  );
}
