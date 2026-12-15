import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { thumb, type PublicCategory } from "@/src/lib/shared";
import type { AlbumCard } from "@/src/server/services/album.service";
import styles from "./Showcase.module.scss";

export function SectionHead({ kicker, title, note }: { kicker: string; title: string; note?: string }) {
  return (
    <header className={styles.head}>
      <span className={styles.kicker}>{kicker}</span>
      <h2>{title}</h2>
      <i className={styles.rule} aria-hidden="true"><b /></i>
      {note && <p>{note}</p>}
    </header>
  );
}

/** Admin-set category covers as arch tiles: a visual way into the gallery. */
export function CategoryTiles({
  categories,
  picked,
  onPick,
}: {
  categories: PublicCategory[];
  picked: string[];
  onPick: (slug: string) => void;
}) {
  return (
    <nav aria-label="Browse by category" className={styles.tiles}>
      {categories.map((c) => {
        const active = picked.includes(c.slug);
        return (
          <button key={c.id} type="button" aria-pressed={active} className={`${styles.tile} ${active ? styles.tileOn : ""}`} onClick={() => onPick(c.slug)}>
            <span className={styles.arch}>
              {c.cover ? <img src={thumb(c.cover, 420)} alt="" loading="lazy" /> : <em>{c.name[0]}</em>}
            </span>
            <strong>{c.name}</strong>
            <small>{c.count} look{c.count === 1 ? "" : "s"}</small>
          </button>
        );
      })}
    </nav>
  );
}

/** Albums as large covers with the name and size laid over the photograph. */
export function AlbumShelf({ albums }: { albums: AlbumCard[] }) {
  return (
    <section aria-label="Albums" className={styles.shelf}>
      <SectionHead kicker="Curated Collections" title="Featured Albums" note="Hand-picked sets from our most loved shoots." />
      <div className={styles.row}>
        {albums.map((album) => (
          <Link key={album.slug} href={`/gallery/album/${album.slug}`} className={styles.album}>
            <img src={thumb(album.cover, 640)} alt={album.name} loading="lazy" />
            <span className={styles.shade} />
            <span className={styles.count}>{album.count} photo{album.count > 1 ? "s" : ""}</span>
            <span className={styles.name}>
              {album.name}
              <ArrowUpRight size={18} />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function ShelfFrame({ kicker, title, note, label, children }: { kicker: string; title: string; note?: string; label: string; children: React.ReactNode }) {
  return (
    <section aria-label={label} className={styles.shelf}>
      <SectionHead kicker={kicker} title={title} note={note} />
      <div className={`${styles.row} ${styles.wide}`}>{children}</div>
    </section>
  );
}
