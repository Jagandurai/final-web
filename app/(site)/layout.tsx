import type { ReactNode } from "react";
import type { Metadata } from "next";
import Script from "next/script";
import SiteChrome from "@/src/components/SiteChrome";
import { getSettings } from "@/src/server/services/settings.service";
import { getBlogSettings } from "@/src/server/services/blog.service";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getSettings();
  const google = seo.verification.googleSiteVerification;
  return google ? { verification: { google } } : {};
}

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const [{ business, gallery, messages, content, policies, seo, assistant }, blog] = await Promise.all([getSettings(), getBlogSettings()]);
  const { enabled, buttonText, welcomeMessage, whatsappMessage, subtitle, autoMinimize, hiddenActions } = assistant;
  const ga = seo.verification.googleAnalyticsId;
  return (
    <SiteChrome settings={{ business, gallery, messages, content, policies, blogNav: blog.enabled && blog.showInNav }} assistant={{ enabled, buttonText, welcomeMessage, whatsappMessage, subtitle, autoMinimize, hiddenActions, blog: blog.enabled }}>
      {children}
      {/^G-[A-Z0-9]+$/.test(ga) && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${ga}`} strategy="afterInteractive" />
          <Script id="ga" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${ga}');`}
          </Script>
        </>
      )}
    </SiteChrome>
  );
}
