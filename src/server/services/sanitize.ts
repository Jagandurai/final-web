import sanitizeHtml from "sanitize-html";

const SAFE_HREF = /^(https?:\/\/|\/(?!\/)|#|mailto:|tel:)/i;
const SAFE_SRC = /^(https:\/\/|\/(?!\/))/i;

/** Allow-list only. Anything not listed (scripts, handlers, styles, iframes) is removed. */
export function sanitizeArticle(html: string): string {
  return sanitizeHtml(String(html ?? "").slice(0, 400_000), {
    allowedTags: ["h2", "h3", "h4", "p", "br", "strong", "b", "em", "i", "u", "ul", "ol", "li", "a", "blockquote", "hr", "table", "thead", "tbody", "tfoot", "tr", "th", "td", "figure", "figcaption", "img"],
    allowedAttributes: { a: ["href", "title", "target", "rel"], img: ["src", "alt", "width", "height"], th: ["colspan", "rowspan"], td: ["colspan", "rowspan"] },
    allowedSchemes: ["https", "http", "mailto", "tel"],
    allowProtocolRelative: false,
    // The editor may produce an H1 or divs; map them onto the article structure (the page title is the only H1).
    transformTags: {
      h1: "h2",
      b: "strong",
      i: "em",
      div: "p",
      a: (tag, attribs) => {
        const href = attribs.href ?? "";
        if (!SAFE_HREF.test(href)) return { tagName: "span", attribs: {} as Record<string, string> };
        const external = /^https?:\/\//i.test(href);
        return { tagName: "a", attribs: { href, ...(external && { target: "_blank", rel: "noopener noreferrer" }), ...(attribs.title && { title: attribs.title }) } };
      },
      img: (tag, attribs) => {
        if (!SAFE_SRC.test(attribs.src ?? "")) return { tagName: "span", attribs: {} as Record<string, string> };
        return { tagName: "img", attribs: { src: attribs.src, alt: attribs.alt ?? "" } as Record<string, string> };
      },
    },
    exclusiveFilter: (frame) => frame.tag === "span" && !frame.text.trim() && !frame.mediaChildren.length,
  }).trim();
}

/** Plain text only, for titles, descriptions and similar fields. */
export const plain = (value: unknown, max = 300) =>
  sanitizeHtml(String(value ?? ""), { allowedTags: [], allowedAttributes: {} }).replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim().slice(0, max);
