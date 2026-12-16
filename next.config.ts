import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  {
    // Deliberately no script-src yet: it needs testing against Google sign-in and the map embed.
    key: "Content-Security-Policy",
    value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'",
  },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com" }],
  },
  async headers() {
    const noindex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
    // Set at build time. APP_ENV wins over Vercel's own setting, as in src/server/env.ts.
    const env = process.env.APP_ENV || process.env.VERCEL_ENV;
    return [
      { source: "/:path*", headers: securityHeaders },
      // Demo and preview addresses, including a production deployment's *.vercel.app alias.
      { source: "/:path*", has: [{ type: "host", value: ".*\\.vercel\\.app" }], headers: noindex },
      ...(env && !["production", "test"].includes(env) ? [{ source: "/:path*", headers: noindex }] : []),
    ];
  },
};

export default nextConfig;
