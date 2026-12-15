"use client";

import { useEffect, useState } from "react";
import { Heart } from "lucide-react";
import BeforeAfter from "@/src/components/Gallery/BeforeAfter";
import Lightbox from "@/src/components/Gallery/Lightbox";
import ShareActions from "@/src/components/Share/ShareActions";
import EnquirySheet, { type EnquiryRequest } from "@/src/components/Enquiry/EnquirySheet";
import { useFavorites } from "@/src/context/FavoritesContext";
import { useLookbook } from "@/src/context/LookbookContext";
import LookbookButton from "@/src/components/Lookbook/LookbookButton";
import { useSettings } from "@/src/context/SettingsContext";
import { refCode, thumb, track } from "@/src/lib/shared";
import { publicUrl, type ShareTarget } from "@/src/lib/sharing";
import type { openAlbum } from "@/src/server/services/album.service";

type Album = NonNullable<Awaited<ReturnType<typeof openAlbum>>>;

const button = "rounded-full border border-[#ead3f1] bg-white px-5 py-3 text-sm font-semibold text-[#6d227f]";

export default function AlbumView({ album }: { album: Album }) {
  const settings = useSettings();
  const favorites = useFavorites();
  const lookbook = useLookbook();
  const [preview, setPreview] = useState<number | null>(null);
  const [enquiry, setEnquiry] = useState<EnquiryRequest | null>(null);
  const ids = album.images.map((i) => i.id);
  const link = () => publicUrl(`/gallery/album/${album.slug}`);
  const shareTarget: ShareTarget = { kind: "album", title: album.name, name: album.name, description: (album as { description?: string }).description, images: album.images.slice(0, 3).map((i) => i.image_url), url: link(), ref: (album as { id?: string }).id };

  useEffect(() => track("album_view"), []);

  return (
    <div className="mx-auto mt-6 max-w-5xl">
      <div className="mb-5 flex flex-wrap justify-center gap-2">
        <ShareActions variant="light" target={shareTarget} />
        <button type="button" className={button} onClick={() => lookbook.pick(ids, album.images.slice(0, 3).map((i) => i.image_url))}>Add all to Lookbook</button>
        <button type="button" className={`${button} !border-[#25D366] !bg-[#25D366] !text-white`} onClick={() => setEnquiry({ template: settings.messages.album, albumUrl: link(), category: album.name, images: album.images.slice(0, 3).map((i) => i.image_url) })}>Enquire on WhatsApp</button>
      </div>
      <div className="columns-2 gap-3 md:columns-3">
        {album.images.map((image, index) => (
          <div key={image.id} className="relative mb-3 break-inside-avoid">
            <button type="button" className="block w-full" onClick={() => setPreview(index)}>
              <img src={thumb(image.image_url, 900)} alt={image.alt || image.title || `${album.name} look ${refCode(image.id)}`} loading={index ? "lazy" : "eager"} className="w-full rounded-2xl" />
            </button>
            <button type="button" aria-label={favorites.has(image.id) ? "Remove from Favourites" : "Add to Favourites"} title={favorites.has(image.id) ? "Remove from Favourites" : "Add to Favourites"} onClick={() => favorites.toggle(image.id)} className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-white/90">
              <Heart size={18} fill={favorites.has(image.id) ? "#e91e63" : "none"} color={favorites.has(image.id) ? "#e91e63" : "#000"} />
            </button>
            <span className="absolute right-2 top-12"><LookbookButton imageId={image.id} previews={[image.image_url]} /></span>
          </div>
        ))}
      </div>
      {album.transformations.length > 0 && (
        <section className="mx-auto mt-8 max-w-sm space-y-4">
          <h2 className="text-center text-xl font-bold text-[#4f235d]">Before &amp; after</h2>
          {album.transformations.map((item) => <BeforeAfter key={item.id} item={item} />)}
        </section>
      )}
      {preview !== null && album.images[preview] && (
        <Lightbox
          images={album.images}
          index={preview}
          onIndex={setPreview}
          onClose={() => setPreview(null)}
          protect={!settings.gallery.allowDownload}
          actions={(image) => (
            <>
              <button type="button" aria-label={favorites.has(image.id) ? "Remove from Favourites" : "Add to Favourites"} title={favorites.has(image.id) ? "Remove from Favourites" : "Add to Favourites"} onClick={() => favorites.toggle(image.id)} className="p-2 text-white">
                <Heart size={22} fill={favorites.has(image.id) ? "currentColor" : "none"} />
              </button>
              <LookbookButton imageId={image.id} variant="lightbox" previews={[image.image_url]} />
            </>
          )}
        />
      )}
      {enquiry && <EnquirySheet request={enquiry} onClose={() => setEnquiry(null)} />}
    </div>
  );
}
