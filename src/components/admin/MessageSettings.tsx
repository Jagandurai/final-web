"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Bubble, WithPreview } from "./preview";
import { api, attempt, card, input, primary, State, useApi } from "./ui";
import type { SiteSettings } from "@/src/content/defaults";
import { fillTemplate, SITE_URL } from "@/src/lib/shared";

type Messages = SiteSettings["messages"];
type Key = keyof Messages;

const fields: { group: 0 | 1 | 2; key: Key; title: string; when: string; words: string[] }[] = [
  { group: 0, key: "category", title: "Sharing a category", when: "You send a customer one category of photos.", words: ["{name}"] },
  { group: 0, key: "collection", title: "Sharing a collection", when: "You send a customer a hand-picked set of looks.", words: ["{name}"] },
  { group: 2, key: "sharePhoto", title: "Sharing a photo", when: "A visitor shares one look with a friend.", words: ["{title}", "{business}", "{url}"] },
  { group: 2, key: "shareCategory", title: "Sharing a category", when: "A visitor shares a category or filtered results.", words: ["{name}", "{business}", "{url}"] },
  { group: 2, key: "shareCollection", title: "Sharing a collection", when: "A visitor shares picked looks or a collection.", words: ["{count}", "{business}", "{url}"] },
  { group: 2, key: "shareLookbook", title: "Sharing a lookbook", when: "A visitor shares their saved looks.", words: ["{count}", "{business}", "{url}"] },
  { group: 2, key: "shareRecommendation", title: "Sharing assistant picks", when: "A visitor shares the looks the Smart Look Finder suggested.", words: ["{count}", "{business}", "{url}"] },
  { group: 2, key: "shareAlbum", title: "Sharing an album", when: "A visitor shares an album.", words: ["{name}", "{description}", "{business}", "{url}"] },
  { group: 2, key: "shareBlog", title: "Sharing an article", when: "A visitor shares a blog article.", words: ["{title}", "{business}", "{url}"] },
  { group: 1, key: "enquiry", title: "Asking about several looks", when: "A customer sends you the looks they picked.", words: ["{count}", "{category}"] },
  { group: 1, key: "photo", title: "Asking about one photo", when: "A customer taps WhatsApp on a photo.", words: ["{service}", "{category}"] },
  { group: 1, key: "lookbook", title: "Sending a lookbook", when: "A customer sends you their saved looks.", words: ["{collectionUrl}", "{count}"] },
  { group: 1, key: "album", title: "Asking about an album", when: "A customer enquires from an album page.", words: ["{albumUrl}", "{category}"] },
  { group: 1, key: "appointment", title: "Booking a date", when: "A customer picks a date and asks to book.", words: ["{date}", "{service}"] },
];

const wordNames: Record<string, string> = {
  "{name}": "Category or collection name",
  "{count}": "Number of looks",
  "{category}": "Category",
  "{service}": "Service",
  "{collectionUrl}": "Link to their looks",
  "{albumUrl}": "Album link",
  "{date}": "Date",
  "{title}": "Title",
  "{business}": "Business name",
  "{url}": "Link",
  "{description}": "Description",
};

const samples: Record<string, string> = {
  "{name}": "Bridal Makeup",
  "{count}": "3",
  "{category}": "Bridal Makeup",
  "{service}": "HD Makeup",
  "{collectionUrl}": `${SITE_URL}/collection/example`,
  "{albumUrl}": `${SITE_URL}/gallery/album/example`,
  "{date}": "20 December 2026",
  "{title}": "Bridal Makeup",
  "{business}": "Lovely Looks",
  "{url}": `${SITE_URL}/collection/example`,
  "{description}": "A complete bridal look.",
};

/** The message with example details in place of the {words}. */
function example(key: Key, template: string) {
  if (key === "category" || key === "collection") return fillTemplate(template, `${SITE_URL}/…`, samples["{name}"]);
  return Object.entries(samples).reduce((text, [word, sample]) => text.replaceAll(word, sample), template);
}

function Editor({ start, reload }: { start: Messages; reload: () => void }) {
  const [value, setValue] = useState(start);
  const [active, setActive] = useState<Key>("category");
  const [busy, setBusy] = useState(false);
  const current = fields.find((f) => f.key === active)!;
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        if (await attempt(() => api("settings/site", "PATCH", { messages: value }), "Saved. The website is updated.")) reload();
        setBusy(false);
      }}
    >
      <WithPreview
        preview={
          <div className={card}>
            <h2 className="text-sm font-bold">Preview: {current.title}</h2>
            <p className="mb-3 text-xs text-gray-500">{current.group === 2 ? "A visitor sends this to a friend. No phone number is added." : current.group ? "The customer sends this to you." : "You send this to the customer."}</p>
            <Bubble>{example(active, value[active]) || "Empty message"}</Bubble>
                      </div>
        }
      >
        {["Messages you send to customers", "Messages customers send to you", "Messages visitors share with friends"].map((title, group) => (
          <details key={title} open={group === 0} className={`${card} group sm:!p-5`}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-base font-bold [&::-webkit-details-marker]:hidden">{title}<ChevronDown size={18} aria-hidden="true" className="shrink-0 transition group-open:rotate-180" /></summary>
            <div className="mt-3 space-y-3">
            {fields.filter((f) => f.group === group).map((f) => (
              <div key={f.key} className={`rounded-2xl border p-3 transition ${active === f.key ? "border-purple-400 bg-[#fbf9fd]" : "border-[#ece6f1]"}`} onFocus={() => setActive(f.key)} onClick={() => setActive(f.key)}>
                <label className="block">
                  <span className="block text-sm font-semibold text-gray-800">{f.title}</span>
                  <span className="mb-2 block text-xs text-gray-500">{f.when}</span>
                  <textarea className={input} rows={2} value={value[f.key]} onChange={(e) => setValue({ ...value, [f.key]: e.target.value })} />
                </label>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-gray-500">Add:</span>
                  {f.words.map((word) => (
                    <button key={word} type="button" className="min-h-8 rounded-full bg-[#eadcf5] px-3 text-xs font-semibold text-[#4a1063] hover:bg-[#dfcbee]" onClick={() => setValue({ ...value, [f.key]: `${value[f.key].trimEnd()} ${word}` })}>
                      + {wordNames[word]}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            </div>
          </details>
        ))}
        <button className={`${primary} w-full sm:w-auto`} disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
      </WithPreview>
    </form>
  );
}

export default function MessageSettings() {
  const { data, error, loading, reload } = useApi<{ settings: SiteSettings }>("settings");
  return data ? <Editor start={data.settings.messages} reload={reload} /> : <State loading={loading} error={error} />;
}
