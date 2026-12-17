"use client";

import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import Wizard, { type Step } from "../Wizard";
import PhotoInput, { photoSrc } from "../PhotoInput";
import { saveWithImages } from "../pendingImages";
import { api, ask, attempt, button, Check, danger, Field, input, State, useApi } from "../ui";
import { CONTENT_FORMS, type ContentFormKey } from "@/src/content/contentForms";
import type { SiteSettings } from "@/src/content/defaults";

type Content = SiteSettings["content"];
type Policy = SiteSettings["policies"]["terms"];
type Item = Record<string, string>;

// Every field of an entry: a new entry must send them all, or the server fills the gaps with sample text.
const ENTRY_FIELDS = { services: ["title", "description", "videoUrl"], testimonials: ["name", "post", "comment", "img"], faqs: ["question", "answer"], salonServices: ["name", "group", "gallery"] };

const photo = (value: string) => value && <img src={photoSrc(value, 200)} alt="" className="h-16 w-16 rounded-xl object-cover" />;
const short = (value: string) => value && <span className="line-clamp-3 whitespace-pre-line">{value}</span>;

function Text({ label, value, onChange, rows, hint, required }: { label: string; value: string; onChange: (v: string) => void; rows?: number; hint?: string; required?: boolean }) {
  return (
    <Field label={label} hint={hint} required={required}>
      {rows ? (
        <textarea className={input} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input className={input} value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </Field>
  );
}

const Box = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="space-y-3 rounded-2xl border border-[#e8def0] bg-[#fbf9fd] p-4">
    <p className="text-xs font-bold text-[#4a1063]">{title}</p>
    {children}
  </div>
);

/** Add, remove and reorder the entries of a list, editing the fields shown by `children`. */
function List<T>({ items, onChange, blank, noun, children }: { items: T[]; onChange: (items: T[]) => void; blank: T; noun: string; children: (item: T, set: (change: Partial<T>) => void) => ReactNode }) {
  const move = (from: number, to: number) => {
    const next = [...items];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
  };
  return (
    <>
      {items.map((item, i) => (
        <Box key={i} title={`${noun} ${i + 1}`}>
          {children(item, (change) => onChange(items.map((old, j) => (j === i ? { ...old, ...change } : old))))}
          <div className="flex justify-end gap-2">
            <button type="button" className={button} aria-label={`Move ${noun} ${i + 1} up`} disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowUp size={15} /></button>
            <button type="button" className={button} aria-label={`Move ${noun} ${i + 1} down`} disabled={i === items.length - 1} onClick={() => move(i, i + 1)}><ArrowDown size={15} /></button>
            <button type="button" className={danger} onClick={async () => (await ask(`Remove ${noun.toLowerCase()} ${i + 1}?`, "Remove")) && onChange(items.filter((_, j) => j !== i))}>
              <Trash2 size={15} aria-hidden="true" /> Remove
            </button>
          </div>
        </Box>
      ))}
      <button type="button" className={`${button} w-full !border-dashed`} onClick={() => onChange([...items, blank])}>
        <Plus size={15} aria-hidden="true" /> Add {noun.toLowerCase()}
      </button>
    </>
  );
}

function Editor({ form, settings }: { form: ContentFormKey; settings: SiteSettings }) {
  const policy = form === "terms" || form === "privacy" || form === "cancellation";
  const [start] = useState<Content | Policy>(() => (policy ? settings.policies[form] : settings.content));
  const [value, setValue] = useState(start);
  const content = value as Content;
  const doc = value as Policy;
  // Functional updates, so a photo that finishes uploading later does not undo newer typing.
  const set = (change: Partial<Content> | Partial<Policy>) => setValue((v) => ({ ...v, ...change }));

  /** A list step: the fields for `keys` of every entry, with add, remove and reorder. */
  const listStep = (title: string, name: "services" | "testimonials" | "faqs" | "salonServices", noun: string, fields: [key: string, label: string, kind?: "long" | "image"][], required?: string): Step => {
    const items = content[name] as Item[];
    return {
      title,
      validate: () => (required && items.some((item) => !item[required]?.trim()) ? `Fill in the ${required} of every ${noun.toLowerCase()}, or remove it.` : ""),
      summary: items.map((item, i) => [
        `${noun} ${i + 1}`,
        <span key={i} className="space-y-1">
          {fields.map(([key, , kind]) => (
            <span key={key} className="block">{kind === "image" ? photo(item[key]) : short(item[key])}</span>
          ))}
        </span>,
      ]),
      content: (
        <List items={items} noun={noun} blank={Object.fromEntries(ENTRY_FIELDS[name].map((k) => [k, ""]))} onChange={(next) => set({ [name]: next } as Partial<Content>)}>
          {(item, change) =>
            fields.map(([key, label, kind]) =>
              kind === "image" ? (
                <Field key={key} label={label}>
                  <PhotoInput value={item[key]} onChange={(v) => change({ [key]: v })} label="Photo" />
                </Field>
              ) : (
                <Text key={key} label={label} required={key === required} rows={kind === "long" ? 4 : undefined} value={item[key]} onChange={(v) => change({ [key]: v })} />
              ),
            )
          }
        </List>
      ),
    };
  };

  const textStep = (title: string, fields: [key: "welcomeText1" | "welcomeText2" | "footerAbout" | "contactIntro", label: string][], hint?: string): Step => ({
    title,
    hint,
    summary: fields.map(([key, label]) => [label, short(content[key])]),
    content: <>{fields.map(([key, label]) => <Text key={key} label={label} rows={5} value={content[key]} onChange={(v) => set({ [key]: v })} />)}</>,
  });

  const photoStep = (title: string, fields: [key: "heroImage" | "exclusiveImage" | "trialImage", label: string][], hint: string): Step => ({
    title,
    hint,
    summary: fields.map(([key, label]) => [label, photo(content[key])]),
    content: (
      <>
        {fields.map(([key, label]) => (
          <Field key={key} label={label}>
            <PhotoInput value={content[key]} onChange={(v) => set({ [key]: v })} label={label} />
          </Field>
        ))}
      </>
    ),
  });

  const steps: Record<ContentFormKey, () => Step[]> = {
    home: () => [
      photoStep("Main banner", [["heroImage", "Banner photograph"]], "The first photograph visitors see."),
      textStep("Welcome", [["welcomeText1", "First paragraph"], ["welcomeText2", "Second paragraph"]], "Your greeting on the home page."),
      photoStep("Feature photos", [["exclusiveImage", "Exclusive section"], ["trialImage", "Trial section"]], "The two highlighted sections."),
      {
        title: "Showcase",
        hint: "The row of photographs on the home page.",
        summary: [["Photographs", <span key="p" className="flex flex-wrap gap-2">{content.showcaseImages?.map((url, i) => <span key={i}>{photo(url)}</span>)}</span>]],
        content: (
          <List items={(content.showcaseImages ?? []).map((url) => ({ url }))} noun="Photograph" blank={{ url: "" }} onChange={(next) => set({ showcaseImages: next.map((n) => n.url) })}>
            {(item, change) => <PhotoInput value={item.url} onChange={(url) => change({ url })} label="Photograph" />}
          </List>
        ),
      },
    ],
    services: () => [
      listStep("Names", "services", "Service", [["title", "Service name"]], "title"),
      listStep("Descriptions", "services", "Service", [["title", "Service name"], ["description", "Description", "long"]]),
      listStep("Videos", "services", "Service", [["title", "Service name"], ["videoUrl", "Video link"]]),
      listStep("Beauty & hair", "salonServices", "Other service", [["name", "Service name"], ["group", "Type: beauty, makeup or hairstyle"], ["gallery", "Matching gallery tag (optional)"]], "name"),
    ],
    footer: () => [
      textStep("Footer", [["footerAbout", "About your salon"]], "Shown at the bottom of every page."),
      textStep("Contact page", [["contactIntro", "Introduction"]], "Shown above the contact form."),
    ],
    testimonials: () => [
      listStep("Customers", "testimonials", "Testimonial", [["name", "Customer name"], ["post", "Service"]], "name"),
      listStep("Reviews", "testimonials", "Testimonial", [["name", "Customer name"], ["comment", "What they said", "long"]]),
      listStep("Photos", "testimonials", "Testimonial", [["name", "Customer name"], ["img", "Photo", "image"]]),
    ],
    faqs: () => [
      listStep("Questions", "faqs", "Question", [["question", "Question"]], "question"),
      listStep("Answers", "faqs", "Question", [["question", "Question"], ["answer", "Answer", "long"]], "answer"),
    ],
    terms: () => policySteps(),
    privacy: () => policySteps(),
    cancellation: () => policySteps(),
  };

  function policySteps(): Step[] {
    return [
      {
        title: "Title",
        validate: () => (doc.title.trim() ? "" : "Give the page a title."),
        summary: [["Page title", doc.title]],
        content: <Text label="Page title" required value={doc.title} onChange={(title) => set({ title })} />,
      },
      {
        title: "Wording",
        hint: "Replace anything written in [SQUARE BRACKETS] with your own details.",
        summary: doc.sections.map((s) => [s.heading, short(s.body)]),
        content: (
          <List items={doc.sections} noun="Section" blank={{ heading: "", body: "" }} onChange={(sections) => set({ sections })}>
            {(item, change) => (
              <>
                <Text label="Heading" value={item.heading} onChange={(heading) => change({ heading })} />
                <Text label="Text" rows={4} value={item.body} onChange={(body) => change({ body })} />
              </>
            )}
          </List>
        ),
      },
      {
        title: "Publish",
        validate: () => (doc.approved && doc.sections.some((s) => /\[[^\]]+\]/.test(s.body)) ? "Some wording still has [SQUARE BRACKETS]. Fill those in, or leave the page unpublished." : ""),
        summary: [["Published on the website", doc.approved ? "Yes" : "No"]],
        content: <Check label="Published on the website" checked={doc.approved} onChange={(approved) => set({ approved })} />,
      },
    ];
  }

  return (
    <Wizard
      title={CONTENT_FORMS[form].title}
      backHref="/admin/content"
      dirty={JSON.stringify(value) !== JSON.stringify(start)}
      steps={steps[form]()}
      onSubmit={() => {
        // Only send what this form edits, so other forms' changes are left alone.
        const keys = { home: ["heroImage", "welcomeText1", "welcomeText2", "exclusiveImage", "trialImage", "showcaseImages"], services: ["services", "salonServices"], footer: ["footerAbout", "contactIntro"], testimonials: ["testimonials"], faqs: ["faqs"] };
        const body = policy ? { policies: { [form]: value } } : { content: Object.fromEntries(keys[form].map((k) => [k, content[k as keyof Content]])) };
        return attempt(() => saveWithImages(body, (resolved) => api("settings/content", "PATCH", resolved)), "Saved. The website is updated.");
      }}
    />
  );
}

export default function ContentForm({ form }: { form: ContentFormKey }) {
  const { data, error, loading } = useApi<{ settings: SiteSettings }>("settings");
  return data ? <Editor form={form} settings={data.settings} /> : <State loading={loading} error={error} />;
}
