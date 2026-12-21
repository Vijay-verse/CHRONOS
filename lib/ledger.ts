import { type DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { ledger as original, mutations as oldWrites } from "./album-ledger";
export { initialize, readPrefs, RequestError } from "./album-ledger";
export const mutations = new Set([...oldWrites, "appearance"]);
const tabSettings = z
  .record(
    z.string(),
    z.object({
      accent: z.union([z.literal(""), z.string().regex(/^#[a-fA-F0-9]{6}$/)]),
      layout: z.enum(["Grid", "List", "Focus"]),
      density: z.enum(["Compact", "Relaxed", "Spacious"]),
      columns: z.int().min(1).max(4),
      showMedia: z.boolean(),
      showMeta: z.boolean(),
      title: z.string().max(40),
      subtitle: z.string().max(110),
    }),
  )
  .optional()
  .default({});
const boardIdSchema = z.enum([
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
]);
const boardSizeSchema = z.enum(["third", "half", "two-thirds", "full"]);
const dashboardSettings = z
  .object({
    range: z.enum(["7D", "30D", "90D", "1Y"]),
    frameCount: z.union([z.literal(4), z.literal(6), z.literal(8)]),
    weeklyTarget: z.int().min(1).max(50),
    compact: z.boolean(),
    widgets: z.object({
      stats: z.boolean(),
      quickCapture: z.boolean(),
      graph: z.boolean(),
      growth: z.boolean(),
      goals: z.boolean(),
      photos: z.boolean(),
      checkin: z.boolean(),
      upcoming: z.boolean(),
      recent: z.boolean(),
      distribution: z.boolean().optional().default(true),
      cadence: z.boolean().optional().default(true),
    }),
    order: z.array(boardIdSchema).max(16).optional(),
    sizes: z.record(z.string(), boardSizeSchema).optional(),
    frames: z
      .array(
        z.object({
          id: z.union([z.literal(""), z.uuid()]),
          caption: z.string().max(80),
          source: z.enum(["upload", "library"]).optional(),
        }),
      )
      .max(8),
    pillarBoost: z.object({
      mind: z.int().min(0).max(100),
      reflection: z.int().min(0).max(100),
      goals: z.int().min(0).max(100),
      wellbeing: z.int().min(0).max(100),
      creativity: z.int().min(0).max(100),
      connection: z.int().min(0).max(100),
    }),
    checkins: z
      .array(
        z.object({
          date: z.iso.date(),
          mood: z.string().max(24),
          energy: z.int().min(1).max(5),
          note: z.string().max(180),
        }),
      )
      .max(90),
  })
  .optional();
const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const notificationSettings = z
  .object({
    enabled: z.boolean(),
    goalDueAlerts: z.boolean(),
    goalLeadDays: z.union([z.literal(0), z.literal(1), z.literal(3), z.literal(7)]),
    dailyDigestEnabled: z.boolean(),
    dailyDigestTime: timeOfDay,
    sound: z.boolean(),
    custom: z
      .array(
        z.object({
          id: z.string().min(1).max(64),
          title: z.string().trim().min(1).max(120),
          date: z.iso.date(),
          time: timeOfDay,
          repeat: z.enum(["none", "daily", "weekly", "monthly"]),
          enabled: z.boolean(),
          note: z.string().max(200),
        }),
      )
      .max(40),
  })
  .optional();
const settings = z.object({
  palette: z.enum([
    "eclipse",
    "night",
    "ocean",
    "forest",
    "paper",
    "lilac",
    "ember",
    "ink",
  ]),
  accent: z.union([z.literal(""), z.string().regex(/^#[a-fA-F0-9]{6}$/)]),
  heading: z.enum(["Classic", "Editorial", "Modern", "Handwritten"]),
  size: z.int().min(90).max(125),
  density: z.enum(["Compact", "Relaxed", "Spacious"]),
  corners: z.int().min(0).max(30),
  columns: z.int().min(2).max(4),
  layout: z.enum(["Grid", "List"]),
  sort: z.enum(["Newest", "Oldest", "Event date", "A–Z"]),
  cover: z.enum(["Void", "Mist", "Mountains", "Dusk", "None", "Personal"]),
  photo: z.union([z.literal(""), z.uuid()]),
  intensity: z.int().min(10).max(100),
  focus: z.int().min(0).max(100),
  contrast: z.int().min(80).max(120).optional().default(100),
  surface: z.enum(["Glass", "Solid", "Minimal"]).optional().default("Glass"),
  title: z.string().max(40),
  subtitle: z.string().max(110),
  stars: z.boolean(),
  motion: z.boolean(),
  collapsed: z.boolean(),
  quote: z.boolean(),
  tools: z.boolean(),
  preview: z.boolean(),
  landing: z.enum([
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
  ]),
  tabs: tabSettings,
  dashboardView: dashboardSettings,
  notifications: notificationSettings,
});
export function ledger(
  db: DatabaseSync,
  action: string,
  p: Record<string, unknown>,
): unknown {
  if (action === "appearance") {
    const data = settings.parse(p.settings);
    db.prepare(
      "update account set prefs=json_set(prefs,'$.appearance',json(?))",
    ).run(JSON.stringify(data));
    return true;
  }
  if (action === "preferences") {
    const previous = db.prepare("select prefs from account").get();
    const out = original(db, action, p);
    const prefs = JSON.parse(String(previous?.prefs || "{}"));
    if (prefs.appearance)
      db.prepare(
        "update account set prefs=json_set(prefs,'$.appearance',json(?))",
      ).run(JSON.stringify(prefs.appearance));
    if (prefs.palette)
      db.prepare("update account set prefs=json_set(prefs,'$.palette',?)").run(
        prefs.palette,
      );
    return out;
  }
  if (action === "photoUnused" || action === "mediaUnused") {
    const id = z.uuid().parse(p.id);
    return (
      !db
        .prepare("select 1 from entities where instr(body,?)>0 limit 1")
        .get(id) &&
      !db
        .prepare("select 1 from account where instr(prefs,?)>0 limit 1")
        .get(id)
    );
  }
  return original(db, action, p);
}
