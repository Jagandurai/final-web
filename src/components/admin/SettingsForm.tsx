"use client";

import { useEffect, useState } from "react";
import { api, attempt, button, Check, danger, Field, input, primary, State, useApi, ask } from "./ui";
import PhotoInput from "./PhotoInput";
import { saveWithImages } from "./pendingImages";
import type { SiteSettings } from "@/src/content/defaults";

const labels: Record<string, string> = {
  whatsapp: "WhatsApp number (with country code)",
  shuffle: "Shuffle unpinned photographs on each visit",
  allowDownload: "Let customers download photographs",
  showEmptyCategories: "Show categories that have no photographs",
  approved: "Published on the website",
  img: "Photo URL",
  post: "Service",
  videoUrl: "Video URL",
  ogImage: "Social image URL",
  ogTitle: "Social title",
  ogDescription: "Social description",
  noindex: "Hide from search engines",
  googleSiteVerification: "Google Search Console verification code",
  googleAnalyticsId: "Google Analytics ID (leave empty to disable)",
  defaults: "Used when a page has nothing of its own",
  verification: "Connect to Google (optional)",
};
const hints: Record<string, string> = {
  googleSiteVerification: "Only needed for Google Search Console. Your web developer can give you this.",
  googleAnalyticsId: "Starts with G-. Lets Google count your visitors.",
};
const label = (key: string) =>
  labels[key] ?? key.replace(/([A-Z])/g, " $1").replace(/(\d)/, " $1").replace(/^./, (c) => c.toUpperCase());

const blank = (value: unknown): unknown =>
  typeof value === "string"
    ? ""
    : typeof value === "boolean"
      ? false
      : value && typeof value === "object"
        ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, blank(v)]))
        : value;

const isImage = (key: string) => /image|^img$/i.test(key);

/** Photograph field: local preview and adjusting; uploaded only when the page is saved. */
export function ImageInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <PhotoInput value={value} onChange={onChange} compact />;
}

/** Edits any settings value according to its shape. */
function Value({ name, value, onChange }: { name: string; value: unknown; onChange: (v: unknown) => void }) {
  if (typeof value === "boolean") return <Check label={label(name)} checked={value} onChange={onChange} />;
  if (typeof value === "string") {
    const long = value.length > 70 || /text|about|intro|body|answer|comment|description|address|category|collection|enquiry/i.test(name);
    return (
      <Field label={label(name)} hint={hints[name]}>
        {isImage(name) ? (
          <ImageInput value={value} onChange={onChange} />
        ) : long ? (
          <textarea className={input} rows={3} value={value} onChange={(e) => onChange(e.target.value)} />
        ) : (
          <input className={input} value={value} onChange={(e) => onChange(e.target.value)} />
        )}
      </Field>
    );
  }
  if (Array.isArray(value)) {
    const set = (next: unknown[]) => onChange(next);
    const move = (i: number) => {
      const next = [...value];
      next.splice(i - 1, 0, ...next.splice(i, 1));
      set(next);
    };
    return (
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-semibold">{label(name)}</legend>
        {value.map((item, i) => (
          <div key={i} className="rounded-2xl border border-[#e8def0] bg-[#fbf9fd] p-4">
            <Value name={typeof item === "string" ? name : ""} value={item} onChange={(v) => set(value.map((old, j) => (j === i ? v : old)))} />
            <div className="mt-2 flex justify-end gap-2">
              {i > 0 && <button type="button" className={button} onClick={() => move(i)}>Move up</button>}
              <button type="button" className={danger} onClick={async () => (await ask("Remove this entry?", "Remove")) && set(value.filter((_, j) => j !== i))}>Remove</button>
            </div>
          </div>
        ))}
        {value.length > 0 && <button type="button" className={button} onClick={() => set([...value, blank(value[0])])}>Add</button>}
      </fieldset>
    );
  }
  return (
    <div className="space-y-3">
      {Object.entries(value as Record<string, unknown>).map(([key, child]) => (
        child && typeof child === "object" && !Array.isArray(child) ? (
          <fieldset key={key} className="rounded-2xl border border-[#e8def0] bg-[#fbf9fd] p-4">
            <legend className="rounded-full bg-[#eadcf5] px-3 py-1 text-xs font-bold text-[#4a1063]">{label(key)}</legend>
            <Value name={key} value={child} onChange={(v) => onChange({ ...(value as object), [key]: v })} />
          </fieldset>
        ) : (
          <Value key={key} name={key} value={child} onChange={(v) => onChange({ ...(value as object), [key]: v })} />
        )
      ))}
    </div>
  );
}

/** Loads one settings section (optionally one key of it), edits and saves it. */
export default function SettingsForm({
  endpoint,
  section,
  keys,
  preview,
}: {
  endpoint: "site" | "content" | "seo";
  section: keyof SiteSettings;
  keys?: string[];
  preview?: (value: Record<string, unknown>) => React.ReactNode;
}) {
  const { data, error, loading, reload } = useApi<{ settings: SiteSettings }>("settings");
  const [value, setValue] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  const wanted = keys?.join();

  useEffect(() => {
    if (!data) return;
    const all = data.settings[section] as Record<string, unknown>;
    setValue(wanted ? Object.fromEntries(wanted.split(",").map((k) => [k, all[k]])) : all);
  }, [data, section, wanted]);

  if (!value) return <State loading={loading} error={error} />;
  return (
    <form
      className="max-w-3xl space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        if (await attempt(() => saveWithImages({ [section]: value }, (body) => api(`settings/${endpoint}`, "PATCH", body)), "Saved. The website is updated.")) reload();
        setBusy(false);
      }}
    >
      <Value name="" value={value} onChange={(v) => setValue(v as Record<string, unknown>)} />
      {preview?.(value)}
      <button className={primary} disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
    </form>
  );
}
