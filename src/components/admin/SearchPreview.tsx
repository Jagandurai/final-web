import { SITE_URL } from "@/src/lib/shared";

export default function SearchPreview({ path, title, description }: { path: string; title: string; description: string }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-3" aria-label="Search result preview">
      <p className="truncate text-xs text-gray-600">{SITE_URL}{path}</p>
      <p className="truncate text-lg text-[#1a0dab]">{title}</p>
      <p className="line-clamp-2 text-sm text-gray-600">{description}</p>
    </div>
  );
}
