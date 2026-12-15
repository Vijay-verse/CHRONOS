import {
  catalog,
  domains,
  suggest,
  today,
  type Domain,
  type Entity,
} from "./model";

export type CaptureHint = {
  label: string;
  value: string;
  module?: Domain;
  field?: string;
  apply: "tag" | "source" | "date" | "detail" | "kind";
};

export function inspectCapture(text: string) {
  const hints: CaptureHint[] = [];
  const matched = new Set(suggest(text));
  const tag = (value: string) => {
    if (
      value &&
      value.length <= 80 &&
      !hints.some(
        (h) =>
          h.apply === "tag" && h.value.toLowerCase() === value.toLowerCase(),
      )
    )
      hints.push({ label: "Tag", value, apply: "tag" });
  };
  const field = (module: Domain, key: string, value?: string) => {
    if (!value || value.length > 150 || !catalog[module].fields.includes(key))
      return;
    matched.add(module);
    hints.push({ label: key, field: key, value, module, apply: "detail" });
  };
  const sentence = (rx: RegExp) =>
    text
      .match(rx)?.[1]
      ?.split(/\s+(?:and|but|because|for|with|then)\s+/i)[0]
      .trim();
  const when = text
    .match(/\b(?:today|yesterday|tomorrow|\d{4}-\d{2}-\d{2})\b/i)?.[0]
    .toLowerCase();
  if (when) {
    const date = new Date();
    date.setDate(
      date.getDate() +
        (when === "tomorrow" ? 1 : when === "yesterday" ? -1 : 0),
    );
    const iso = when.includes("-") ? when : today(date);
    const valid = new Date(iso + "T00:00:00Z");
    if (
      Number.isFinite(valid.getTime()) &&
      valid.toISOString().slice(0, 10) === iso
    )
      hints.push({ label: "Event date", value: iso, apply: "date" });
  }
  const names = [
    "zero",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
  ];
  const duration = text
    .toLowerCase()
    .match(
      /\b(\d{1,4}(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|an?)\s*(hours?|hrs?|minutes?|mins?)\b/,
    );
  if (duration) {
    const n =
      Number(duration[1]) ||
      (/^an?$/.test(duration[1]) ? 1 : names.indexOf(duration[1]));
    const minutes = Math.round(n * (duration[2].startsWith("h") ? 60 : 1));
    if (minutes > 0 && minutes <= 1440)
      field(
        matched.has("Atlas")
          ? "Atlas"
          : matched.has("Compass")
            ? "Compass"
            : "Ascend",
        "Minutes",
        String(minutes),
      );
  }
  if (/\b(?:studied|study session)\b/i.test(text)) {
    matched.add("Atlas");
    hints.push({
      label: "Record type",
      module: "Atlas",
      value: "Study session",
      apply: "kind",
    });
  }
  const source = text
    .match(/https?:\/\/[^\s<>"']+/i)?.[0]
    .replace(/[.,;!?)]+$/, "");
  if (source && source.length <= 2000 && URL.canParse(source))
    hints.push({ label: "Source", value: source, apply: "source" });
  const topic = sentence(
    /\b(?:studied|learned about|read about)\s+([^.,!?\n#]{2,80})/i,
  );
  if (topic) tag(topic);
  const concept = sentence(
    /\b(?:understood|mastered|figured out)\s+([^.,!?\n#]{2,80})/i,
  );
  if (concept) {
    tag(concept);
    field("Atlas", "Concept understood", concept);
  }
  const gap = sentence(
    /\b(?:struggled with|stuck on|confused by)\s+([^.,!?\n#]{2,80})/i,
  );
  if (gap) {
    tag(gap);
    field("Atlas", "Needs review", gap);
    field("Compass", "Action plan", "Review " + gap);
  } else
    field(
      "Compass",
      "Action plan",
      sentence(/\b(?:need to|must|plan to)\s+([^.,!?\n#]{2,120})/i),
    );
  const interest = sentence(
    /\b(?:pursue|interested in|consider a career in)\s+([^.,!?\n#]{2,80})/i,
  );
  if (interest) {
    field("Genesis", "Interests", interest);
    matched.add("Horizon");
  }
  const person = text.match(
    /\b(?:met|with|called|visited|spoke to|talked to)\s+(\p{Lu}\p{Ll}{1,28}(?:\s+\p{Lu}\p{Ll}{1,28})?)\b/u,
  )?.[1];
  if (person) field("Archive", "People", person);
  for (const m of text.matchAll(/(?:^|\s)#([\p{L}\p{N}_-]{1,80})/gu)) {
    tag(m[1]);
    if (hints.length >= 16) break;
  }
  return { modules: domains.filter((d) => matched.has(d)), hints };
}

export function relatedEntries(record: Entity, rows: Entity[]) {
  const words = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .match(/[\p{L}\p{N}]{5,}/gu)
        ?.filter(
          (w) =>
            ![
              "their",
              "about",
              "after",
              "before",
              "during",
              "today",
              "where",
              "which",
              "there",
              "would",
              "while",
              "could",
              "other",
              "these",
              "those",
              "every",
              "through",
              "should",
              "think",
              "first",
              "still",
            ].includes(w),
        ) ?? [],
    );
  const own = words(record.title + " " + record.content.slice(0, 1000));
  const tags = new Set(record.tags.map((t) => t.toLowerCase()));
  return rows
    .map((row) => {
      const shared = row.tags.filter((t) => tags.has(t.toLowerCase()));
      const match = [
        ...words(row.title + " " + row.content.slice(0, 1000)),
      ].filter((t) => own.has(t));
      const score = shared.length * 5 + match.length;
      return {
        row,
        score,
        reason: shared.length
          ? "Shared tag · " + shared[0]
          : "Shared wording · " + match.slice(0, 2).join(", "),
      };
    })
    .filter((r) => r.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}
