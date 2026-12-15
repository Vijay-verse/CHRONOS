import collection from "./philosophy.json";
import { type Entity, clean } from "./model";
import { create } from "./studio";
export type Line = {
  n: number;
  text: string;
  theme: string;
  section: string;
  note?: string;
  heading?: string;
  verse?: string;
  ref?: string;
};
export type Library = {
  title: string;
  rows: Line[];
  paths: Record<string, number[]>;
  closing: string[];
};
export const numberOf = (n: number) => String(n).padStart(3, "0");
export const source = (r: Line) =>
  r.ref ? r.ref + " · English rendering" : r.note || r.section;
export const displayLine = (r: Line) =>
  [r.verse, "“" + r.text + "”", source(r)].filter(Boolean).join("\n\n");
function normalize(s: string) {
  return s
    .normalize("NFC")
    .toLowerCase()
    .replace(/[’‘']/g, "")
    .replace(/[-–—]/g, " ");
}
export function matchesLine(r: Line, search: string) {
  const q = normalize(search).trim();
  if (!q) return true;
  if (/^#?\d{1,3}$/.test(q)) return Number(q.replace("#", "")) === r.n;
  const haystack = normalize(
    [
      r.text,
      r.verse,
      r.ref,
      r.note,
      r.section,
      r.heading,
      r.theme,
      "quote " + r.n + " " + numberOf(r.n),
    ].join(" "),
  );
  return q.split(/\s+/).every((word) => haystack.includes(word));
}
export function asEntry(r: Line) {
  const e = create("Quote", undefined, true);
  return {
    ...clean({
      ...e,
      title: "The philosophy of life · " + numberOf(r.n),
      content: r.text,
      tags: [r.theme, r.section],
      details: {
        Motivation: "yes",
        Loved: "yes",
        Author: source(r),
        Reading: String(r.n),
        Verse: r.verse || "",
        Paper: "lavender",
      },
    }),
    revision: 0,
  };
}
export function includesLine(e: Entity, r: Line) {
  return (
    e.kind === "Quote" &&
    (e.details.Reading === String(r.n) || e.content.trim() === r.text)
  );
}

export const book: Library = collection;
