/**
 * Starting ideas and word lists for the Beauty Assistant. Nothing here is shown to customers or
 * applied to a photograph by itself: the owner approves suggestions before they are created.
 */
export const SUGGESTED_DIMENSIONS = [
  { dimension: "service", label: "Service", question: "What service are you looking for?", options: ["Makeup", "Hairstyle", "Saree draping", "Nail art", "Facial"] },
  { dimension: "occasion", label: "Occasion", question: "What is the occasion?", options: ["Wedding", "Reception", "Engagement", "Party", "Baby shower", "Festival"] },
  { dimension: "technique", label: "Makeup technique", question: "Which makeup technique would you like?", options: ["HD", "Airbrush", "Matte", "Dewy", "Waterproof"] },
  { dimension: "style", label: "Makeup style", question: "Which makeup style do you prefer?", options: ["Traditional", "Modern", "Natural", "Bold", "Bridal"] },
  { dimension: "hairstyle", label: "Hairstyle type", question: "Which kind of hairstyle would you like?", options: ["Bun", "Braid", "Open hair", "Curls", "Half up"] },
] as const;

/** Words that mean the same thing. The first of each group is used when reporting a wish. */
export const SYNONYMS: string[][] = [
  ["makeup", "make up", "mua"],
  ["hairstyle", "hair style", "hair", "hairdo", "hair styling"],
  ["saree draping", "saree", "sari", "draping"],
  ["nail art", "nails", "manicure"],
  ["mehendi", "mehndi", "henna"],
  ["facial", "skin care"],
  ["wedding", "marriage", "muhurtham", "kalyanam", "shaadi"],
  ["bridal", "bride"],
  ["reception"],
  ["engagement", "nichayathartham", "betrothal"],
  ["party", "birthday"],
  ["baby shower", "seemantham", "valaikappu"],
  ["festival", "festive"],
  ["hd", "high definition"],
  ["airbrush", "air brush"],
  ["matte"],
  ["dewy", "glossy", "glowing"],
  ["waterproof", "water proof", "sweatproof"],
  ["traditional", "ethnic", "classic"],
  ["modern", "trendy", "contemporary", "western"],
  ["natural", "simple", "minimal", "nude"],
  ["bold", "glam", "heavy"],
  ["bun", "kondai", "updo"],
  ["braid", "plait", "jadai"],
  ["open hair", "loose hair"],
  ["curls", "curly", "waves"],
  ["half up", "half updo"],
];
