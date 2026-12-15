import Link from "next/link";
import { ArrowUpRight, Clock } from "lucide-react";
import { cld } from "@/src/lib/shared";
import type { PublicPost } from "@/src/server/services/blog.service";

const day = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

function Cover({ post, w, ratio, priority, sizes }: { post: PublicPost; w: number; ratio: string; priority?: boolean; sizes: string }) {
  const src = (n: number) => cld(post.cover!.url, `c_fill,g_auto,ar_${ratio},w_${n},q_auto,f_auto`);
  const h = Math.round((w * Number(ratio.split(":")[1])) / Number(ratio.split(":")[0]));
  return (
    <img src={src(w)} srcSet={`${src(Math.round(w * 0.6))} ${Math.round(w * 0.6)}w, ${src(w)} ${w}w, ${src(Math.round(w * 1.5))} ${Math.round(w * 1.5)}w`} sizes={sizes} alt="" width={w} height={h} loading={priority ? "eager" : "lazy"} decoding="async" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
  );
}

const Meta = ({ post, light }: { post: PublicPost; light?: boolean }) => (
  <p className={`flex items-center gap-2 text-xs ${light ? "text-[#e9d9f0]" : "text-[#7a7280]"}`}>
    <time dateTime={post.publishedAt.toISOString()}>{day(post.publishedAt)}</time>
    <span aria-hidden="true">•</span>
    <span className="inline-flex items-center gap-1"><Clock size={12} aria-hidden="true" /> {post.minutes} min read</span>
  </p>
);

/** The newest article, shown large at the top of the first page. */
export function FeaturedPost({ post }: { post: PublicPost }) {
  return (
    <article className="group grid overflow-hidden rounded-[28px] border border-[#ece6f1] bg-white shadow-[0_10px_40px_rgba(60,20,80,0.10)] md:grid-cols-[1.15fr_1fr]">
      <Link href={`/blog/${post.slug}`} tabIndex={-1} aria-hidden="true" className="relative block aspect-[16/10] overflow-hidden bg-gradient-to-br from-[#fbe7f1] to-[#e7d6f7] md:aspect-auto md:min-h-[360px]">
        {post.cover && <Cover post={post} w={960} ratio="4:3" priority sizes="(max-width: 768px) 100vw, 55vw" />}
        <span className="absolute left-4 top-4 rounded-full bg-[#2a0b3a]/85 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#f1d089] backdrop-blur">Latest</span>
      </Link>
      <div className="flex flex-col justify-center gap-3 p-6 sm:p-9">
        {post.category && <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#a23ec0]">{post.category}</p>}
        <h2 className="font-serif text-2xl font-extrabold leading-tight text-[#2b0a3d] sm:text-[32px]">
          <Link href={`/blog/${post.slug}`} className="hover:text-[#7b1fa2]">{post.title}</Link>
        </h2>
        <p className="line-clamp-4 text-[15px] leading-7 text-[#5f5866]">{post.excerpt}</p>
        <Meta post={post} />
        <Link href={`/blog/${post.slug}`} className="mt-2 inline-flex w-fit items-center gap-2 rounded-full bg-gradient-to-r from-[#6a1b9a] to-[#a23ec0] px-6 py-3 text-sm font-bold text-white shadow-[0_8px_20px_rgba(106,27,154,0.3)] transition hover:-translate-y-0.5">
          Read article<span className="sr-only"> about {post.title}</span> <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

/** A magazine-style tile: the photograph fills the card and the words sit on a dark fade at the bottom. */
export default function PostCard({ post, priority }: { post: PublicPost; priority?: boolean }) {
  return (
    <article className="group relative isolate aspect-[4/4.2] overflow-hidden rounded-[22px] bg-gradient-to-br from-[#f3c9e0] to-[#cdb0ee] shadow-[0_14px_36px_rgba(60,20,80,0.18)] transition duration-500 hover:-translate-y-1.5 hover:shadow-[0_26px_54px_rgba(106,27,154,0.32)] sm:aspect-[4/3.6]">
      {post.cover && (
        <div className="absolute inset-0 -z-10">
          <Cover post={post} w={800} ratio="4:5" priority={priority} sizes="(max-width: 640px) 100vw, 50vw" />
        </div>
      )}
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-[#1c0628] via-[#1c0628]/60 via-40% to-transparent" />

      {post.category && (
        <span className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7b1fa2] shadow-sm">{post.category}</span>
      )}

      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-4 text-white sm:p-5">
        <div className="flex items-center gap-2.5 text-xs text-white/80">
          <span aria-hidden="true" className="grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br from-[#f1d089] to-[#e2b866] text-[11px] font-extrabold text-[#2a0b3a]">A</span>
          <span className="font-semibold text-white">Posted by Admin</span>
          <span aria-hidden="true">•</span>
          <time dateTime={post.publishedAt.toISOString()}>{day(post.publishedAt)}</time>
        </div>
        <h3 className="line-clamp-2 font-serif text-lg font-extrabold leading-tight sm:text-xl">
          <Link href={`/blog/${post.slug}`} className="after:absolute after:inset-0 after:content-['']">{post.title}</Link>
        </h3>
        <p className="line-clamp-2 text-[13px] leading-5 text-white/80">{post.excerpt}</p>
        <div className="flex items-center justify-between pt-1">
          <span className="inline-flex items-center gap-1.5 text-xs text-white/75"><Clock size={13} aria-hidden="true" /> {post.minutes} min read</span>
          <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-[#f1d089] to-[#e2b866] text-[#2a0b3a] shadow-lg transition duration-300 group-hover:rotate-45">
            <ArrowUpRight size={17} />
          </span>
        </div>
      </div>
    </article>
  );
}
