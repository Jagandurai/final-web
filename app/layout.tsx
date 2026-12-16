import type { ReactNode } from "react";
import { Jost } from "next/font/google";
import "./globals.css";
import "slick-carousel/slick/slick.css";
import "slick-carousel/slick/slick-theme.css";
import { SITE_URL } from "@/src/lib/shared";

const jost = Jost({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-jost" });

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Lovely Looks Beauty Salon",
  description: "Makeup, hair and beauty services by Lovely Looks Beauty Salon in Sholinghur.",
  icons: {
    icon: "https://img.icons8.com/?size=100&id=6CHUeXwSVsul&format=png&color=000000",
    shortcut:
      "https://img.icons8.com/?size=100&id=6CHUeXwSVsul&format=png&color=000000",
    apple:
      "https://img.icons8.com/?size=100&id=6CHUeXwSVsul&format=png&color=000000",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={jost.variable}>
      <body className="min-h-screen bg-white flex flex-col">
        {children}
      </body>
    </html>
  );
}
