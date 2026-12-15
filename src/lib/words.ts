import { SYNONYMS } from "@/src/content/assistantVocabulary";

export const normal = (text: string) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
const compact = (text: string) => normal(text).replaceAll(" ", "");

/** Edit distance where swapping two neighbouring letters counts once. */
function distance(a: string, b: string) {
  const rows = [Array.from({ length: b.length + 1 }, (_, i) => i)];
  for (let i = 1; i <= a.length; i++) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}

/** Short words must be exact; longer ones forgive a slip or two. */
function close(word: string, term: string) {
  const allowed = term.length >= 9 ? 2 : term.length >= 5 ? 1 : 0;
  return word === term || (allowed > 0 && Math.abs(word.length - term.length) <= allowed && word[0] === term[0] && distance(word, term) <= allowed);
}

/** Whether the message mentions the name, also when split differently ("make up") or misspelled. */
export function mentions(message: string, name: string) {
  const words = normal(message).trim().split(" ");
  const term = compact(name);
  if (!term) return false;
  return words.some((_, i) => [1, 2, 3].some((n) => i + n <= words.length && close(words.slice(i, i + n).join(""), term)));
}

/** The name itself plus everything that means the same. */
export function variants(name: string) {
  // "HD Makeup" should also match a message saying just "HD".
  const short = name.replace(/\s+(makeup|hairstyle|look|style)$/i, "");
  const own = [name, short];
  const group = SYNONYMS.find((g) => g.some((word) => own.some((o) => compact(o) === compact(word))));
  return [...own, ...(group ?? [])];
}

/** Known wishes in the message that none of the matched names covers. */
export function uncovered(message: string, matched: string[]) {
  const covered = new Set(matched.flatMap(variants).map(compact));
  return SYNONYMS.filter((group) => !group.some((w) => covered.has(compact(w))) && group.some((w) => mentions(message, w))).map((g) => g[0]);
}
