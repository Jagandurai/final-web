/** Builds the WhatsApp text from what the customer actually chose. */
export type EnquiryContext = {
  service?: string;
  category?: string;
  /** Already formatted for reading. */
  eventDate?: string;
  count?: number;
  collectionUrl?: string;
  albumUrl?: string;
};
export type EnquiryForm = { name?: string; date?: string; service?: string; notes?: string };

export function buildEnquiry(template: string, context: EnquiryContext, form: EnquiryForm = {}) {
  const values: Record<string, string> = {
    service: form.service || context.service || "",
    category: context.category ?? "",
    date: form.date || context.eventDate || "",
    count: context.count ? String(context.count) : "",
    collectionUrl: context.collectionUrl ?? "",
    albumUrl: context.albumUrl ?? "",
  };
  const used = new Set<string>();
  // A line that mentions something the customer did not provide is left out.
  const lines = template.split("\n").flatMap((line) => {
    const names = [...line.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).filter((name) => name in values);
    if (names.some((name) => !values[name])) return [];
    names.forEach((name) => used.add(name));
    return [line.replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all)];
  });
  const extra = (
    [
      ["Name", form.name, ""],
      ["Service", values.service, "service"],
      ["Event date", values.date, "date"],
      ["Category", values.category, "category"],
      ["Selected photos", values.count, "count"],
      ["Requirements", form.notes, ""],
      ["Collection", values.collectionUrl, "collectionUrl"],
      ["Album", values.albumUrl, "albumUrl"],
    ] as const
  ).flatMap(([label, value, key]) => (value && !used.has(key) ? [`${label}: ${value}`] : []));
  return [lines.join("\n").trim(), extra.join("\n")].filter(Boolean).join("\n\n");
}
