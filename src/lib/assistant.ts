/** Shapes shared by the Beauty Assistant and its server. */
export type Group = "beauty" | "makeup" | "hairstyle";
/** One gallery filter the gallery really has: the address parameter and its value. */
export type Look = { id: string; label: string; key: string; value: string };
export type Service = { name: string; group: Group; description: string; look?: Look };
export type Catalogue = {
  services: Service[];
  gallery: { group: "makeup" | "hairstyle" | null; root: Look; looks: Look[] }[];
  /** Wording the owner controls in admin. */
  greeting: string;
  menu: { key: string; label: string }[];
  occasions: { label: string; question: string; options: string[] }[];
  preferences: string[];
  useAi: boolean;
};
export type Understood = {
  intent: "book" | "gallery" | "find" | "services" | "another" | "change_date" | "menu" | "back" | "off_topic" | "other";
  services: string[];
  looks: string[];
  groups: Group[];
  occasion: string;
  role: string;
  date: string;
  source: "" | "favourites" | "lookbook";
};
export type Receipt = { reference: string; services: string; name: string; phone: string; date: string; slot: string; confirmed: boolean };
