import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, PenLine, Search } from "lucide-react";
import PostCard, { FeaturedPost } from "@/src/components/Blog/PostCard";
import { SITE_URL } from "@/src/lib/shared";
import { getBlogSettings, publicPosts } from "@/src/server/services/blog.service";
import { pageMetadata } from "@/src/server/services/seo";

export const revalidate = 60;

type Props = { searchParams: Promise<{ q?: string; category?: string; page?: string }> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const filtered = Object.keys(await searchParams).length > 0;
  const metadata = await pageMetadata("blog");
  // Searches and filtered lists are not separate pages worth indexing.
  return filtered ? { ...metadata, robots: { index: false, follow: true } } : metadata;
}

const href = (params: Record<string, string | number | undefined>) => {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== "" && v !== 1).map(([k, v]) => [k, String(v)]));
  return q.size ? `/blog?${q}` : "/blog";
};

export default async function BlogPage({ searchParams }: Props) {
  if (!(await getBlogSettings()).enabled) notFound();
  const { q = "", category = "", page: p = "1" } = await searchParams;
  const page = Math.max(1, Math.min(500, Number.parseInt(p, 10) || 1));
  const { posts, pages, categories, total } = await publicPosts({ q: q.slice(0, 80), category: category.slice(0, 60), page });
  const featured = page === 1 && null;
  const rest = featured ? posts.slice(1) : posts;
  const chip = (on: boolean) => `rounded-full border px-4 py-2 text-xs font-bold transition ${on ? "border-transparent bg-gradient-to-r from-[#f1d089] to-[#e2b866] text-[#2a0b3a] shadow-md" : "border-white/25 bg-white/10 text-white hover:bg-white/20"}`;
  return (
    <div className="bg-[#fffefe]">
      <header className="banner-font relative overflow-hidden bg-gradient-to-br from-[#2a0b3a] via-[#4a1463] to-[#7a1659] px-4 pb-20 pt-28 sm:px-6 sm:pb-24 sm:pt-32">
        <div aria-hidden="true" className="pointer-events-none absolute -left-16 -top-10 h-64 w-64 rounded-full bg-[#e8479a]/30 blur-2xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -bottom-16 h-72 w-72 rounded-full bg-[#d9a441]/20 blur-2xl" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-25 [background-image:radial-gradient(#f1d089_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
        {/* Two little journal pages and a few sparkles; the pages need a wide screen. */}
        {([[PenLine, "Beauty Tips", "left-[7%] -rotate-6"], [BookOpen, "Bridal Guides", "right-[7%] rotate-6"]] as const).map(([Icon, label, place]) => (
          <div key={label} aria-hidden="true" className={`pointer-events-none absolute top-1/2 hidden w-44 -translate-y-1/2 rounded-2xl border border-[#f1d089]/45 bg-white/[0.07] p-5 shadow-[0_24px_50px_rgba(0,0,0,0.3)] backdrop-blur-sm xl:block 2xl:w-52 ${place}`}>
            <Icon size={22} className="text-[#f1d089]" />
            <span className="mt-3 block text-[11px] font-bold uppercase tracking-[0.2em] text-[#f1d089]">{label}</span>
            {["w-full", "w-5/6", "w-full", "w-2/3"].map((width, i) => (
              <span key={i} className={`mt-3 block h-1.5 rounded-full bg-white/20 ${width}`} />
            ))}
          </div>
        ))}
        {["left-[8%] top-24 text-xl", "left-[22%] bottom-24 text-sm", "right-[21%] top-28 text-sm", "right-[7%] bottom-20 text-xl"].map((place) => (
          <span key={place} aria-hidden="true" className={`pointer-events-none absolute animate-pulse text-[#f1d089]/70 motion-reduce:animate-none ${place}`}>✦</span>
        ))}
        <div className="relative mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#f1d089]/40 bg-white/10 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.22em] text-[#f1d089] backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-[#d9a441]" /> The Lovely Looks Journal
          </span>
          <h1 className="pt-6 font-serif text-3xl font-extrabold leading-[1.15] text-white sm:text-4xl lg:text-5xl">
            Beauty tips, <span className="bg-gradient-to-r from-[#f1d089] to-[#ffb3d4] bg-clip-text text-transparent">bridal guides</span> &amp; trends
          </h1>
          <div aria-hidden="true" className="mt-5 flex items-center justify-center gap-3 text-xs text-[#f1d089]">
            <span className="h-px w-16 bg-gradient-to-r from-transparent to-[#d9a441]" />✦<span className="h-px w-16 bg-gradient-to-l from-transparent to-[#d9a441]" />
          </div>
          <div className="mx-auto max-w-xl pt-4">
            <p className="text-[15px] leading-7 text-[#e9d9f0]">Advice from our makeup and hair artists to help you look and feel your best on every occasion.</p>
          </div>
          <form action="/blog" role="search" className="mx-auto mt-6 flex max-w-lg items-center gap-2 rounded-full border border-white/20 bg-white p-1.5 shadow-[0_14px_36px_rgba(0,0,0,0.35)]">
            <Search size={18} aria-hidden="true" className="ml-3 shrink-0 text-[#8e24aa]" />
            <input name="q" defaultValue={q} placeholder="Search articles" aria-label="Search articles" className="min-h-11 min-w-0 flex-1 bg-transparent px-1 text-sm text-[#2b0a3d] outline-none" />
            {category && <input type="hidden" name="category" value={category} />}
            <button className="min-h-11 rounded-full bg-gradient-to-r from-[#6a1b9a] to-[#c2185b] px-6 text-sm font-bold text-white">Search</button>
          </form>
          {categories.length > 1 && (
            <nav aria-label="Categories" className="mt-6 flex flex-wrap justify-center gap-2">
              <Link href={href({ q })} className={chip(!category)}>All</Link>
              {categories.map((c) => <Link key={c} href={href({ q, category: c })} className={chip(category === c)}>{c}</Link>)}
            </nav>
          )}
        </div>
        <svg aria-hidden="true" viewBox="0 0 1440 80" preserveAspectRatio="none" className="pointer-events-none absolute bottom-[-1px] left-0 block h-9 w-full sm:h-14">
          <path d="M0,40 C240,90 480,0 720,30 C960,60 1200,90 1440,35 L1440,80 L0,80 Z" fill="#fffefe" />
        </svg>
      </header>

      <div className="px-3 pb-20 pt-12 sm:px-6">
        <div className="mx-auto max-w-4xl">
          <section aria-label="Articles">
            {posts.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#d9c9e4] bg-white p-12 text-center">
                <p className="text-xl font-bold text-[#4f235d]">{q || category ? "No articles match your search" : "Articles are coming soon"}</p>
                {(q || category) && <Link href="/blog" className="mt-4 inline-block rounded-full bg-[#6a1b9a] px-5 py-2.5 text-sm font-bold text-white">Show all articles</Link>}
              </div>
            ) : (
              <>
                <div className="mb-8 flex items-center gap-4" aria-live="polite">
                  <h2 className="text-2xl font-extrabold text-[#2b0a3d] sm:text-3xl">{q || category ? `${total} article${total === 1 ? "" : "s"} found` : "Latest Articles"}</h2>
                  <span aria-hidden="true" className="h-px flex-1 bg-gradient-to-r from-[#d9b8ec] to-transparent" />
                </div>
                {featured && <div className="mb-8"><FeaturedPost post={featured} /></div>}
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  {rest.map((post, i) => <PostCard key={post.id} post={post} priority={!featured && i < 3} />)}
                </div>
              </>
            )}
            {pages > 1 && (
              <nav aria-label="Pages" className="mt-10 flex items-center justify-center gap-3 text-sm font-semibold">
                {page > 1 && <Link className="rounded-full border border-[#e4dcea] bg-white px-5 py-2.5 text-[#4f235d] hover:border-[#a23ec0]" href={href({ q, category, page: page - 1 })} rel="prev">← Newer</Link>}
                <span className="text-[#5f5866]">Page {page} of {pages}</span>
                {page < pages && <Link className="rounded-full border border-[#e4dcea] bg-white px-5 py-2.5 text-[#4f235d] hover:border-[#a23ec0]" href={href({ q, category, page: page + 1 })} rel="next">Older →</Link>}
              </nav>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
