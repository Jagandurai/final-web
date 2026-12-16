import type { MetadataRoute } from "next";
import { SITE_URL, thumb } from "@/src/lib/shared";
import { publicCategories, VISIBLE } from "@/src/server/services/category.service";
import { categoryFilter } from "@/src/server/services/gallery.service";
import { getSettings } from "@/src/server/services/settings.service";
import { Image } from "@/src/server/models/Image";
import { publicAlbums } from "@/src/server/services/album.service";
import { readBlogSettings, sitemapPosts } from "@/src/server/services/blog.service";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { policies, seo, content } = await getSettings();
  const pages = [
    ["", seo.home],
    ["/service", seo.service],
    ["/gallery", seo.gallery],
    ["/contact", seo.contact],
  ] as const;
  const entries: MetadataRoute.Sitemap = [
    ...pages.filter(([, page]) => !page.noindex).map(([path]) => ({ url: `${SITE_URL}${path}` })),
    ...Object.entries(policies)
      .filter(([, policy]) => policy.approved)
      .map(([slug]) => ({ url: `${SITE_URL}/${slug}` })),
  ];
  try {
    const gallery = entries.find((e) => e.url === `${SITE_URL}/gallery`);
    if (gallery) gallery.images = (await Image.find(VISIBLE).select("image_url").sort({ createdAt: -1 }).limit(1000).lean()).map((i) => thumb(i.image_url, 1280));
    const home = entries.find((e) => e.url === SITE_URL);
    if (home) home.images = [thumb(content.heroImage, 1280)];
    for (const category of await publicCategories(false)) {
      if (category.seo.noindex) continue;
      const images = await Image.find({ $and: [VISIBLE, await categoryFilter([category.id])] })
        .select("image_url")
        .limit(1000)
        .lean();
      entries.push({
        url: `${SITE_URL}/gallery/${category.slug}`,
        images: images.map((i) => thumb(i.image_url, 1280).replaceAll("&", "&amp;")),
      });
    }
    // An album with a single photograph is too thin to index.
    for (const album of await publicAlbums()) {
      if (album.count < 2) continue;
      entries.push({ url: `${SITE_URL}/gallery/album/${album.slug}`, images: [thumb(album.cover, 1200).replaceAll("&", "&amp;")] });
    }
  } catch (error) {
    console.warn("Sitemap without categories:", (error as Error).message);
  }
  try {
    // Only published, indexable articles; nothing at all while the blog is switched off.
    if ((await readBlogSettings()).enabled) {
      if (!seo.blog.noindex) entries.push({ url: `${SITE_URL}/blog` });
      for (const post of await sitemapPosts()) {
        entries.push({
          url: `${SITE_URL}/blog/${post.slug}`,
          lastModified: post.modifiedAt,
          ...(post.cover && { images: [thumb(post.cover, 1200).replaceAll("&", "&amp;")] }),
        });
      }
    }
  } catch (error) {
    console.warn("Sitemap without blog:", (error as Error).message);
  }
  return entries;
}
