"use client";

import Link from "next/link";
import { ChevronRight, CircleHelp, FileText, Home, MessageSquareQuote, PanelBottom, ShieldCheck, Sparkles, CalendarX, Newspaper } from "lucide-react";
import { Banner } from "@/src/components/admin/charts";
import { card } from "@/src/components/admin/ui";
import { CONTENT_FORMS, type ContentFormKey } from "@/src/content/contentForms";

const icons = { home: Home, services: Sparkles, footer: PanelBottom, testimonials: MessageSquareQuote, faqs: CircleHelp, terms: FileText, privacy: ShieldCheck, cancellation: CalendarX };

export default function ContentPage() {
  return (
    <>
      <Banner title="Website Content" text="Pick what you want to change. Each form takes you through it step by step." />
      <div className="grid gap-4 md:grid-cols-2 lg:gap-5">
        {(Object.keys(CONTENT_FORMS) as ContentFormKey[]).map((key) => {
          const Icon = icons[key];
          return (
            <Link key={key} href={`/admin/content/${key}`} className={`${card} flex min-h-28 items-center gap-4 sm:!p-6 transition hover:-translate-y-0.5 hover:border-purple-300 hover:shadow-md`}>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#eadcf5] text-[#6a1b9a]">
                <Icon size={22} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-gray-900">{CONTENT_FORMS[key].title}</span>
                <span className="block text-sm text-gray-500">{CONTENT_FORMS[key].text}</span>
              </span>
              <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-gray-400" />
            </Link>
          );
        })}
        <Link href="/admin/content/blog" className={`${card} flex min-h-28 items-center gap-4 sm:!p-6 transition hover:-translate-y-0.5 hover:border-purple-300 hover:shadow-md`}>
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#eadcf5] text-[#6a1b9a]">
            <Newspaper size={22} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-gray-900">Blog Management</span>
            <span className="block text-sm text-gray-500">Write, check and publish helpful articles with AI help.</span>
          </span>
          <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-gray-400" />
        </Link>
      </div>
      <p className="mt-6 text-sm text-gray-500">Phone, address and social links are under Settings.</p>
    </>
  );
}
