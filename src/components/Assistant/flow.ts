import type { Catalogue, Group, Look, Receipt, Service } from "@/src/lib/assistant";

/**
 * The approved conversation, as data: each step has one question and its choices.
 * Nothing here talks to the server or draws anything, and no service or gallery tag is written here.
 */

export type Step =
  | "menu" | "explore" | "beauty" | "beauty_done" | "occasion" | "role" | "pick" | "offer" | "both"
  | "gallery" | "looks" | "viewing" | "find" | "preference" | "hair_length" | "recommend"
  | "type" | "unlisted" | "date" | "time" | "name" | "phone" | "done";
export type Flow = "makeup" | "hairstyle" | "complete";

export type Data = {
  flow: Flow;
  /** The customer asked to be recommended, not to choose. */
  finding: boolean;
  /** The group whose services or looks are on screen. */
  group: Group;
  occasion: string;
  role: string;
  preference: string;
  hairLength: string;
  makeup: string;
  hairstyle: string;
  beauty: string;
  custom: string;
  date: string;
  slot: string;
  name: string;
  phone: string;
  /** Gallery section on screen, by category id. */
  section: string;
  look: string;
  /** Recommendations already shown, so another one is offered. */
  seen: string[];
  requestId: string;
};
export const EMPTY: Data = {
  flow: "makeup", finding: false, group: "makeup", occasion: "", role: "", preference: "", hairLength: "", makeup: "", hairstyle: "",
  beauty: "", custom: "", date: "", slot: "", name: "", phone: "", section: "", look: "", seen: [], requestId: "",
};

export type Effect =
  | { gallery: { params: Record<string, string[]>; liked?: boolean } }
  | { page: string };
export type Option = {
  label: string;
  to?: Step;
  set?: Partial<Data>;
  effect?: Effect;
  /** Opens the typing box instead of moving on. */
  type?: boolean;
  menu?: boolean;
  primary?: boolean;
};

export const MENU_GREETING = "Hi! 👋 Welcome to Lovely Looks. How can I help you today?";

/** What each main-menu key does; its wording comes from the owner's settings. */
const MENU: Record<string, Omit<Option, "label">> = {
  explore: { to: "explore" },
  makeup: { to: "occasion", set: { flow: "makeup", group: "makeup" } },
  hairstyle: { to: "occasion", set: { flow: "hairstyle", group: "hairstyle" } },
  gallery: { to: "gallery" },
  find: { to: "find" },
};
const followUp = (c: Catalogue, d: Data) => c.occasions.find((o) => o.label === d.occasion);
/** Where to go once the occasion and the role are known. */
export const afterRole = (d: Data): Step =>
  !d.finding ? "pick" : d.flow === "hairstyle" ? "hair_length" : d.occasion === "Party" ? (d.flow === "complete" ? "hair_length" : "recommend") : "preference";
export const needsRole = (c: Catalogue, d: Data) => Boolean(followUp(c, d)?.options.length);
const NOUN: Record<Group, string> = { beauty: "beauty", makeup: "makeup", hairstyle: "hairstyle" };

export const chosen = (d: Data) => [d.makeup, d.hairstyle, d.beauty].filter(Boolean);
const inGroup = (c: Catalogue, group: Group) => c.services.filter((s) => s.group === group);
export const serviceNamed = (c: Catalogue, name: string) => c.services.find((s) => s.name === name);
export const sectionFor = (c: Catalogue, group: Group) => c.gallery.find((g) => g.group === group);
const other: Option = { label: "Other", type: true };

/** Gallery filters for one or two looks: either section, never requiring a photograph to be in both. */
export function galleryParams(c: Catalogue, names: string[]): Record<string, string[]> {
  const services = names.map((n) => serviceNamed(c, n)).filter((s): s is Service => Boolean(s));
  if (services.length === 1) {
    const [s] = services;
    const root = sectionFor(c, s.group)?.root;
    if (s.look) return withRoot(root, s.look);
    return root ? { [root.key]: [root.value] } : {};
  }
  const out: Record<string, string[]> = {};
  for (const s of services) {
    const root = sectionFor(c, s.group)?.root;
    if (root) (out[root.key] ??= []).push(root.value);
  }
  return out;
}
/** A tag is narrowed to its section; a subcategory already says where it is. */
export function withRoot(root: Look | undefined, look: Look): Record<string, string[]> {
  if (!root || look.id === root.id) return { [look.key]: [look.value] };
  return look.key === root.key ? { [look.key]: [look.value] } : { [root.key]: [root.value], [look.key]: [look.value] };
}

/** The best available service for what the customer said: matched on its own name and description only. */
export function recommend(c: Catalogue, d: Data, group: "makeup" | "hairstyle"): Service | undefined {
  const words = [d.occasion, d.role, d.preference].join(" ").toLowerCase().match(/[a-z]{4,}/g) ?? [];
  const bridal = /bride/i.test(d.role);
  const score = (s: Service) => {
    const name = s.name.toLowerCase();
    const text = `${name} ${s.description.toLowerCase()}`;
    return words.reduce((n, w) => n + (name.includes(w) ? 3 : text.includes(w) ? 1 : 0), 0) + (name.includes("bridal") ? (bridal ? 6 : -6) : 0);
  };
  const pool = inGroup(c, group);
  const fresh = pool.filter((s) => !d.seen.includes(s.name));
  return [...(fresh.length ? fresh : pool)].sort((a, b) => score(b) - score(a))[0];
}
export const hasAnother = (c: Catalogue, d: Data) =>
  (d.flow === "hairstyle" ? (["hairstyle"] as const) : d.flow === "makeup" ? (["makeup"] as const) : (["makeup", "hairstyle"] as const))
    .some((g) => inGroup(c, g).some((s) => !d.seen.includes(s.name) && s.name !== d[g]));

export function question(step: Step, d: Data, c: Catalogue): string {
  switch (step) {
    case "menu": return c.greeting;
    case "explore": return "Which type of service are you looking for?";
    case "beauty": return "Which beauty service would you like?";
    case "beauty_done": return "Would you like to book an appointment for this service?";
    case "occasion": return d.finding ? "What would be the occasion? 💫" : "What occasion are you getting ready for?";
    case "role": return followUp(c, d)?.question || "Tell me a little more.";
    case "pick": return `${d.flow === "complete" && d[d.group === "makeup" ? "hairstyle" : "makeup"] ? "Great. " : ""}Which ${NOUN[d.group]} service would you like?`;
    case "offer": return d.group === "makeup" ? "Lovely choice! Would you like to add a hairstyle to complete your look?" : "Lovely choice! Would you like to add makeup to complete your look?";
    case "both": return `Beautiful pairing: ${d.makeup} with ${d.hairstyle}. What next?`;
    case "gallery": return "What would you like to explore?";
    case "looks": {
      const section = c.gallery.find((g) => g.root.id === d.section);
      return section?.looks.length ? `Which ${section.root.label.toLowerCase()} looks would you like to see?` : "Here is what you can browse.";
    }
    case "viewing": return d.look ? `You're viewing ${d.look}. What would you like to do next?` : "What would you like to do next?";
    case "find": return "What would you like help with today?";
    case "preference": return "What kind of makeup finish do you prefer?";
    case "hair_length": return "How long is your hair?";
    case "recommend": {
      const picks = [d.flow !== "hairstyle" && d.makeup, d.flow !== "makeup" && d.hairstyle].filter(Boolean);
      return picks.length
        ? `I'd recommend ${picks.join(" with ")}${d.occasion ? ` for your ${d.occasion.toLowerCase()}` : ""}. ✨`
        : "I don't have a matching service to suggest just now. Tell me what you have in mind.";
    }
    case "type": return "Type what you have in mind. I'd love to help!";
    case "unlisted": return "That isn't on our service list. Shall I send it to our team as a request? They will confirm whether it can be done.";
    case "date": return "Which date would you prefer?";
    case "time": return "What time would be convenient for you?";
    case "name": return "Perfect! May I know your name?";
    case "phone": return `Thank you, ${d.name}! What's your mobile number?`;
    case "done": return "";
  }
}

export function options(step: Step, d: Data, c: Catalogue): Option[] {
  const services = (group: Group, to: Step): Option[] => [
    ...inGroup(c, group).map((s) => ({ label: s.name, to, set: { [group]: s.name, custom: "", group } })),
    other,
  ];
  const view = (names: string[]): Option => ({ label: "View Selected Looks", effect: { gallery: { params: galleryParams(c, names) } } });
  const addOther = (group: "makeup" | "hairstyle"): Option => ({
    label: group === "makeup" ? "Add Makeup" : "Add Hairstyle", to: "pick", set: { group, flow: "complete" },
  });

  switch (step) {
    case "menu": return c.menu.flatMap(({ key, label }) => (MENU[key] ? [{ label, ...MENU[key] }] : []));
    case "explore": return [
      { label: "Beauty Services", to: "beauty", set: { group: "beauty" } },
      { label: "Makeup Services", to: "occasion", set: { flow: "makeup", group: "makeup" } },
      { label: "Hairstyle Services", to: "occasion", set: { flow: "hairstyle", group: "hairstyle" } },
      other,
    ];
    case "beauty": return services("beauty", "beauty_done");
    case "beauty_done": return [
      { label: "Book Appointment", to: "date", primary: true },
      { label: "Explore Other Services", to: "explore", set: { beauty: "" } },
    ];
    case "occasion": return [
      ...c.occasions.map(({ label }): Option => ({
        label,
        set: { occasion: label, role: "" },
        to: "role",
      })),
      other,
    ];
    case "role": return [
      ...(followUp(c, d)?.options ?? []).map((label): Option => ({ label, set: { role: label }, to: afterRole(d) })),
      other,
    ];
    case "pick": {
      const partner = d.group === "makeup" ? d.hairstyle : d.makeup;
      return services(d.group, partner ? "both" : "offer");
    }
    case "offer": {
      const mine = d.group === "makeup" ? d.makeup : d.hairstyle;
      return [
        { label: d.group === "makeup" ? "Book Makeup Only" : "Book Hairstyle Only", to: "date", primary: true },
        addOther(d.group === "makeup" ? "hairstyle" : "makeup"),
        { label: d.group === "makeup" ? "View Makeup Looks" : "View Hairstyle Looks", effect: { gallery: { params: galleryParams(c, [mine]) } } },
      ];
    }
    case "both": return [{ label: "Book Both Services", to: "date", primary: true }, view([d.makeup, d.hairstyle])];
    case "gallery": {
      const main = c.gallery.filter((g) => g.group);
      return [
        ...main.map((g): Option => ({ label: g.group === "makeup" ? "Makeup Looks" : "Hairstyles", to: "looks", set: { section: g.root.id, group: g.group!, flow: g.group! } })),
        ...c.gallery.filter((g) => !g.group).map((g): Option => ({ label: g.root.label, to: "looks", set: { section: g.root.id } })),
        other,
      ];
    }
    case "looks": {
      const section = c.gallery.find((g) => g.root.id === d.section);
      if (!section) return [other];
      const show = (label: string, params: Record<string, string[]>): Option => ({ label, set: { look: label }, effect: { gallery: { params } } });
      return [
        ...section.looks.map((l) => show(l.label, withRoot(section.root, l))),
        show(`All ${section.root.label} Looks`, { [section.root.key]: [section.root.value] }),
        other,
      ];
    }
    case "viewing": {
      const section = c.gallery.find((g) => g.root.id === d.section);
      const group = section?.group;
      // Booking is offered only for a real service; otherwise the customer picks one.
      const match = c.services.find((s) => s.look && s.look.label === d.look);
      return [
        { label: "Book Appointment", primary: true, to: match ? "offer" : group ? "occasion" : "explore", set: match && match.group !== "beauty" ? { [match.group]: match.name, group: match.group, flow: match.group } : group ? { flow: group, group } : {} },
        { label: "Change Filter", to: section ? "looks" : "gallery" },
        ...(group ? [{ label: group === "makeup" ? "Add Hairstyle" : "Add Makeup", to: "pick" as const, set: { group: (group === "makeup" ? "hairstyle" : "makeup") as Group, flow: "complete" as const } }] : []),
      ];
    }
    case "find": return [
      { label: "Find My Makeup Look", to: "occasion", set: { flow: "makeup", finding: true, group: "makeup" } },
      { label: "Find My Hairstyle", to: "occasion", set: { flow: "hairstyle", finding: true, group: "hairstyle" } },
      { label: "Find My Complete Look", to: "occasion", set: { flow: "complete", finding: true, group: "makeup" } },
    ];
    case "preference": return [
      ...c.preferences.map((label): Option => ({ label, set: { preference: label }, to: d.flow === "complete" ? "hair_length" : "recommend" })),
      { label: "Not Sure", set: { preference: "" }, to: d.flow === "complete" ? "hair_length" : "recommend" },
      other,
    ];
    case "hair_length": return ["Short", "Shoulder length", "Long", "Not Sure"].map((label) => ({ label, set: { hairLength: label }, to: "recommend" as const }));
    case "recommend": {
      const names = [d.flow !== "hairstyle" ? d.makeup : "", d.flow !== "makeup" ? d.hairstyle : ""].filter(Boolean);
      if (!names.length) return [other];
      return [
        { label: "View Recommended Looks", effect: { gallery: { params: galleryParams(c, names) } } },
        ...(names.length > 1
          ? [
              { label: "Book Both Services", to: "date" as const, primary: true },
              { label: "Book Makeup Only", to: "date" as const, set: { hairstyle: "" } },
              { label: "Book Hairstyle Only", to: "date" as const, set: { makeup: "" } },
            ]
          : [{ label: d.flow === "hairstyle" ? "Book Hairstyle Only" : "Book Makeup Only", to: "date" as const, primary: true }]),
        { label: "Suggest Another Look" },
        other,
      ];
    }
    case "unlisted": return [{ label: "Send my request", to: "date", primary: true }, { label: "Show available services", to: "explore", set: { custom: "" } }];
    case "done": return [{ label: "Main Menu", menu: true, primary: true }];
    default: return [];
  }
}

/** Choices that no longer fit after an earlier answer changes. */
export function tidy(before: Data, patch: Partial<Data>): Data {
  const next = { ...before, ...patch };
  if (patch.occasion !== undefined && patch.occasion !== before.occasion) Object.assign(next, { role: patch.role ?? "", preference: "", seen: [] });
  return next;
}

export type Saved = { step: Step; data: Data; history: Step[]; log: { role: "user" | "assistant"; text: string }[]; receipt: Receipt | null };
