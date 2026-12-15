"use client";

import Link from "next/link";
import { FolderPlus, Images, Layers, Link2, Eye, MessageSquare, Share2, Upload, BadgeCheck } from "lucide-react";
import { Banner, Bars, Stat, Trend } from "@/src/components/admin/charts";
import { card, State, useApi } from "@/src/components/admin/ui";
import { thumb } from "@/src/lib/shared";

type Dashboard = {
  images: number;
  published: number;
  categories: number;
  collections: number;
  enquiries: number;
  views: number;
  upcoming: { _id: string; name: string; service: string; eventDate: string; status: string }[];
  recent: { id: string; url: string }[];
  topCategories: { name: string; count: number }[];
  statuses: { name: string; count: number }[];
};

export default function DashboardPage() {
  const { data, error, loading } = useApi<Dashboard>("dashboard");
  return (
    <>
      <Banner title="Dashboard" text="Your gallery, visitors and enquiries at a glance." />
      <div className="mb-4 grid grid-cols-4 gap-2 sm:gap-3">
        {(
          [
            ["/admin/gallery/upload", "Upload images", Upload],
            ["/admin/categories/new", "Create category", FolderPlus],
            ["/admin/collections/new", "Create collection", Layers],
            ["/admin/share", "Share gallery", Share2],
          ] as const
        ).map(([href, label, Icon], i) => (
          <Link key={href} href={href} className="flex flex-col items-center gap-2 rounded-2xl border border-[#ece6f1] bg-white px-1 py-3 text-center text-xs font-semibold text-gray-700 shadow-sm transition hover:border-purple-300 active:scale-95 sm:flex-row sm:justify-center sm:text-sm">
            <span className={`flex h-11 w-11 items-center justify-center rounded-full ${i ? "bg-purple-50 text-purple-700" : "bg-[linear-gradient(135deg,#7b1fa2,#d81b60)] text-white"}`}>
              <Icon size={20} aria-hidden="true" />
            </span>
            {label}
          </Link>
        ))}
      </div>
      <State loading={loading && !data} error={error} />
      {data && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {(
              [
                ["Gallery images", data.images, Images],
                ["Published images", data.published, BadgeCheck],
                ["Categories", data.categories, FolderPlus],
                ["Active collections", data.collections, Link2],
                ["Gallery views", data.views, Eye],
                ["Enquiries", data.enquiries, MessageSquare],
              ] as const
            ).map(([label, value, Icon]) => (
              <Stat key={label} label={label} value={value} icon={Icon} />
            ))}
          </div>
          <div className="grid gap-4 xl:grid-cols-3">
            <div className="xl:col-span-2">
              <Trend />
            </div>
            <div className={`${card} flex flex-col items-center`}>
              <h2 className="self-start text-sm font-bold">Published share</h2>
              <div
                role="img"
                aria-label={`${data.published} of ${data.images} images published`}
                className="my-4 flex h-36 w-36 items-center justify-center rounded-full"
                style={{ background: `conic-gradient(#7b1fa2 ${data.images ? Math.round((data.published / data.images) * 100) : 0}%, #eadff1 0)` }}
              >
                <span className="flex h-28 w-28 items-center justify-center rounded-full bg-white text-2xl font-extrabold">{data.images ? Math.round((data.published / data.images) * 100) : 0}%</span>
              </div>
              <p className="text-xs text-gray-500">{data.published} published · {data.images - data.published} draft</p>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Bars title="Most viewed categories" rows={data.topCategories} empty="No category views yet." />
            <Bars title="Enquiries by status" rows={data.statuses} empty="No enquiries yet." />
          </div>
          <div className={card}>
            <h2 className="mb-3 text-sm font-bold">Recently uploaded</h2>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {data.recent.map((image) => (
                <Link key={image.id} href={`/admin/gallery/${image.id}`} aria-label="Open this photograph" className="block overflow-hidden rounded-lg transition hover:opacity-85 hover:ring-2 hover:ring-[#7b1fa2]">
                  <img src={thumb(image.url, 200)} alt="" className="aspect-square w-full object-cover" />
                </Link>
              ))}
            </div>
            <State empty={!data.recent.length && "No images yet."} />
          </div>
          <div className={card}>
            <h2 className="mb-2 text-sm font-bold">Upcoming appointments</h2>
            {data.upcoming.map((u) => (
              <Link key={u._id} href="/admin/enquiries" className="flex justify-between gap-2 py-1 text-sm">
                <span className="truncate">{u.name} · {u.service}</span>
                <span className="shrink-0 text-gray-500">{u.eventDate}</span>
              </Link>
            ))}
            <State empty={!data.upcoming.length && "No upcoming appointments."} />
          </div>
        </div>
      )}
    </>
  );
}
