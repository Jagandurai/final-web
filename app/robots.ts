import type { MetadataRoute } from "next";
import { SITE_URL } from "@/src/lib/shared";

export default function robots(): MetadataRoute.Robots {
  // /api stays crawlable: the gallery renders from it. Shared collections are noindex pages.
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/admin"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
