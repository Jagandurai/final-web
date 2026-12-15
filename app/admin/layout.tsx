import type { ReactNode } from "react";
import type { Metadata } from "next";
import Toaster from "@/src/components/Toaster";
import { DM_Sans, Inter } from "next/font/google";
import "./admin.css";

const dm = DM_Sans({ subsets: ["latin"], variable: "--font-dm" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = { title: "Admin | Lovely Looks", robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <div className={`admin ${dm.variable} ${inter.variable}`}>
        {children}
        <Toaster />
      </div>
    </>
  );
}
