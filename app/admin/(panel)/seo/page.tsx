"use client";

import Link from "next/link";
import { useState } from "react";
import SeoEditor from "@/src/components/admin/SeoEditor";
import SettingsForm from "@/src/components/admin/SettingsForm";
import { card, Tabs } from "@/src/components/admin/ui";
import { Banner } from "@/src/components/admin/charts";

const pages = { Home: "home", Services: "service", Contact: "contact", Gallery: "gallery", Blog: "blog" } as const;

export default function SeoPage() {
  const [tab, setTab] = useState("Home");
  const key = pages[tab as keyof typeof pages];
  return (
    <>
      <Banner title="SEO Management" text="Control how your site looks on Google and when shared." />
      <Tabs tabs={[...Object.keys(pages), "Defaults & Google"]} active={tab} onChange={setTab} />
      <div className={key ? "" : card}>
        {key ? (
          <SeoEditor key={key} page={key} />
        ) : (
          <>
            <p className="mb-3 text-sm text-gray-500">Default sharing image for pages without their own.</p>
            <SettingsForm key="defaults" endpoint="seo" section="seo" keys={["defaults", "verification"]} />
          </>
        )}
      </div>
    </>
  );
}
