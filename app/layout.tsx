import type { ReactNode } from "react";
import "./globals.css";
import "slick-carousel/slick/slick.css";
import "slick-carousel/slick/slick-theme.css";
import { SITE_URL } from "@/src/lib/shared";

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: "ʟᴏᴠᴇʟʏ ʟᴏᴏᴋꜱ",
  description: "Where Beauty Meets Indulgence",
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
    <html lang="en">
      <body className="min-h-screen bg-white flex flex-col">
        {children}
      </body>
    </html>
  );
}
