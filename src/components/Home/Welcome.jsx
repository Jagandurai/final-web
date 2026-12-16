"use client";

import Link from "next/link";
import { useSettings } from "@/src/context/SettingsContext";

const Welcome = () => {
  const { content } = useSettings();
  return (
    <section className="relative overflow-hidden bg-[linear-gradient(180deg,#fffefe_0%,#fff7fb_55%,#fff1f8_100%)] px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-0 h-[300px] w-[420px] -translate-x-1/2 rounded-full bg-[#f4d5f5]/35 blur-3xl" />

      <div className="relative mx-auto max-w-3xl text-center">
        <h1>
        <span className="inline-flex rounded-full border border-[#eed8f4] bg-white px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#8a1ca1] shadow-[0_6px_18px_rgba(123,31,162,0.08)] sm:text-xs">
          Beauty Salon &amp; Makeup Artist in Sholinghur
        </span>

        <span className="block mt-6 text-[2rem] font-extrabold leading-[1.2] text-[#1e1423] sm:text-[2.6rem] lg:text-[3.2rem]">
          Where Beauty{" "}
          <span className="bg-[linear-gradient(90deg,#7b1fa2,#d81b60)] bg-clip-text text-transparent">
            Meets Indulgence
          </span>
        </span>
        </h1>

        <div aria-hidden="true" className="mx-auto mt-6 flex items-center justify-center gap-2">
          <span className="h-px w-12 bg-[linear-gradient(90deg,transparent,#d9a0ec)]" />
          <span className="h-1.5 w-1.5 rotate-45 bg-[#d81b60]" />
          <span className="h-px w-12 bg-[linear-gradient(90deg,#d9a0ec,transparent)]" />
        </div>

        <p className="mt-7 text-[0.98rem] leading-8 text-[#5d5664] sm:text-[1.03rem]">
          {content.welcomeText1}
        </p>

        <p className="mt-4 text-[0.95rem] leading-8 text-[#7a7280] sm:text-base">
          {content.welcomeText2}
        </p>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
          <Link
            href="/service"
            className="rounded-full bg-[linear-gradient(90deg,#7b1fa2,#d81b60)] px-7 py-3 text-sm font-semibold text-white shadow-[0_14px_30px_rgba(216,27,96,0.22)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_36px_rgba(216,27,96,0.3)] sm:text-base"
          >
            Explore Services
          </Link>
          <Link
            href="/gallery"
            className="rounded-full border border-[#e3c6ef] bg-white px-7 py-3 text-sm font-semibold text-[#6d227f] shadow-[0_8px_20px_rgba(123,31,162,0.07)] transition duration-300 hover:-translate-y-0.5 hover:border-[#c98ae0] sm:text-base"
          >
            Explore Gallery
          </Link>
        </div>
      </div>
    </section>
  );
};

export default Welcome;
