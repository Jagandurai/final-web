import { ApiError } from "@/src/server/http/errors";
import { IMAGE_PURPOSES, blogSlug, htmlToText, type ImagePurpose } from "@/src/lib/blog";
import { SITE_URL } from "@/src/lib/shared";
import { getSettings } from "./settings.service";
import { readBlogSettings, cleanArticle } from "./blog.service";
import { publicCategories } from "./category.service";
import { generateJson } from "./groq";
import { plain } from "./sanitize";

type Body = Record<string, unknown>;

/** Verified facts only: everything comes from the saved settings, never from the model. */
async function business() {
  const [{ business: b, content }, blog] = await Promise.all([getSettings(), readBlogSettings()]);
  const services = content.services.map((s) => s.title).filter(Boolean);
  let galleries: { name: string; path: string }[] = [];
  try {
    galleries = (await publicCategories(false)).slice(0, 12).map((c) => ({ name: c.name, path: `/gallery/${c.slug}` }));
  } catch {}
  const links = [{ name: "Our services", path: "/service" }, { name: "Gallery of looks", path: "/gallery" }, { name: "Contact and appointments", path: "/contact" }, ...galleries];
  return { b, blog, services, links };
}

const FACTS = (x: Awaited<ReturnType<typeof business>>) =>
  `VERIFIED BUSINESS FACTS (the only facts you may state about the business):
- Name: ${x.b.name}, a beauty salon.
- Address: ${x.b.address}
- Phone: ${x.b.phone}
- Opening hours: ${x.b.hours}
- Services listed on the website: ${x.services.join(", ") || "none listed"}
- Service areas confirmed by the owner: ${x.blog.serviceAreas.join(", ") || "none confirmed (use only the town in the address)"}
- Website: ${SITE_URL}
- Pages you may link to (use exactly these relative paths): ${x.links.map((l) => `${l.name} -> ${l.path}`).join("; ")}`;

const RULES = `STRICT RULES:
- Never invent services, prices, offers, qualifications, awards, years of experience, customer names, testimonials, reviews, statistics or locations.
- Never claim guaranteed results. For skin or hair care, give general, cautious, non-medical advice and suggest consulting a dermatologist or doctor for skin conditions, allergies or medical concerns. No treatment or cure claims.
- Write for real customers: practical, specific, honest. No filler, no keyword stuffing, no repeated phrases.
- Do not claim the business ranks on Google or that this article improves rankings.
- Link only to the listed pages, as relative paths. No external links.
- Do not state that illustrative content is real customer work.`;

const LANG_NOTE = (language: string) =>
  language === "Tamil"
    ? "Write all article text, headings, excerpt and FAQs in natural, fluent Tamil (Tamil script). Keep the slug in lowercase English letters (a transliteration or English equivalent). SEO title and description in Tamil; keywords may mix Tamil and English phrases people actually search."
    : "Write in clear, natural English suited to customers in India.";

const wordsFor = (length: string) => ({ short: "at least 600", medium: "at least 1000", long: "at least 1500" })[length] ?? "at least 1000";

/** Keeps only links to allowed internal pages. */
function restrictLinks(html: string, allowed: string[]) {
  return html.replace(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, text: string) => {
    const path = href.replace(SITE_URL, "").split(/[?#]/)[0].replace(/\/$/, "") || "/";
    return allowed.includes(path) ? `<a href="${path}">${text}</a>` : text;
  });
}

const str = (v: unknown, max: number) => plain(v, max);
const strs = (v: unknown, max = 10, len = 80) => (Array.isArray(v) ? v : []).map((s) => str(s, len)).filter(Boolean).slice(0, max);

export async function generateBlog(body: Body) {
  const idea = str(body.idea, 500);
  if (!idea) throw new ApiError(400, "Enter a blog idea first");
  const x = await business();
  const language = body.language === "Tamil" ? "Tamil" : "English";
  const length = String(body.length ?? "medium");
  const system = `You are the senior content writer for a beauty salon website. You write helpful, honest, SEO-friendly articles for the salon's customers.
${FACTS(x)}
${RULES}
${LANG_NOTE(language)}
Return ONLY a JSON object with these keys:
"title" (a clear, natural title under 65 characters, not clickbait),
"slug" (lowercase english words separated by hyphens, 3-7 words),
"excerpt" (1-2 sentence summary, under 200 characters),
"contentHtml" (the complete article as HTML using only: h2, h3, p, ul, ol, li, strong, em, a, table/thead/tbody/tr/th/td, blockquote. NEVER use h1. Start with a short introduction paragraph, then logical H2 sections (H3 where helpful) with practical information and bullet lists where appropriate, then a conclusion with a natural, low-pressure invitation to book or enquire at the salon, linking to the relevant listed page. Add useful internal links to the listed pages where they fit naturally. Do not include the title or an FAQ section inside contentHtml),
"faqs" (0-5 objects {"question","answer"} only if genuinely useful to a customer; answers 1-3 sentences),
"seo" ({"title" under 60 characters, "description" 120-155 characters and unique, "primaryKeyword", "secondaryKeywords" (3-6 phrases), "relatedPhrases" (3-8 phrases people search)}),
"gbp" ({"postText" a friendly Google Business Profile post under 900 characters with no link inside, "cta" one of "Book", "Learn more", "Call now"}).`;
  const user = `Blog idea: ${idea}
Additional instructions: ${str(body.instructions, 1500) || "none"}
Category: ${str(body.category, 60) || "choose a suitable one"}
Target audience: ${str(body.audience, 100) || "general customers"}
Tone: ${str(body.tone, 60) || "warm and friendly"}
Article length: ${wordsFor(length)} words. Cover the topic in depth with 6-9 H2 sections, each with several full paragraphs or a detailed list. Do not number the headings.
Primary keyword (optional): ${str(body.primaryKeyword, 100) || "choose one"}
Secondary keywords (optional): ${strs(body.secondaryKeywords).join(", ") || "choose some"}
Use location phrases naturally only where they truly fit, and only locations from the verified facts.`;
  const result = await generateJson(system, user, { maxTokens: length === "long" ? 9000 : 7000, temperature: 0.6 });
  if (!result.ok) throw new ApiError(502, result.error);
  const d = result.data as Body;
  let html = restrictLinks(cleanArticle(String(d.contentHtml ?? "")), x.links.map((l) => l.path));
  // The model often stops short of the length asked for. One more call writes extra sections on
  // topics not yet covered (it cannot invent business facts), added before the closing section.
  const target = { short: 600, medium: 1000, long: 1500 }[length] ?? 1000;
  const have = htmlToText(html).split(" ").length;
  if (have > 100 && have < target * 0.85) {
    const headings = [...html.matchAll(/<h2>([\s\S]*?)<\/h2>/g)].map((m) => htmlToText(m[1]));
    const more = await generateJson(
      `You add sections to a salon blog article.\n${FACTS(x)}\n${RULES}\n${LANG_NOTE(language)}\nWrite ${target - have > 500 ? 4 : 3} NEW H2 sections, about ${Math.max(250, target - have)} words in total, on useful practical topics the article does not cover yet. Each has several full paragraphs and/or a detailed list. Do not repeat existing headings or content. Do not add a conclusion. Do not number headings. Use only: h2, h3, p, ul, ol, li, strong, em, a. Return ONLY JSON: {"sectionsHtml": "<the new sections>"}`,
      `Article title: ${str(d.title, 200) || idea}\nExisting headings: ${headings.join(" | ")}\nTopic: ${idea}`,
      { maxTokens: 6000, temperature: 0.6 },
    );
    if (more.ok) {
      const extra = restrictLinks(cleanArticle(String((more.data as Body).sectionsHtml ?? "")), x.links.map((l) => l.path));
      if (htmlToText(extra).split(" ").length > 120) {
        const last = html.lastIndexOf("<h2>");
        const closing = last > 0 && /conclusion|final|ready|book|next step|summary|wrap|takeaway/i.test(htmlToText(html.slice(last, html.indexOf("</h2>", last))));
        html = closing ? `${html.slice(0, last)}${extra}\n${html.slice(last)}` : `${html}\n${extra}`;
      }
    }
  }
  if (htmlToText(html).length < 300) throw new ApiError(502, "The AI did not return a complete article. Please try again.");
  const seo = (d.seo ?? {}) as Body;
  const gbp = (d.gbp ?? {}) as Body;
  const title = str(d.title, 200) || idea;
  return {
    title,
    slug: blogSlug(String(d.slug || title)) || blogSlug(idea),
    excerpt: str(d.excerpt, 400),
    contentHtml: html,
    faqs: (Array.isArray(d.faqs) ? d.faqs : []).slice(0, 5).map((f) => ({ question: str((f as Body)?.question, 200), answer: str((f as Body)?.answer, 1200) })).filter((f) => f.question && f.answer),
    seo: {
      title: str(seo.title, 120) || title, description: str(seo.description, 320) || str(d.excerpt, 320),
      primaryKeyword: str(seo.primaryKeyword, 100), secondaryKeywords: strs(seo.secondaryKeywords, 8), relatedPhrases: strs(seo.relatedPhrases, 12, 120),
    },
    gbp: { postText: str(gbp.postText, 1500), cta: ["Book", "Learn more", "Call now"].includes(String(gbp.cta)) ? String(gbp.cta) : "Learn more" },
    allowedLinks: x.links,
  };
}

const ACTIONS: Record<string, string> = {
  rewrite: "Rewrite the text so it reads better while keeping every fact and the same meaning.",
  readability: "Improve readability: shorter sentences, plainer words, clearer flow. Keep every fact.",
  shorten: "Shorten the text by roughly a third. Keep the key facts and structure.",
  expand: "Expand the text with more helpful, practical detail. Do not invent business facts, prices or claims.",
  grammar: "Fix grammar, spelling and punctuation only. Keep wording and meaning otherwise unchanged.",
};

export async function rewriteText(body: Body) {
  const action = String(body.action);
  if (!ACTIONS[action]) throw new ApiError(400, "Unknown action");
  const text = String(body.html ?? "").slice(0, 30_000);
  if (htmlToText(text).length < 3) throw new ApiError(400, "Select some text first");
  const x = await business();
  const language = body.language === "Tamil" ? "Tamil" : "English";
  const system = `You edit text for a beauty salon website.
${FACTS(x)}
${RULES}
${LANG_NOTE(language)}
${ACTIONS[action]} ${str(body.instruction, 300)}
Keep the same HTML structure types (headings stay headings, lists stay lists). Use only these tags: h2, h3, p, ul, ol, li, strong, em, a, table, thead, tbody, tr, th, td, blockquote. Never use h1.
Return ONLY JSON: {"html": "<the edited text as HTML>"}.`;
  const result = await generateJson(system, text, { maxTokens: 6000, temperature: 0.4 });
  if (!result.ok) throw new ApiError(502, result.error);
  const html = restrictLinks(cleanArticle(String((result.data as Body).html ?? "")), x.links.map((l) => l.path));
  if (!html) throw new ApiError(502, "The AI did not return any text. Please try again.");
  return { html };
}

/** Exact, machine-checked image requirements appended to every prompt so the client never has to guess. */
export function imageRequirements(purpose: ImagePurpose) {
  const s = IMAGE_PURPOSES[purpose];
  return [
    `Technical requirements:`,
    `- Image dimensions: ${s.width} × ${s.height} pixels.`,
    `- Aspect ratio: ${purpose === "social" ? "1200:630 (approximately 1.91:1)" : s.ratio}.`,
    `- Text in the image: none. Do not render any words, letters, captions or numbers.`,
    `- No logos, brand marks or watermarks.`,
    `- Photorealistic, professional beauty photography. This is an illustrative image and must not be presented as a real customer or completed salon work.`,
  ].join("\n");
}

export async function imagePrompt(body: Body) {
  const purpose = String(body.purpose) as ImagePurpose;
  if (!(purpose in IMAGE_PURPOSES)) throw new ApiError(400, "Choose what the image is for");
  const spec = IMAGE_PURPOSES[purpose];
  const x = await business();
  const title = str(body.title, 200) || str(body.idea, 300);
  if (!title) throw new ApiError(400, "Add a blog idea or title first");
  const where = purpose === "cover" ? "the blog cover image" : purpose === "article" ? `an image placed in the article section "${str(body.section, 150) || "main body"}"` : purpose === "social" ? "the social sharing preview (it may be cropped around the centre, keep the subject centred with space around it)" : "a Google Business Profile post image";
  const system = `You write image-generation prompts that a salon owner will paste into ChatGPT's image tool.
Salon: ${x.b.name}, a beauty salon (${x.services.slice(0, 8).join(", ")}).
Write ONE rich prompt in English (80-160 words) describing a single image. It must explicitly state: what the image contains; the main subject; visual composition and framing; lighting; background; colour palette (soft, elegant tones that suit a beauty brand); and a professional beauty photography style (camera, lens or studio style cues).
Do NOT include dimensions, ratio or text rules (they are added automatically). Do not mention any brand name, logo or on-image text. Do not describe real people by name. Keep the model generic and respectful. Avoid medical or before/after claims.
Return ONLY JSON: {"prompt": "..."}.`;
  const user = `Blog title: ${title}
Category: ${str(body.category, 60)}
Language of article: ${str(body.language, 20) || "English"}
Image is for: ${where}
Article summary: ${str(body.excerpt, 400)}
Article excerpt: ${htmlToText(String(body.contentHtml ?? "")).slice(0, 1500)}
Visual style preference: ${str(body.style, 150) || "clean, elegant, natural light"}`;
  const result = await generateJson(system, user, { maxTokens: 1800, timeoutMs: 30_000, temperature: 0.7 });
  if (!result.ok) throw new ApiError(502, result.error);
  const core = str((result.data as Body).prompt, 2500);
  if (core.length < 40) throw new ApiError(502, "The AI did not return a usable prompt. Please try again.");
  return { purpose, width: spec.width, height: spec.height, ratio: spec.ratio, prompt: `${core}\n\n${imageRequirements(purpose)}` };
}

export async function seoSuggest(body: Body) {
  const x = await business();
  const text = htmlToText(String(body.contentHtml ?? "")).slice(0, 3500);
  const title = str(body.title, 200);
  if (!title && !text) throw new ApiError(400, "Write the article first");
  const system = `You prepare search and social metadata for a beauty salon blog article.
${FACTS(x)}
${RULES}
${LANG_NOTE(body.language === "Tamil" ? "Tamil" : "English")}
No keyword stuffing. Return ONLY JSON: {"title" (under 60 chars), "description" (120-155 chars, unique, inviting, accurate), "slug" (3-7 english words, hyphenated), "primaryKeyword", "secondaryKeywords" (3-6), "relatedPhrases" (3-8 real search phrases, include location phrases only from the verified facts), "ogTitle" (under 70 chars), "ogDescription" (under 160 chars), "coverAlt" (describe a typical cover image for this article in under 125 chars, no "image of")}.`;
  const result = await generateJson(system, `Title: ${title}\nExcerpt: ${str(body.excerpt, 400)}\nPrimary keyword (if set): ${str(body.primaryKeyword, 100)}\nArticle:\n${text}`, { maxTokens: 1800, timeoutMs: 30_000, temperature: 0.3 });
  if (!result.ok) throw new ApiError(502, result.error);
  const d = result.data as Body;
  return {
    title: str(d.title, 120), description: str(d.description, 320), slug: blogSlug(String(d.slug ?? "")),
    primaryKeyword: str(d.primaryKeyword, 100), secondaryKeywords: strs(d.secondaryKeywords, 8), relatedPhrases: strs(d.relatedPhrases, 12, 120),
    ogTitle: str(d.ogTitle, 120), ogDescription: str(d.ogDescription, 320), coverAlt: str(d.coverAlt, 300),
  };
}

/** Text for the owner to copy into Google Business Profile by hand. Nothing is posted automatically. */
export async function gbpPost(body: Body) {
  const x = await business();
  const system = `You write short Google Business Profile posts for a beauty salon. Friendly, specific, no hype, no guaranteed results, no invented offers or prices, no hashtags spam (max 2). Under 900 characters. Do not include any link (it is added separately). End with a gentle call to action.
${FACTS(x)}
Return ONLY JSON: {"postText": "...", "cta": one of "Book", "Learn more", "Call now"}.
${LANG_NOTE(body.language === "Tamil" ? "Tamil" : "English")}`;
  const result = await generateJson(system, `Article title: ${str(body.title, 200)}\nSummary: ${str(body.excerpt, 400)}\nHighlights: ${htmlToText(String(body.contentHtml ?? "")).slice(0, 1200)}`, { maxTokens: 1500, timeoutMs: 30_000, temperature: 0.6 });
  if (!result.ok) throw new ApiError(502, result.error);
  const d = result.data as Body;
  return { postText: str(d.postText, 1500), cta: ["Book", "Learn more", "Call now"].includes(String(d.cta)) ? String(d.cta) : "Learn more" };
}

export const blogContext = async () => {
  const x = await business();
  return { links: x.links, gbpUrl: x.blog.gbpUrl, serviceAreas: x.blog.serviceAreas, business: { name: x.b.name, address: x.b.address, phone: x.b.phone }, siteUrl: SITE_URL };
};
