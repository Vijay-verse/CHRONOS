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
export type DashboardRange = "7D" | "30D" | "90D" | "1Y";
export type DashboardFrame = {
  id: string;
  caption: string;
  source?: "upload" | "library";
};
export type DashboardCheckIn = {
  date: string;
  mood: string;
  energy: number;
  note: string;
};
export type GrowthPillarKey =
  | "mind"
  | "reflection"
  | "goals"
  | "wellbeing"
  | "creativity"
  | "connection";
export const growthPillars: {
  key: GrowthPillarKey;
  label: string;
  hint: string;
  color: string;
}[] = [
  { key: "mind", label: "Mind", hint: "Notes & ideas", color: "#a78bfa" },
  {
    key: "reflection",
    label: "Clarity",
    hint: "Journal & quotes",
    color: "#67e8f9",
  },
  {
    key: "goals",
    label: "Momentum",
    hint: "Goals & steps",
    color: "#f5c26b",
  },
  {
    key: "wellbeing",
    label: "Energy",
    hint: "Check-ins & calm",
    color: "#6ee7b7",
  },
  {
    key: "creativity",
    label: "Craft",
    hint: "Photos & songs",
    color: "#fda4af",
  },
  {
    key: "connection",
    label: "Memory",
    hint: "Moments & dates",
    color: "#93c5fd",
  },
];
export const dashboardBoardIds = [
  "stats",
  "quickCapture",
  "graph",
  "growth",
  "goals",
  "checkin",
  "distribution",
  "cadence",
  "photos",
  "recent",
  "upcoming",
] as const;
export type DashboardBoardId = (typeof dashboardBoardIds)[number];
export type DashboardBoardSize = "third" | "half" | "two-thirds" | "full";
export type DashboardWidgets = Record<DashboardBoardId, boolean>;
export type DashboardLook = {
  range: DashboardRange;
  frameCount: 4 | 6 | 8;
  weeklyTarget: number;
  compact: boolean;
  widgets: DashboardWidgets;
  order: DashboardBoardId[];
  sizes: Record<DashboardBoardId, DashboardBoardSize>;
  frames: DashboardFrame[];
  pillarBoost: Record<GrowthPillarKey, number>;
  checkins: DashboardCheckIn[];
};
export const defaultDashboardSizes: Record<DashboardBoardId, DashboardBoardSize> = {
  stats: "full",
  quickCapture: "full",
  graph: "two-thirds",
  growth: "third",
  goals: "two-thirds",
  checkin: "third",
  distribution: "half",
  cadence: "half",
  photos: "full",
  recent: "half",
  upcoming: "half",
};
export const defaultDashboardLook: DashboardLook = {
  range: "30D",
  frameCount: 6,
  weeklyTarget: 7,
  compact: false,
  widgets: {
    stats: true,
    quickCapture: true,
    graph: true,
    growth: true,
    goals: true,
    checkin: true,
    distribution: true,
    cadence: true,
    photos: true,
    recent: true,
    upcoming: true,
  },
  order: [...dashboardBoardIds],
  sizes: { ...defaultDashboardSizes },
  frames: [],
  pillarBoost: {
    mind: 0,
    reflection: 0,
    goals: 0,
    wellbeing: 0,
    creativity: 0,
    connection: 0,
  },
  checkins: [],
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
export type ReminderRepeat = "none" | "daily" | "weekly" | "monthly";
export type CustomReminder = {
  id: string;
  title: string;
  date: string;
  time: string;
  repeat: ReminderRepeat;
  enabled: boolean;
  note: string;
};
export type NotificationPrefs = {
  enabled: boolean;
  goalDueAlerts: boolean;
  goalLeadDays: 0 | 1 | 3 | 7;
  dailyDigestEnabled: boolean;
  dailyDigestTime: string;
  sound: boolean;
  custom: CustomReminder[];
};
export const defaultNotificationPrefs: NotificationPrefs = {
  enabled: true,
  goalDueAlerts: true,
  goalLeadDays: 1,
  dailyDigestEnabled: false,
  dailyDigestTime: "09:00",
  sound: true,
  custom: [],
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
  dashboardView: defaultDashboardLook as DashboardLook,
  notifications: defaultNotificationPrefs as NotificationPrefs,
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
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function normalizeDashboardLook(value: unknown): DashboardLook {
  const s =
    value && typeof value === "object"
      ? (value as Partial<DashboardLook>)
      : {};
  const range: DashboardRange =
    s.range === "7D" || s.range === "30D" || s.range === "90D" || s.range === "1Y"
      ? s.range
      : defaultDashboardLook.range;
  const frameCount: 4 | 6 | 8 =
    s.frameCount === 4 || s.frameCount === 6 || s.frameCount === 8
      ? s.frameCount
      : defaultDashboardLook.frameCount;
  const weeklyTarget =
    typeof s.weeklyTarget === "number" && Number.isFinite(s.weeklyTarget)
      ? Math.min(50, Math.max(1, Math.round(s.weeklyTarget)))
      : defaultDashboardLook.weeklyTarget;
  const widgets: DashboardWidgets = {
    ...defaultDashboardLook.widgets,
    ...(s.widgets && typeof s.widgets === "object" ? s.widgets : {}),
  };
  const validSet = new Set<string>(dashboardBoardIds);
  const rawOrder = Array.isArray(s.order)
    ? s.order.filter(
        (id): id is DashboardBoardId =>
          typeof id === "string" && validSet.has(id),
      )
    : [];
  const seenOrder = new Set<DashboardBoardId>();
  const order: DashboardBoardId[] = [];
  for (const id of [...rawOrder, ...dashboardBoardIds]) {
    if (!seenOrder.has(id)) {
      seenOrder.add(id);
      order.push(id);
    }
  }
  const sizes: Record<DashboardBoardId, DashboardBoardSize> = {
    ...defaultDashboardSizes,
  };
  if (s.sizes && typeof s.sizes === "object") {
    for (const id of dashboardBoardIds) {
      const val = (s.sizes as Record<string, unknown>)[id];
      if (
        val === "third" ||
        val === "half" ||
        val === "two-thirds" ||
        val === "full"
      ) {
        sizes[id] = val;
      }
    }
  }
  const frames: DashboardFrame[] = Array.isArray(s.frames)
    ? s.frames
        .slice(0, 8)
        .filter(
          (f): f is DashboardFrame =>
            !!f &&
            typeof f === "object" &&
            typeof f.id === "string" &&
            (f.id === "" || uuidPattern.test(f.id)),
        )
        .map((f) => ({
          id: f.id,
          caption: typeof f.caption === "string" ? f.caption.slice(0, 80) : "",
          ...(f.source === "library" || f.source === "upload"
            ? { source: f.source }
            : {}),
        }))
    : [];
  const boostRaw =
    s.pillarBoost && typeof s.pillarBoost === "object" ? s.pillarBoost : {};
  const pillarBoost = { ...defaultDashboardLook.pillarBoost };
  for (const p of growthPillars) {
    const val = (boostRaw as Record<string, unknown>)[p.key];
    if (typeof val === "number" && Number.isFinite(val))
      pillarBoost[p.key] = Math.min(100, Math.max(0, Math.round(val)));
  }
  const checkins: DashboardCheckIn[] = Array.isArray(s.checkins)
    ? s.checkins
        .filter(
          (c): c is DashboardCheckIn =>
            !!c &&
            typeof c === "object" &&
            typeof c.date === "string" &&
            /^\d{4}-\d{2}-\d{2}$/.test(c.date),
        )
        .slice(0, 90)
        .map((c) => ({
          date: c.date,
          mood: typeof c.mood === "string" ? c.mood.slice(0, 24) : "Calm",
          energy:
            typeof c.energy === "number" && Number.isFinite(c.energy)
              ? Math.min(5, Math.max(1, Math.round(c.energy)))
              : 3,
          note: typeof c.note === "string" ? c.note.slice(0, 180) : "",
        }))
    : [];
  return {
    range,
    frameCount,
    weeklyTarget,
    compact: !!s.compact,
    widgets,
    order,
    sizes,
    frames,
    pillarBoost,
    checkins,
  };
}
export function normalizeNotificationPrefs(value: unknown): NotificationPrefs {
  const s =
    value && typeof value === "object"
      ? (value as Partial<NotificationPrefs>)
      : {};
  const goalLeadDays: 0 | 1 | 3 | 7 =
    s.goalLeadDays === 0 ||
    s.goalLeadDays === 1 ||
    s.goalLeadDays === 3 ||
    s.goalLeadDays === 7
      ? s.goalLeadDays
      : defaultNotificationPrefs.goalLeadDays;
  const dailyDigestTime =
    typeof s.dailyDigestTime === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(s.dailyDigestTime)
      ? s.dailyDigestTime
      : defaultNotificationPrefs.dailyDigestTime;
  const custom: CustomReminder[] = Array.isArray(s.custom)
    ? s.custom
        .slice(0, 40)
        .filter(
          (r): r is CustomReminder =>
            !!r &&
            typeof r === "object" &&
            typeof r.id === "string" &&
            r.id.length > 0 &&
            r.id.length <= 64 &&
            typeof r.title === "string" &&
            r.title.trim().length > 0 &&
            typeof r.date === "string" &&
            /^\d{4}-\d{2}-\d{2}$/.test(r.date) &&
            typeof r.time === "string" &&
            /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time),
        )
        .map((r) => ({
          id: r.id,
          title: r.title.trim().slice(0, 120),
          date: r.date,
          time: r.time,
          repeat:
            r.repeat === "daily" ||
            r.repeat === "weekly" ||
            r.repeat === "monthly"
              ? r.repeat
              : "none",
          enabled: r.enabled !== false,
          note: typeof r.note === "string" ? r.note.slice(0, 200) : "",
        }))
    : [];
  return {
    enabled: s.enabled !== false,
    goalDueAlerts: s.goalDueAlerts !== false,
    goalLeadDays,
    dailyDigestEnabled: !!s.dailyDigestEnabled,
    dailyDigestTime,
    sound: s.sound !== false,
    custom,
  };
}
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
    dashboardView: normalizeDashboardLook(source.dashboardView),
    notifications: normalizeNotificationPrefs(source.notifications),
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
