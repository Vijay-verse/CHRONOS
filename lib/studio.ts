import { type Entity, blank, today } from "./model";
import { localPreview } from "./offline";
import { accountHeaders } from "./account";
export const pages = [
  "Dashboard",
  "Journal",
  "Notes",
  "Favorite things",
  "Goals",
  "Quotes",
  "Timeline",
  "Calendar",
  "Insights",
  "Archive",
] as const;
export type Page = (typeof pages)[number];
export type TabLook = {
  accent: string;
  layout: "Grid" | "List" | "Focus";
  density: "Compact" | "Relaxed" | "Spacious";
  columns: number;
  showMedia: boolean;
  showMeta: boolean;
  title: string;
  subtitle: string;
};
export const kinds = [
  "Note",
  "Journal",
  "Memory",
  "Favorite",
  "Goal",
  "Quote",
  "Song",
  "Photo",
  "Date",
] as const;
export type Kind = (typeof kinds)[number];
export const palettes = {
  eclipse: ["Eclipse", "#100e1a", "#c7b2ff", "#424063"],
  night: ["Midnight", "#191c2a", "#f3be76", "#6b563f"],
  ocean: ["Lagoon", "#07171e", "#71e6dd", "#255562"],
  ember: ["Ember", "#1c1117", "#ffa397", "#783f50"],
  ink: ["Graphite", "#0c0d10", "#dce1eb", "#434853"],
  paper: ["Sunlit paper", "#faf6eb", "#aa3b21", "#e3c694"],
  forest: ["Moss", "#e2eadd", "#316848", "#99b895"],
  lilac: ["Wisteria", "#f1ebf9", "#7944af", "#c0a1dd"],
};
export const defaultLook = {
  palette: "eclipse" as keyof typeof palettes,
  accent: "",
  heading: "Classic",
  size: 100,
  density: "Relaxed",
  corners: 18,
  columns: 3,
  layout: "Grid",
  sort: "Newest",
  cover: "Void",
  photo: "",
  intensity: 100,
  focus: 50,
  title: "My universe",
  subtitle: "Your memories, notes, and favorite things in one place.",
  stars: true,
  motion: true,
  collapsed: false,
  quote: true,
  tools: true,
  preview: true,
  landing: "Dashboard" as Page,
  contrast: 100,
  surface: "Glass" as "Glass" | "Solid" | "Minimal",
  tabs: {} as Record<Page, TabLook>,
};
export type Look = typeof defaultLook;
const tabDefault = (page: Page): TabLook => ({
  accent: "",
  layout: page === "Timeline" ? "List" : "Grid",
  density: "Relaxed",
  columns: page === "Quotes" ? 1 : 3,
  showMedia: true,
  showMeta: true,
  title: page,
  subtitle: "",
});
defaultLook.tabs = Object.fromEntries(
  pages.map((page) => [page, tabDefault(page)]),
) as Record<Page, TabLook>;
export function normalizeLook(value: unknown): Look {
  const source =
    value && typeof value === "object" ? (value as Partial<Look>) : {};
  const tabs = Object.fromEntries(
    pages.map((page) => [
      page,
      { ...tabDefault(page), ...(source.tabs?.[page] || {}) },
    ]),
  ) as Record<Page, TabLook>;
  return {
    ...defaultLook,
    ...source,
    contrast: typeof source.contrast === "number" ? source.contrast : 100,
    surface:
      source.surface === "Solid" || source.surface === "Minimal"
        ? source.surface
        : "Glass",
    tabs,
  };
}
export const covers: Record<string, string> = {
  Void: "/album/eclipse.webp",
  Mist: "/album/timeline.webp",
  Mountains: "/album/lake.webp",
  Dusk: "/album/sky.webp",
};
export const fonts: Record<string, string> = {
  Classic: '"Cormorant Garamond", Georgia, serif',
  Editorial: "Fraunces, Georgia, serif",
  Modern: '"DM Sans", sans-serif',
  Handwritten: "Caveat, cursive",
};
export function kind(e: Entity): Kind {
  if (kinds.includes(e.kind as Kind)) return e.kind as Kind;
  if (["Calendar event", "Birthday", "Anniversary"].includes(e.kind))
    return "Date";
  if (["Reflection", "Journal entry", "Diary"].includes(e.kind))
    return "Journal";
  if (
    e.modules.includes("Archive") ||
    [
      "Experience",
      "Milestone",
      "Conversation",
      "Travel",
      "Collection",
    ].includes(e.kind)
  )
    return "Memory";
  return "Note";
}
export function create(k: Kind, day = today(), motivation = false): Entity {
  const e = blank(
    k === "Goal"
      ? "Compass"
      : k === "Journal"
        ? "Mirror"
        : k === "Memory"
          ? "Archive"
          : undefined,
  );
  return {
    ...e,
    kind: k,
    event_date: day,
    details:
      motivation || k === "Quote"
        ? { Motivation: "yes" }
        : ({} as Record<string, string>),
  };
}
export const loved = (e: Entity) =>
  e.kind === "Favorite" || e.details.Loved === "yes";
export const motivated = (e: Entity) =>
  kind(e) === "Quote" || e.details.Motivation === "yes";
export const progress = (e: Entity) =>
  Math.min(
    100,
    Math.max(
      0,
      Number(e.details.Progress) || (e.details.Status === "Complete" ? 100 : 0),
    ),
  );
export const ids = (e: Entity) =>
  (e.details.Pictures || "")
    .split(",")
    .filter((id) => /^(?:pending-)?[0-9a-f-]{36}$/.test(id));
export const photo = (id: string) =>
  localPreview(id) || "/api/pictures?id=" + encodeURIComponent(id);
export const media = (id: string) =>
  localPreview(id) || "/api/media?id=" + encodeURIComponent(id);
export const shots = (e: Entity) =>
  e.id.startsWith("sample") && e.details.Example
    ? e.details.Example.split(",").map((x) => "/album/" + x + ".webp")
    : ids(e).map(photo);
export const safe = (s: string) => {
  try {
    const u = new URL(s);
    return /^https?:$/.test(u.protocol) ? u.href : "";
  } catch {
    return "";
  }
};
export const when = (d: string, full = false) =>
  new Date(d + "T12:00:00").toLocaleDateString("en-US", {
    day: "numeric",
    month: full ? "long" : "short",
    year: "numeric",
  });
export const format = (e: Entity) =>
  e.details.MediaType ||
  (e.source && /youtu(be\.com|\.be)|vimeo\.com/.test(e.source)
    ? "Video"
    : kind(e) === "Song" ||
        /open\.spotify\.com|music\.apple\.com|soundcloud\.com/i.test(e.source)
      ? "Music"
      : shots(e).length
        ? "Image"
        : "Text");
export function searchMatch(e: Entity, q: string) {
  const s = [
    e.title,
    e.content,
    e.kind,
    kind(e),
    e.source,
    e.event_date,
    when(e.event_date, true),
    format(e),
    ...e.tags,
    ...Object.values(e.details),
  ]
    .join(" ")
    .toLowerCase();
  return q
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((t) => s.includes(t));
}
export const hash = (p: Page) =>
  p === "Favorite things" ? "favorites" : p.toLowerCase();
export function pageFromHash() {
  const slug = window.location.hash.slice(1).toLowerCase();
  return (
    pages.find((p) => hash(p) === slug) ||
    (slug === "motivation" ? "Quotes" : slug === "home" ? "Dashboard" : null)
  );
}
export const uploadHeaders = () => ({
  "X-Chronos-Account": accountHeaders()["X-Chronos-Account"],
});
export async function compress(file: File) {
  if (file.size > 32 * 1024 * 1024) throw Error("Choose a photo up to 32 MB.");
  const img = await createImageBitmap(file).catch(() => {
    throw Error("Choose a JPEG, PNG or WebP image.");
  });
  try {
    const scale = Math.min(1, 1800 / Math.max(img.width, img.height)),
      c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * scale));
    c.height = Math.max(1, Math.round(img.height * scale));
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    for (const q of [0.93, 0.82, 0.65]) {
      const b = await new Promise<Blob | null>((r) =>
        c.toBlob(r, "image/jpeg", q),
      );
      if (b && b.size < 2200000) return b;
    }
    throw Error("Try a smaller photo.");
  } finally {
    img.close();
  }
}
export async function sendPhoto(blob: Blob) {
  const res = await fetch("/api/pictures", {
    method: "POST",
    headers: { ...uploadHeaders(), "Content-Type": "image/jpeg" },
    body: blob,
  });
  const obj = await res.json();
  if (!res.ok) throw Error(obj.error || "Image upload failed.");
  return obj.id as string;
}
export async function removeFile(url: string) {
  if (url.startsWith("blob:")) return true;
  const res = await fetch(url, { method: "DELETE", headers: uploadHeaders() });
  return res.ok;
}
export async function sendClip(file: File, report: (s: string) => void) {
  const step = 3 * 1024 * 1024;
  let id = "";
  try {
    for (let i = 0; i * step < file.size; i++) {
      report("Uploading " + Math.floor(((i * step) / file.size) * 100) + "%…");
      const res = await fetch(
        "/api/media?" +
          new URLSearchParams({ id, part: String(i), size: String(file.size) }),
        {
          method: "POST",
          headers: { ...uploadHeaders(), "Content-Type": file.type },
          body: file.slice(i * step, (i + 1) * step),
        },
      );
      const obj = await res.json();
      if (!res.ok) throw Error(obj.error || "Upload failed.");
      id = obj.id;
    }
    return id;
  } catch (e) {
    if (id) await removeFile(media(id)).catch(() => {});
    throw e;
  }
}
const demo: [
  string,
  string,
  string,
  string,
  Record<string, string>,
  string?,
][] = [
  [
    "Summer in Greece",
    "Memory",
    "2025-06-18",
    "Salt in my hair, a ferry at sunrise and a whole week with nowhere to be.",
    { Example: "coast,beach", Location: "Greece", Loved: "yes" },
  ],
  [
    "Little things I love",
    "Note",
    "2025-06-14",
    "1. Fresh sheets\n2. Coffee before sunrise\n3. Long train rides\n4. Songs on repeat",
    { Paper: "butter" },
  ],
  [
    "Space Song",
    "Song",
    "2025-06-12",
    "This one feels like driving home at dusk.",
    { Artist: "Beach House", Cover: "sky", Loved: "yes", Motivation: "yes" },
    "https://open.spotify.com/track/7H0ya83CMmgFcOhw0UB6ow",
  ],
  [
    "A weekend away",
    "Date",
    "2025-07-26",
    "Cabin booked. Bring the film camera and our old deck of cards.",
    { Paper: "rose", Location: "Lake Como" },
  ],
  [
    "Kyoto in spring",
    "Photo",
    "2025-04-03",
    "The quiet walk back through the old streets.",
    { Example: "city" },
  ],
  [
    "The perfect pour",
    "Favorite",
    "2025-03-30",
    "A little caf\u00e9 down a side street. Order the house blend.",
    { Example: "coffee" },
  ],
  [
    "Wildflower season",
    "Photo",
    "2025-03-18",
    "Color inspiration for the kitchen.",
    { Example: "flowers", Loved: "yes" },
  ],
  [
    "A place to return to",
    "Memory",
    "2025-03-01",
    "No signal. Just trees and a little mountain air.",
    { Example: "forest,lake" },
  ],
  [
    "Sunday plans",
    "Note",
    "2025-02-23",
    "Buy tulips, try a new recipe, finally finish that book.",
    { Paper: "sage" },
  ],
  [
    "At the lake",
    "Memory",
    "2025-02-14",
    "All the greens that summer.",
    { Example: "lake" },
  ],
  [
    "Golden hour",
    "Photo",
    "2025-02-10",
    "The sky on the way home.",
    { Example: "sky" },
  ],
  [
    "By the sea",
    "Memory",
    "2025-02-04",
    "One last swim before we left.",
    { Example: "beach" },
  ],
  [
    "Morning pages",
    "Journal",
    "2025-06-19",
    "I walked to the water before the city woke up. I want to keep this little pocket of time for myself.",
    { Mood: "Peaceful", Example: "lake" },
  ],
  [
    "Read 24 books",
    "Goal",
    "2025-06-17",
    "Spend the first half hour of Sunday morning with a book.",
    {
      Progress: "63",
      Status: "In progress",
      "Due date": "2025-12-31",
      Steps: "Pick the next book\nSet aside a reading hour",
      Checked: "0",
    },
  ],
  [
    "A little further",
    "Quote",
    "2025-06-17",
    "It does not matter how slowly you go as long as you do not stop.",
    { Motivation: "yes", Example: "forest", Paper: "sage" },
  ],
  [
    "A quiet start",
    "Quote",
    "2025-06-11",
    "The first hour of the day belongs to me.",
    { Motivation: "yes", Paper: "lavender" },
  ],
  [
    "Finish my photo book",
    "Goal",
    "2025-06-10",
    "Print our memories from the coast.",
    { Progress: "100", Status: "Complete", Paper: "sage" },
  ],
  [
    "Postcards",
    "Journal",
    "2025-06-10",
    "Found a box of postcards in the kitchen drawer. Each place brought back a different version of me.",
    { Mood: "Grateful", Paper: "rose" },
  ],
  [
    "Looking up",
    "Quote",
    "2025-06-05",
    "We are all in the gutter, but some of us are looking at the stars.",
    { Motivation: "yes", Author: "Oscar Wilde", Example: "sky" },
  ],
  [
    "Late nights",
    "Quote",
    "2025-06-01",
    "Make something small today.",
    { Motivation: "yes", Paper: "rose" },
  ],
  [
    "Start a sketchbook",
    "Goal",
    "2025-06-02",
    "One sketch, every day.",
    { Progress: "25", Status: "In progress", Paper: "rose" },
  ],
];
export const examples: Entity[] = demo.map(
  ([title, kind, event_date, content, details, source], i) => ({
    id: "sample" + i,
    title,
    kind,
    event_date,
    content,
    original: content,
    details,
    source: source || "",
    created_at: event_date,
    updated_at: event_date,
    revision: 1,
    ai_allowed: false,
    archived: false,
    tags: [],
    modules: [],
  }),
);
