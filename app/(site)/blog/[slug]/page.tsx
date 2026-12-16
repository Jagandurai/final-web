import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound, permanentRedirect } from "next/navigation";
import { ArticleBody, Cta, Disclosure, ReadingProgress, ShareBar, ShareRail, ViewTracker } from "@/src/components/Blog/BlogClient";
import PostCard from "@/src/components/Blog/PostCard";
import JsonLd from "@/src/components/JsonLd";
import { enhanceArticleHtml, htmlToText, withHeadingIds } from "@/src/lib/blog";
import { OG_SIZE, SITE_URL, cld, ogImage } from "@/src/lib/shared";
import { movedPost, publicPost, relatedPosts } from "@/src/server/services/blog.service";
import { getSettings } from "@/src/server/services/settings.service";

export const revalidate = 60;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await publicPost((await params).slug);
  if (!post) return { robots: { index: false, follow: false } };
  const { business } = await getSettings();
  const url = `${SITE_URL}/blog/${post.slug}`;
  const title = post.seo.title || post.title;
  const description = post.seo.description || post.excerpt;
  const image = post.seo.ogImage?.url || post.cover?.url;
  const social = { title: post.seo.ogTitle || title, description: post.seo.ogDescription || description };
  const images = image ? [{ url: ogImage(image), ...OG_SIZE, alt: post.seo.ogImage?.alt || post.cover?.alt || post.title }] : undefined;
  return {
    title,
    description,
    alternates: { canonical: post.seo.canonical || url },
    ...(post.seo.noindex && { robots: { index: false, follow: true } }),
    openGraph: { ...social, url, siteName: business.name, type: "article", publishedTime: post.publishedAt.toISOString(), modifiedTime: post.modifiedAt.toISOString(), section: post.category || undefined, images },
    twitter: { card: images ? "summary_large_image" : "summary", ...social, images: images?.map((i) => i.url) },
  };
}

const long = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params;
  const post = await publicPost(slug);
  if (!post) {
    const current = await movedPost(slug);
    if (current) permanentRedirect(`/blog/${current}`);
    notFound();
  }
  const [{ business }, related] = await Promise.all([getSettings(), relatedPosts(post)]);
  const url = `${SITE_URL}/blog/${post.slug}`;
  const { html, toc } = withHeadingIds(post.contentHtml);
  const words = htmlToText(post.contentHtml).split(" ").length;
  const showToc = toc.filter((t) => t.level === 2).length >= 3 && words > 700;
  const cover = (w: number) => (post.cover ? cld(post.cover.url, `c_fill,g_auto,ar_16:9,w_${w},q_auto,f_auto`) : "");
  const faqs = post.faqs.filter((f) => f.question && f.answer);
  const publisher = { "@type": "Organization", name: business.name, url: SITE_URL, logo: { "@type": "ImageObject", url: `${SITE_URL}/footer-logo.png` } };

  return (
    <div className="bg-white pb-16">
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        headline: post.title,
        description: post.seo.description || post.excerpt,
        mainEntityOfPage: { "@type": "WebPage", "@id": url },
        url,
        datePublished: post.publishedAt.toISOString(),
        dateModified: post.modifiedAt.toISOString(),
        ...(post.cover && { image: [cld(post.cover.url, "c_fill,g_auto,ar_16:9,w_1600,q_auto,f_auto")] }),
        articleSection: post.category || undefined,
        wordCount: words,
        inLanguage: post.language === "Tamil" ? "ta" : "en",
        author: { "@type": "Organization", name: business.name, url: SITE_URL },
        publisher,
      }} />
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Blog", item: `${SITE_URL}/blog` },
          { "@type": "ListItem", position: 3, name: post.title, item: url },
        ],
      }} />
      {faqs.length >= 2 && (
        <JsonLd data={{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) }} />
      )}
      <ViewTracker id={post.id} />
      <ReadingProgress />

      <header className="banner-font relative isolate flex min-h-[420px] items-end overflow-hidden bg-gradient-to-br from-[#2a0b3a] via-[#4a1463] to-[#7a1659] text-white sm:min-h-[480px]">
        {post.cover && (
          <img
            src={cover(1600)}
            srcSet={`${cover(640)} 640w, ${cover(960)} 960w, ${cover(1600)} 1600w`}
            sizes="100vw"
            alt={post.cover.alt}
            width={1600}
            height={900}
            fetchPriority="high"
            decoding="async"
            className="absolute inset-0 -z-20 h-full w-full object-cover"
          />
        )}
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-[#1c0628] via-[#1c0628]/75 via-45% to-[#1c0628]/25" />
        <div className="mx-auto flex w-full max-w-3xl flex-col items-start gap-5 px-5 pb-10 pt-32 sm:px-6 sm:pb-14">
          <Link href="/blog" className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20">
            <ArrowLeft size={16} aria-hidden="true" /> Back to blog
          </Link>
          <nav aria-label="Breadcrumb" className="text-base font-medium text-white/80">
            <Link href="/" className="hover:text-white">Home</Link> <span aria-hidden="true">/</span> <Link href="/blog" className="hover:text-white">Blog</Link>
          </nav>
          {post.category && <p className="mt-3 rounded-full bg-white/90 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#7b1fa2]">{post.category}</p>}
          <h1 className="font-serif text-3xl font-extrabold leading-[1.2] sm:text-5xl">{post.title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-white/85">
            <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-[#f1d089] to-[#e2b866] text-sm font-extrabold text-[#2a0b3a]">A</span>
            <span className="font-semibold text-white">Posted by Admin</span>
            <span aria-hidden="true">•</span>
            <time dateTime={post.publishedAt.toISOString()}>{long(post.publishedAt)}</time>
            <span aria-hidden="true">•</span>
            <span>{post.minutes} min read</span>
            {post.modifiedAt.getTime() - post.publishedAt.getTime() > 86_400_000 && <span className="text-white/60">(Updated <time dateTime={post.modifiedAt.toISOString()}>{long(post.modifiedAt)}</time>)</span>}
          </div>
        </div>
      </header>

      <div className="relative mx-auto max-w-3xl px-5 sm:px-6">
        <div className="absolute -left-16 top-0 hidden h-full xl:block"><ShareRail id={post.id} title={post.title} url={url} /></div>
      <article data-article>
        <div className="flex flex-wrap items-center gap-3 border-b border-[#efe3f6] py-4 xl:hidden">
          <span className="text-sm font-bold text-[#4f235d]">Share this article</span>
          <ShareBar id={post.id} title={post.title} url={url} />
        </div>

        {showToc && (
          <div className="mt-6">
            <Disclosure title="In this article">
              <nav aria-label="Table of contents">
                <ol className="list-decimal space-y-2 pl-5 text-[15px] text-[#4f235d] marker:font-bold marker:text-[#c2185b]">
                  {toc.filter((t) => t.level === 2).map((t) => <li key={t.id}><a href={`#${t.id}`} className="hover:text-[#c2185b]">{t.text}</a></li>)}
                </ol>
              </nav>
            </Disclosure>
          </div>
        )}

        <div className="mt-8"><ArticleBody html={enhanceArticleHtml(html)} id={post.id} /></div>

        {faqs.length > 0 && (
          <section className="mt-12 border-t border-[#efe3f6] pt-8" aria-labelledby="faq">
            <h2 id="faq" className="text-2xl font-extrabold text-[#4f235d]">Frequently asked questions</h2>
            <div className="mt-3 divide-y divide-[#ece6f1] border-y border-[#ece6f1]">
              {faqs.map((f, i) => (
                <Disclosure key={i} tone="row" title={f.question} defaultOpen={i === 0}>
                  <p className="leading-7 text-[#3d3544]">{f.answer}</p>
                </Disclosure>
              ))}
            </div>
          </section>
        )}

        <aside className="mt-12 flex items-center gap-4 rounded-3xl bg-[#faf5fd] p-5" aria-label="About the author">
          <span aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#6a1b9a] to-[#c2185b] text-xl font-extrabold text-white">A</span>
          <p className="text-sm leading-6 text-[#5f5866]"><span className="block text-base font-extrabold text-[#2b0a3d]">Posted by Admin</span>Tips and guides from the makeup and hair artists at {business.name}.</p>
        </aside>

        <Cta id={post.id} title={post.title} />

        <nav aria-label="Our services" className="mt-2 border-t border-[#efe3f6] pt-5 text-sm">
          <p className="font-bold text-[#4f235d]">Explore {business.name}</p>
          <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
            <li><Link href="/service" className="font-semibold text-[#7b1fa2] hover:text-[#c2185b]">Our services</Link></li>
            <li><Link href="/gallery" className="font-semibold text-[#7b1fa2] hover:text-[#c2185b]">Gallery of looks</Link></li>
            <li><Link href="/contact" className="font-semibold text-[#7b1fa2] hover:text-[#c2185b]">Contact us</Link></li>
          </ul>
        </nav>
      </article>
      </div>

      {related.length > 0 && (
        <section className="mx-auto mt-14 max-w-4xl px-3 sm:px-6" aria-labelledby="related">
          <div className="flex items-center gap-4">
            <h2 id="related" className="text-2xl font-extrabold text-[#2b0a3d] sm:text-3xl">More to read</h2>
            <span aria-hidden="true" className="h-px flex-1 bg-gradient-to-r from-[#d9b8ec] to-transparent" />
          </div>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            {related.map((r) => <PostCard key={r.id} post={r} />)}
          </div>
        </section>
      )}
    </div>
  );
}
