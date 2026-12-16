"use client";

import { useState } from "react";
import { Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { Section, WithPreview } from "./preview";
import { api, attempt, card, Field, input, primary, State, useApi } from "./ui";
import type { SiteSettings } from "@/src/content/defaults";

type Business = SiteSettings["business"];
const socials = [["facebook", "Facebook"], ["instagram", "Instagram"], ["twitter", "Twitter (X)"], ["pinterest", "Pinterest"]] as const;

/** A social link counts only when it points at a profile, not the network's home page. */
const isProfile = (url: string) => {
  try {
    return new URL(url).pathname.length > 1;
  } catch {
    return false;
  }
};

function Editor({ start, reload }: { start: Business; reload: () => void }) {
  const [value, setValue] = useState(start);
  const [busy, setBusy] = useState(false);
  const text = (key: keyof Business, label: string, hint?: string, rows?: number) => (
    <Field label={label} hint={hint}>
      {rows ? (
        <textarea className={input} rows={rows} value={value[key]} onChange={(e) => setValue({ ...value, [key]: e.target.value })} />
      ) : (
        <input className={input} value={value[key]} onChange={(e) => setValue({ ...value, [key]: e.target.value })} />
      )}
    </Field>
  );
  const shown = socials.filter(([key]) => isProfile(value[key]));
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        if (await attempt(() => api("settings/site", "PATCH", { business: value }), "Saved. The website is updated.")) reload();
        setBusy(false);
      }}
    >
      <WithPreview
        preview={
          <>
            <div className={card}>
              <h2 className="mb-3 text-sm font-bold">How customers see it</h2>
              <div className="rounded-2xl bg-[linear-gradient(150deg,#2b0b3d,#4a1063)] p-4 text-white">
                <p className="text-lg font-bold">{value.name || "Your salon name"}</p>
                <ul className="mt-3 space-y-2.5 text-sm text-white/85">
                  {(
                    [
                      [MapPin, value.address],
                      [Clock, value.hours],
                      [Phone, value.phone],
                      [Mail, value.email],
                    ] as const
                  ).map(([Icon, line], i) => (
                    <li key={i} className="flex gap-2.5">
                      <Icon size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-[#e9c78c]" />
                      <span className="min-w-0 break-words">{line || <span className="text-white/40">Not filled in</span>}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 flex items-center justify-center gap-2 rounded-full bg-[#25D366] py-2.5 text-sm font-semibold">
                  <MessageCircle size={16} aria-hidden="true" /> WhatsApp {value.whatsapp ? `+${value.whatsapp.replace(/\D/g, "")}` : ""}
                </p>
                {shown.length > 0 && <p className="mt-3 text-center text-xs text-white/70">{shown.map(([, name]) => name).join(" · ")}</p>}
              </div>
            </div>
          </>
        }
      >
        <Section step={1} title="Your salon" text="Name, hours and address.">
          <div className="grid gap-3 sm:grid-cols-2">
            {text("name", "Name")}
            {text("hours", "Hours", "For example 10:00 AM to 8:00 PM")}
          </div>
          {text("address", "Address", undefined, 3)}
        </Section>
        <Section step={2} title="How customers reach you">
          <div className="grid gap-3 sm:grid-cols-2">
            {text("phone", "Phone")}
            {text("whatsapp", "WhatsApp number", "Country code first, digits only: 91…")}
          </div>
          {text("email", "Email")}
        </Section>
        <Section step={3} title="Social media" text="Full links to your pages. Optional.">
          <div className="grid gap-3 sm:grid-cols-2">{socials.map(([key, label]) => <div key={key}>{text(key, label)}</div>)}</div>
        </Section>
        <Section step={4} title="Google" text="Keep name, address, phone and hours the same as on your Google Business Profile.">
          {text("googleName", "Name on Google")}
          {text("googleBusinessUrl", "Google Business Profile link")}
          {text("reviewsUrl", "Google reviews link", "Optional. Empty uses the profile link.")}
          {text("mapsUrl", "Google Maps link")}
          <div className="grid gap-3 sm:grid-cols-2">
            {text("latitude", "Latitude", "From the pin in Google Maps")}
            {text("longitude", "Longitude")}
          </div>
        </Section>
        <button className={`${primary} w-full sm:w-auto`} disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
      </WithPreview>
    </form>
  );
}

export default function BusinessSettings() {
  const { data, error, loading, reload } = useApi<{ settings: SiteSettings }>("settings");
  return data ? <Editor start={data.settings.business} reload={reload} /> : <State loading={loading} error={error} />;
}
