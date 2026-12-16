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
