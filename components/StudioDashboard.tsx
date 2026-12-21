/* eslint-disable @next/next/no-img-element */
import { useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  Circle,
  EyeOff,
  Flame,
  GripVertical,
  Heart,
  ImagePlus,
  LayoutGrid,
  Minus,
  Move,
  Music2,
  PieChart,
  Plus,
  Quote,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Target,
  Trash2,
  TrendingUp,
  Upload,
  X,
} from "lucide-react";
import { type Entity, clean, today } from "@/lib/model";
import { call } from "@/lib/account";
import {
  type DashboardBoardId,
  type DashboardBoardSize,
  type DashboardCheckIn,
  type DashboardFrame,
  type DashboardLook,
  type DashboardRange,
  type GrowthPillarKey,
  type Kind,
  type Page,
  compress,
  dashboardBoardIds,
  defaultDashboardLook,
  defaultDashboardSizes,
  growthPillars,
  ids,
  kind,
  loved,
  photo,
  progress,
  removeFile,
  sendPhoto,
  shots,
} from "@/lib/studio";
import Modal from "./Modal";

const MOODS = [
  "Calm",
  "Focused",
  "Energized",
  "Grateful",
  "Reflective",
  "Tired",
] as const;

const SAMPLE_FRAMES: { src: string; caption: string }[] = [
  { src: "/album/coast.webp", caption: "Salt air & horizon" },
  { src: "/album/sky.webp", caption: "Golden hour" },
  { src: "/album/coffee.webp", caption: "Quiet mornings" },
  { src: "/album/forest.webp", caption: "Clear mind" },
  { src: "/album/flowers.webp", caption: "Spring bloom" },
  { src: "/album/lake.webp", caption: "Still water" },
  { src: "/album/city.webp", caption: "Evening walk" },
  { src: "/album/dusk.webp", caption: "Slow down" },
];

const KIND_META: Record<Kind, { label: string; color: string }> = {
  Journal: { label: "Journal", color: "#67e8f9" },
  Note: { label: "Notes", color: "#a78bfa" },
  Goal: { label: "Goals", color: "#f5c26b" },
  Memory: { label: "Memories", color: "#93c5fd" },
  Photo: { label: "Photos", color: "#fda4af" },
  Quote: { label: "Quotes", color: "#c4b5fd" },
  Song: { label: "Songs", color: "#6ee7b7" },
  Date: { label: "Dates", color: "#f9a8d4" },
  Favorite: { label: "Favorites", color: "#fb7185" },
};

const QUICK_KINDS: { kind: Kind; label: string; icon: typeof BookOpen }[] = [
  { kind: "Journal", label: "Journal", icon: BookOpen },
  { kind: "Note", label: "Note", icon: StickyNote },
  { kind: "Goal", label: "Goal", icon: Target },
  { kind: "Memory", label: "Memory", icon: Camera },
  { kind: "Photo", label: "Photo", icon: ImagePlus },
  { kind: "Quote", label: "Quote", icon: Quote },
  { kind: "Song", label: "Song", icon: Music2 },
  { kind: "Date", label: "Date", icon: CalendarDays },
];

const WIDGET_LABELS: { key: DashboardBoardId; label: string; hint: string }[] = [
  { key: "stats", label: "Telemetry strip", hint: "Entries, streak, goals & sparklines" },
  { key: "quickCapture", label: "Quick capture bar", hint: "One-click add buttons" },
  { key: "graph", label: "Usage graph", hint: "Curve, bars, 12-week heatmap" },
  { key: "growth", label: "Personal growth", hint: "6-pillar radar & weekly target" },
  { key: "goals", label: "Goals center", hint: "Live progress & step toggles" },
  { key: "checkin", label: "Daily check-in", hint: "Mood, energy & daily note" },
  { key: "distribution", label: "Category mix", hint: "Interactive donut chart" },
  { key: "cadence", label: "Weekly rhythm", hint: "Day-of-week bars & energy trend" },
  { key: "photos", label: "Small photo frames", hint: "Personal vision & moment slots" },
  { key: "recent", label: "Recent highlights", hint: "Latest entries strip" },
  { key: "upcoming", label: "Coming up", hint: "Dates & upcoming deadlines" },
];

const SIZE_OPTIONS: { value: DashboardBoardSize; label: string }[] = [
  { value: "third", label: "⅓" },
  { value: "half", label: "½" },
  { value: "two-thirds", label: "⅔" },
  { value: "full", label: "Full" },
];

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function parseISO(day: string): Date {
  return new Date(day + "T12:00:00");
}

function addDays(day: string, delta: number): string {
  const d = parseISO(day);
  d.setDate(d.getDate() + delta);
  return (
    d.getFullYear() +
    "-" +
    String(d.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(d.getDate()).padStart(2, "0")
  );
}

function diffDays(from: string, to: string): number {
  return Math.round((parseISO(to).getTime() - parseISO(from).getTime()) / 86400000);
}

function shortDate(day: string): string {
  return parseISO(day).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function smoothPath(points: { x: number; y: number }[]): string {
  if (!points.length) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function kindIcon(k: Kind) {
  switch (k) {
    case "Journal":
      return BookOpen;
    case "Note":
      return StickyNote;
    case "Goal":
      return Target;
    case "Memory":
      return Camera;
    case "Photo":
      return ImagePlus;
    case "Quote":
      return Quote;
    case "Song":
      return Music2;
    case "Date":
      return CalendarDays;
    default:
      return Heart;
  }
}

export default function StudioDashboard({
  entries,
  dashboard,
  guest,
  loading,
  updateDashboard,
  openEntry,
  updateEntry,
  addKind,
  navigate,
  requestAuth,
  notify,
}: {
  entries: Entity[];
  dashboard: DashboardLook;
  guest: boolean;
  loading: boolean;
  updateDashboard: (patch: Partial<DashboardLook>) => void;
  openEntry: (e: Entity) => void;
  updateEntry: (e: Entity) => void;
  addKind: (k?: Kind) => void;
  navigate: (p: Page, f?: string) => void;
  requestAuth: () => void;
  notify: (msg: string) => void;
}) {
  const [chartMode, setChartMode] = useState<"activity" | "bars" | "heatmap">("activity");
  const [arrange, setArrange] = useState(false);
  const [dragId, setDragId] = useState<DashboardBoardId | null>(null);
  const [overId, setOverId] = useState<DashboardBoardId | null>(null);
  const [hoverDonut, setHoverDonut] = useState<Kind | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hoverHeat, setHoverHeat] = useState<string | null>(null);
  const [hoverPillar, setHoverPillar] = useState<GrowthPillarKey | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [activeSlot, setActiveSlot] = useState<number | null>(null);
  const [slotCaption, setSlotCaption] = useState("");
  const [uploading, setUploading] = useState(false);
  const [slotError, setSlotError] = useState("");
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [goalBusyId, setGoalBusyId] = useState("");
  const [moodDraft, setMoodDraft] = useState<string | null>(null);
  const [energyDraft, setEnergyDraft] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const realToday = today();
  // In guest sample view, anchor the graph window to the latest sample record date
  // so visitors immediately see the full graph instead of an empty window.
  const anchorDay = useMemo(() => {
    if (!guest || !entries.length) return realToday;
    const latest = entries.reduce(
      (max, e) => (e.event_date > max ? e.event_date : max),
      realToday,
    );
    const hasRecent = entries.some((e) => diffDays(e.event_date, realToday) <= 30 && diffDays(e.event_date, realToday) >= 0);
    return hasRecent ? realToday : latest;
  }, [guest, entries, realToday]);

  const checkinsMap = useMemo(() => {
    const map = new Map<string, DashboardCheckIn>();
    for (const c of dashboard.checkins) map.set(c.date, c);
    return map;
  }, [dashboard.checkins]);

  const todayCheckIn = checkinsMap.get(realToday);
  const currentMood = moodDraft ?? todayCheckIn?.mood ?? "Calm";
  const currentEnergy = energyDraft ?? todayCheckIn?.energy ?? 4;
  const currentNote = noteDraft ?? todayCheckIn?.note ?? "";

  // Map date -> entries array
  const byDay = useMemo(() => {
    const map = new Map<string, Entity[]>();
    for (const e of entries) {
      const d = /^\d{4}-\d{2}-\d{2}$/.test(e.event_date) ? e.event_date : realToday;
      const list = map.get(d);
      if (list) list.push(e);
      else map.set(d, [e]);
    }
    return map;
  }, [entries, realToday]);

  // All active dates (entries + check-ins)
  const activeDates = useMemo(() => {
    const set = new Set<string>(byDay.keys());
    for (const c of dashboard.checkins) set.add(c.date);
    return Array.from(set).sort();
  }, [byDay, dashboard.checkins]);

  const streaks = useMemo(() => {
    if (!activeDates.length) return { current: 0, best: 0 };
    const set = new Set(activeDates);
    let current = 0;
    let cursor = set.has(anchorDay) ? anchorDay : addDays(anchorDay, -1);
    while (set.has(cursor)) {
      current++;
      cursor = addDays(cursor, -1);
    }
    let best = 0;
    let run = 0;
    let prev = "";
    for (const d of activeDates) {
      if (prev && diffDays(prev, d) === 1) run++;
      else run = 1;
      if (run > best) best = run;
      prev = d;
    }
    return { current, best };
  }, [activeDates, anchorDay]);

  const rangeDays =
    dashboard.range === "7D"
      ? 7
      : dashboard.range === "30D"
        ? 30
        : dashboard.range === "90D"
          ? 90
          : 365;

  const series = useMemo(() => {
    const start = addDays(anchorDay, -(rangeDays - 1));
    if (rangeDays <= 30) {
      const buckets: {
        label: string;
        from: string;
        to: string;
        count: number;
        kinds: Partial<Record<Kind, number>>;
      }[] = [];
      for (let i = 0; i < rangeDays; i++) {
        const d = addDays(start, i);
        const list = byDay.get(d) || [];
        const hasCheckIn = checkinsMap.has(d) ? 1 : 0;
        const kinds: Partial<Record<Kind, number>> = {};
        for (const e of list) {
          const k = kind(e);
          kinds[k] = (kinds[k] || 0) + 1;
        }
        buckets.push({
          label: shortDate(d),
          from: d,
          to: d,
          count: list.length + hasCheckIn,
          kinds,
        });
      }
      return buckets;
    }
    // Aggregate 90D into 15 buckets of 6 days, 1Y into 12 monthly buckets
    if (rangeDays === 90) {
      const step = 6;
      const buckets = [];
      for (let i = 0; i < rangeDays; i += step) {
        const from = addDays(start, i);
        const to = addDays(start, Math.min(rangeDays - 1, i + step - 1));
        let count = 0;
        const kinds: Partial<Record<Kind, number>> = {};
        for (let j = i; j < Math.min(rangeDays, i + step); j++) {
          const d = addDays(start, j);
          const list = byDay.get(d) || [];
          count += list.length + (checkinsMap.has(d) ? 1 : 0);
          for (const e of list) {
            const k = kind(e);
            kinds[k] = (kinds[k] || 0) + 1;
          }
        }
        buckets.push({ label: shortDate(from), from, to, count, kinds });
      }
      return buckets;
    }
    // 1Y: 12 monthly buckets ending at anchorDay's month
    const endDate = parseISO(anchorDay);
    const buckets = [];
    for (let m = 11; m >= 0; m--) {
      const d = new Date(endDate.getFullYear(), endDate.getMonth() - m, 1);
      const ym =
        d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
      const label = d.toLocaleDateString("en-US", { month: "short" });
      let count = 0;
      const kinds: Partial<Record<Kind, number>> = {};
      for (const e of entries) {
        if (e.event_date.startsWith(ym)) {
          count++;
          const k = kind(e);
          kinds[k] = (kinds[k] || 0) + 1;
        }
      }
      for (const c of dashboard.checkins) {
        if (c.date.startsWith(ym)) count++;
      }
      buckets.push({ label, from: ym + "-01", to: ym + "-31", count, kinds });
    }
    return buckets;
  }, [anchorDay, rangeDays, byDay, checkinsMap, entries, dashboard.checkins]);

  const windowStats = useMemo(() => {
    const start = addDays(anchorDay, -(rangeDays - 1));
    const prevStart = addDays(start, -rangeDays);
    const prevEnd = addDays(start, -1);
    let total = 0;
    let prevTotal = 0;
    const kindCounts: Partial<Record<Kind, number>> = {};
    for (const e of entries) {
      if (e.event_date >= start && e.event_date <= anchorDay) {
        total++;
        const k = kind(e);
        kindCounts[k] = (kindCounts[k] || 0) + 1;
      } else if (e.event_date >= prevStart && e.event_date <= prevEnd) {
        prevTotal++;
      }
    }
    for (const c of dashboard.checkins) {
      if (c.date >= start && c.date <= anchorDay) total++;
      else if (c.date >= prevStart && c.date <= prevEnd) prevTotal++;
    }
    const delta =
      prevTotal === 0
        ? total > 0
          ? 100
          : 0
        : Math.round(((total - prevTotal) / prevTotal) * 100);
    const breakdown = (Object.entries(kindCounts) as [Kind, number][]).sort(
      (a, b) => b[1] - a[1],
    );
    return { total, prevTotal, delta, breakdown };
  }, [anchorDay, rangeDays, entries, dashboard.checkins]);

  // 12-week heatmap ending on anchorDay
  const heatmapDays = useMemo(() => {
    const totalCells = 84;
    const start = addDays(anchorDay, -(totalCells - 1));
    const cells = [];
    for (let i = 0; i < totalCells; i++) {
      const d = addDays(start, i);
      const list = byDay.get(d) || [];
      const ci = checkinsMap.get(d);
      const count = list.length + (ci ? 1 : 0);
      cells.push({ date: d, count, mood: ci?.mood });
    }
    return cells;
  }, [anchorDay, byDay, checkinsMap]);

  // Goals stats & sorted list
  const goals = useMemo(() => {
    return entries
      .filter((e) => kind(e) === "Goal")
      .sort((a, b) => {
        const doneA = progress(a) === 100 ? 1 : 0;
        const doneB = progress(b) === 100 ? 1 : 0;
        if (doneA !== doneB) return doneA - doneB;
        const dueA = a.details["Due date"] || "9999-12-31";
        const dueB = b.details["Due date"] || "9999-12-31";
        return dueA.localeCompare(dueB) || b.updated_at.localeCompare(a.updated_at);
      });
  }, [entries]);

  const goalSummary = useMemo(() => {
    if (!goals.length) return { avg: 0, done: 0, active: 0 };
    const done = goals.filter((g) => progress(g) === 100).length;
    const avg = Math.round(
      goals.reduce((sum, g) => sum + progress(g), 0) / goals.length,
    );
    return { avg, done, active: goals.length - done };
  }, [goals]);

  // Week progress vs target
  const weekCount = useMemo(() => {
    const start = addDays(anchorDay, -6);
    let n = 0;
    for (const e of entries) {
      if (e.event_date >= start && e.event_date <= anchorDay) n++;
    }
    for (const c of dashboard.checkins) {
      if (c.date >= start && c.date <= anchorDay) n++;
    }
    return n;
  }, [anchorDay, entries, dashboard.checkins]);

  // Personal growth 6 pillars computed from real records + manual calibration
  const pillarScores = useMemo(() => {
    const countKind = (ks: Kind[]) =>
      entries.filter((e) => ks.includes(kind(e))).length;
    const avgEnergy = dashboard.checkins.length
      ? dashboard.checkins.reduce((s, c) => s + c.energy, 0) /
        dashboard.checkins.length
      : 0;
    const raw: Record<GrowthPillarKey, { base: number; count: number; detail: string }> = {
      mind: {
        base: Math.min(100, countKind(["Note"]) * 18),
        count: countKind(["Note"]),
        detail: `${countKind(["Note"])} notes saved`,
      },
      reflection: {
        base: Math.min(100, countKind(["Journal", "Quote"]) * 16),
        count: countKind(["Journal", "Quote"]),
        detail: `${countKind(["Journal"])} journal · ${countKind(["Quote"])} quotes`,
      },
      goals: {
        base: goals.length ? goalSummary.avg : 0,
        count: goals.length,
        detail: goals.length
          ? `${goalSummary.done}/${goals.length} complete`
          : "No goals yet",
      },
      wellbeing: {
        base: dashboard.checkins.length
          ? Math.min(
              100,
              Math.round((avgEnergy / 5) * 65 + Math.min(35, dashboard.checkins.length * 7)),
            )
          : countKind(["Journal"]) > 0
            ? Math.min(60, countKind(["Journal"]) * 20)
            : 0,
        count: dashboard.checkins.length,
        detail: dashboard.checkins.length
          ? `${dashboard.checkins.length} check-ins · avg ${avgEnergy.toFixed(1)}/5`
          : "Log a check-in below",
      },
      creativity: {
        base: Math.min(100, (countKind(["Photo", "Song"]) + entries.filter((e) => shots(e).length > 0).length) * 14),
        count: countKind(["Photo", "Song"]),
        detail: `${entries.filter((e) => shots(e).length > 0).length} visual · ${countKind(["Song"])} songs`,
      },
      connection: {
        base: Math.min(100, (countKind(["Memory", "Date", "Favorite"]) + entries.filter(loved).length) * 12),
        count: countKind(["Memory", "Date", "Favorite"]),
        detail: `${countKind(["Memory"])} memories · ${entries.filter(loved).length} loved`,
      },
    };
    return growthPillars.map((p) => {
      const boost = dashboard.pillarBoost[p.key] || 0;
      const score = Math.min(100, Math.max(boost, Math.round(raw[p.key].base + boost * 0.35)));
      return {
        ...p,
        score,
        auto: raw[p.key].base,
        boost,
        detail: raw[p.key].detail,
      };
    });
  }, [entries, goals, goalSummary, dashboard.checkins, dashboard.pillarBoost]);

  const growthScore = Math.round(
    pillarScores.reduce((s, p) => s + p.score, 0) / pillarScores.length,
  );

  // Month delta for telemetry
  const thisMonthCount = useMemo(() => {
    const start = addDays(anchorDay, -29);
    return (
      entries.filter((e) => e.event_date >= start && e.event_date <= anchorDay).length +
      dashboard.checkins.filter((c) => c.date >= start && c.date <= anchorDay).length
    );
  }, [anchorDay, entries, dashboard.checkins]);

  // Existing photo library from user's entries for quick frame picking
  const libraryPhotos = useMemo(() => {
    const seen = new Set<string>();
    const list: { id: string; title: string; url: string }[] = [];
    for (const e of entries) {
      for (const pid of ids(e)) {
        if (seen.has(pid)) continue;
        seen.add(pid);
        list.push({ id: pid, title: e.title, url: photo(pid) });
      }
    }
    return list;
  }, [entries]);

  // Upcoming dates & goal deadlines
  const upcoming = useMemo(() => {
    const items: { id: string; entry: Entity; date: string; label: string; k: Kind }[] = [];
    for (const e of entries) {
      const k = kind(e);
      if (k === "Goal" && progress(e) < 100 && e.details["Due date"]) {
        items.push({
          id: e.id + "-due",
          entry: e,
          date: e.details["Due date"],
          label: "Goal due",
          k,
        });
      } else if (k === "Date" && e.event_date >= anchorDay) {
        items.push({
          id: e.id + "-date",
          entry: e,
          date: e.event_date,
          label: e.details.Location || "Event",
          k,
        });
      }
    }
    return items.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
  }, [entries, anchorDay]);

  const recentEntries = useMemo(() => {
    return [...entries]
      .sort(
        (a, b) =>
          b.event_date.localeCompare(a.event_date) ||
          b.updated_at.localeCompare(a.updated_at),
      )
      .slice(0, 5);
  }, [entries]);

  // Goal mutation helper (persists directly to Supabase via existing "save" action)
  async function mutateGoal(goal: Entity, nextDetails: Record<string, string>, msg: string) {
    if (guest) {
      requestAuth();
      return;
    }
    if (goalBusyId) return;
    setGoalBusyId(goal.id);
    try {
      const record = {
        ...clean({
          ...goal,
          details: nextDetails,
        }),
        revision: goal.revision,
      };
      const saved = await call<Entity>("save", { record });
      updateEntry(saved);
      notify(msg);
    } catch (e) {
      notify((e as Error).message || "Could not update goal");
    } finally {
      setGoalBusyId("");
    }
  }

  function nudgeGoal(goal: Entity, delta: number) {
    const next = Math.min(100, Math.max(0, progress(goal) + delta));
    const status = next === 100 ? "Complete" : next === 0 ? "Planned" : "In progress";
    void mutateGoal(
      goal,
      { ...goal.details, Progress: String(next), Status: status },
      next === 100 ? "Goal completed!" : `Progress updated to ${next}%`,
    );
  }

  function toggleGoalStep(goal: Entity, idx: number) {
    const steps = (goal.details.Steps || "").split("\n").filter(Boolean);
    const checked = new Set(
      (goal.details.Checked || "").split(",").filter(Boolean),
    );
    const key = String(idx);
    if (checked.has(key)) checked.delete(key);
    else checked.add(key);
    const pct = steps.length
      ? Math.round((checked.size / steps.length) * 100)
      : progress(goal);
    const status = pct === 100 ? "Complete" : pct === 0 ? "Planned" : "In progress";
    void mutateGoal(
      goal,
      {
        ...goal.details,
        Checked: Array.from(checked).join(","),
        Progress: String(pct),
        Status: status,
      },
      checked.has(key) ? "Step checked off" : "Step reopened",
    );
  }

  function saveCheckIn() {
    if (guest) {
      requestAuth();
      return;
    }
    const entry: DashboardCheckIn = {
      date: realToday,
      mood: currentMood,
      energy: currentEnergy,
      note: currentNote.trim().slice(0, 180),
    };
    const rest = dashboard.checkins.filter((c) => c.date !== realToday);
    updateDashboard({ checkins: [entry, ...rest].slice(0, 90) });
    setMoodDraft(null);
    setEnergyDraft(null);
    setNoteDraft(null);
    notify("Daily check-in saved");
  }

  // Photo frames helpers
  const frameSlots: (DashboardFrame | null)[] = useMemo(() => {
    return Array.from({ length: dashboard.frameCount }, (_, i) => {
      const f = dashboard.frames[i];
      return f && f.id ? f : null;
    });
  }, [dashboard.frameCount, dashboard.frames]);

  function openSlotPicker(idx: number) {
    if (guest) {
      requestAuth();
      return;
    }
    setSlotError("");
    setSlotCaption(dashboard.frames[idx]?.caption || "");
    setActiveSlot(idx);
  }

  function saveSlot(idx: number, frame: DashboardFrame | null) {
    const prev = dashboard.frames[idx];
    const nextFrames = Array.from(
      { length: Math.max(dashboard.frameCount, dashboard.frames.length, idx + 1) },
      (_, i) => dashboard.frames[i] || { id: "", caption: "" },
    ).slice(0, 8);
    nextFrames[idx] = frame || { id: "", caption: "" };
    // Trim trailing empty slots
    while (nextFrames.length && !nextFrames[nextFrames.length - 1].id) {
      nextFrames.pop();
    }
    updateDashboard({ frames: nextFrames });
    // Only delete an uploaded photo if no entry and no other frame references it
    if (
      prev?.id &&
      prev.source === "upload" &&
      prev.id !== frame?.id &&
      !nextFrames.some((f) => f.id === prev.id) &&
      !entries.some((e) => ids(e).includes(prev.id))
    ) {
      setTimeout(() => {
        void removeFile(photo(prev.id)).catch(() => {});
      }, 600);
    }
  }

  async function handleFrameUpload(file: File | undefined) {
    if (!file || activeSlot === null) return;
    setUploading(true);
    setSlotError("");
    try {
      const blob = await compress(file);
      const id = await sendPhoto(blob);
      saveSlot(activeSlot, {
        id,
        caption: slotCaption.trim().slice(0, 80),
        source: "upload",
      });
      setActiveSlot(null);
      notify("Photo added to your dashboard");
    } catch (e) {
      setSlotError((e as Error).message || "Upload failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  // Activity chart geometry
  const W = 680;
  const H = 220;
  const padL = 32;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxVal = Math.max(2, ...series.map((s) => s.count));
  const chartPoints = series.map((s, i) => ({
    x:
      series.length <= 1
        ? padL + plotW / 2
        : padL + (i / (series.length - 1)) * plotW,
    y: padT + plotH - (s.count / maxVal) * plotH,
    ...s,
  }));
  const lineD = smoothPath(chartPoints);
  const areaD = chartPoints.length
    ? `${lineD} L ${chartPoints[chartPoints.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${chartPoints[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
    : "";
  const yTicks = [0, Math.round(maxVal / 2), maxVal];
  const labelStride = Math.max(1, Math.ceil(series.length / 7));
  const hovered = hoverIdx !== null ? chartPoints[hoverIdx] : null;

  // Radar geometry
  const RC = 128;
  const RR = 84;
  const radarVerts = pillarScores.map((p, i) => {
    const angle = (Math.PI * 2 * i) / pillarScores.length - Math.PI / 2;
    const r = (Math.max(12, p.score) / 100) * RR;
    return {
      ...p,
      angle,
      ox: RC + Math.cos(angle) * RR,
      oy: RC + Math.sin(angle) * RR,
      lx: RC + Math.cos(angle) * (RR + 22),
      ly: RC + Math.sin(angle) * (RR + 22),
      px: RC + Math.cos(angle) * r,
      py: RC + Math.sin(angle) * r,
    };
  });
  const radarPoly = radarVerts.map((v) => `${v.px.toFixed(1)},${v.py.toFixed(1)}`).join(" ");
  const activePillar =
    pillarScores.find((p) => p.key === hoverPillar) ||
    [...pillarScores].sort((a, b) => b.score - a.score)[0];

  const weekPct = Math.min(100, Math.round((weekCount / Math.max(1, dashboard.weeklyTarget)) * 100));
  const ringR = 26;
  const ringC = 2 * Math.PI * ringR;
  const w = dashboard.widgets;

  const filledFramesCount = guest
    ? Math.min(dashboard.frameCount, SAMPLE_FRAMES.length)
    : frameSlots.filter(Boolean).length;

  // Layout order & resize helpers (persisted in Supabase appearance.dashboardView)
  const boardOrder: DashboardBoardId[] = useMemo(() => {
    const valid = new Set<DashboardBoardId>(dashboardBoardIds);
    const seen = new Set<DashboardBoardId>();
    const out: DashboardBoardId[] = [];
    for (const id of [...(dashboard.order || []), ...dashboardBoardIds]) {
      if (valid.has(id) && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    return out;
  }, [dashboard.order]);

  const visibleOrder = boardOrder.filter((id) => w[id]);

  function reorderBoard(fromId: DashboardBoardId, toId: DashboardBoardId) {
    if (fromId === toId) return;
    const next = [...boardOrder];
    const fromIdx = next.indexOf(fromId);
    const toIdx = next.indexOf(toId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    updateDashboard({ order: next });
  }

  function moveBoard(id: DashboardBoardId, delta: -1 | 1) {
    const visIdx = visibleOrder.indexOf(id);
    const swapId = visibleOrder[visIdx + delta];
    if (!swapId) return;
    reorderBoard(id, swapId);
  }

  function setBoardSize(id: DashboardBoardId, size: DashboardBoardSize) {
    updateDashboard({
      sizes: {
        ...defaultDashboardSizes,
        ...dashboard.sizes,
        [id]: size,
      },
    });
  }

  // Category Mix Donut dataset (across all entries)
  const donutData = useMemo(() => {
    const counts = new Map<Kind, number>();
    for (const e of entries) {
      const k = kind(e);
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    const total = sorted.reduce((s, [, n]) => s + n, 0);
    const circ = 2 * Math.PI * 52;
    const slices: {
      kind: Kind;
      label: string;
      color: string;
      count: number;
      pct: number;
      dash: number;
      offset: number;
    }[] = [];
    let offset = 0;
    for (const [k, n] of sorted) {
      const pct = total ? (n / total) * 100 : 0;
      const len = total ? (n / total) * circ : 0;
      slices.push({
        kind: k,
        label: KIND_META[k]?.label || k,
        color: KIND_META[k]?.color || "#a78bfa",
        count: n,
        pct,
        dash: Math.max(2, len - (sorted.length > 1 ? 3 : 0)),
        offset: -offset,
      });
      offset += len;
    }
    return { total, circ, slices };
  }, [entries]);

  // Weekly rhythm (Mon–Sun) bar chart dataset
  const weekdayData = useMemo(() => {
    const counts = [0, 0, 0, 0, 0, 0, 0];
    for (const e of entries) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(e.event_date)) continue;
      const day = (parseISO(e.event_date).getDay() + 6) % 7; // Mon=0..Sun=6
      counts[day]++;
    }
    for (const c of dashboard.checkins) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(c.date)) continue;
      const day = (parseISO(c.date).getDay() + 6) % 7;
      counts[day]++;
    }
    const max = Math.max(1, ...counts);
    const peakIdx = counts.indexOf(Math.max(...counts));
    return { counts, max, peakIdx, total: counts.reduce((a, b) => a + b, 0) };
  }, [entries, dashboard.checkins]);

  // Energy & Mood trendline from check-ins
  const energyData = useMemo(() => {
    const sorted = [...dashboard.checkins]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-10);
    const avg = sorted.length
      ? sorted.reduce((s, c) => s + c.energy, 0) / sorted.length
      : 0;
    const moodFreq = new Map<string, number>();
    for (const c of sorted) moodFreq.set(c.mood, (moodFreq.get(c.mood) || 0) + 1);
    const topMood = Array.from(moodFreq.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
    const pts = sorted.map((c, i) => ({
      x: sorted.length <= 1 ? 110 : 12 + (i / (sorted.length - 1)) * 196,
      y: 48 - ((c.energy - 1) / 4) * 38,
      ...c,
    }));
    return { sorted, avg, topMood, pts, line: smoothPath(pts) };
  }, [dashboard.checkins]);

  // Tiny sparkline for telemetry KPI card
  const kpiSpark = useMemo(() => {
    const slice = series.slice(-10);
    const max = Math.max(1, ...slice.map((s) => s.count));
    const pts = slice.map((s, i) => ({
      x: slice.length <= 1 ? 50 : 2 + (i / (slice.length - 1)) * 96,
      y: 24 - (s.count / max) * 20,
    }));
    return smoothPath(pts);
  }, [series]);

  const activeDonutSlice = hoverDonut
    ? donutData.slices.find((s) => s.kind === hoverDonut) || null
    : null;

  const boardLabel = (id: DashboardBoardId) =>
    WIDGET_LABELS.find((x) => x.key === id)?.label || id;

  function renderBoard(id: DashboardBoardId) {
    switch (id) {
      case "stats":
        return (
        <section className="cd-stats" aria-label="Overview metrics">
          <div className="cd-stat">
            <div className="cd-stat-head">
              <span>Total entries</span>
              <i className="cd-stat-ic">
                <Sparkles size={15} />
              </i>
            </div>
            <strong>{loading ? "—" : entries.length}</strong>
            <div className="cd-stat-foot">
              <small>
                <span className="cd-badge-pos">+{thisMonthCount}</span> last 30d
              </small>
              {kpiSpark && (
                <svg viewBox="0 0 100 28" className="cd-mini-spark" aria-hidden>
                  <path d={kpiSpark} />
                </svg>
              )}
            </div>
          </div>

          <div className="cd-stat">
            <div className="cd-stat-head">
              <span>Active streak</span>
              <i className="cd-stat-ic cd-ic-amber">
                <Flame size={15} />
              </i>
            </div>
            <strong>
              {loading ? "—" : streaks.current}
              <em>d</em>
            </strong>
            <small>Best streak · {streaks.best} days</small>
          </div>

          <div className="cd-stat">
            <div className="cd-stat-head">
              <span>Goal mastery</span>
              <i className="cd-stat-ic cd-ic-teal">
                <Target size={15} />
              </i>
            </div>
            <strong>
              {loading ? "—" : goalSummary.avg}
              <em>%</em>
            </strong>
            <div className="cd-mini-meter" aria-hidden>
              <i style={{ width: `${goalSummary.avg}%` }} />
            </div>
            <small>
              {goalSummary.done} done · {goalSummary.active} active
            </small>
          </div>

          <div className="cd-stat">
            <div className="cd-stat-head">
              <span>Growth pulse</span>
              <i className="cd-stat-ic cd-ic-rose">
                <TrendingUp size={15} />
              </i>
            </div>
            <strong>
              {loading ? "—" : growthScore}
              <em>/100</em>
            </strong>
            <small>
              <span className={windowStats.delta >= 0 ? "cd-badge-pos" : "cd-badge-neg"}>
                {windowStats.delta >= 0 ? "+" : ""}
                {windowStats.delta}%
              </span>{" "}
              vs prior {dashboard.range}
            </small>
          </div>
        </section>
        );
      case "quickCapture":
        return (
        <section className="cd-quick" aria-label="Quick capture">
          <span className="cd-quick-label">Quick add</span>
          <div className="cd-quick-row">
            {QUICK_KINDS.map(({ kind: k, label, icon: Icon }) => (
              <button
                key={k}
                type="button"
                className="cd-quick-pill"
                onClick={() => addKind(k)}
              >
                <Icon size={14} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </section>
        );
      case "graph":
        return (
            <section className="cd-card cd-graph-card" aria-label="Graph of use">
              <div className="cd-card-head">
                <div>
                  <h3>Usage & rhythm</h3>
                  <p>
                    {windowStats.total} recorded{" "}
                    {windowStats.total === 1 ? "moment" : "moments"} in{" "}
                    {dashboard.range === "1Y"
                      ? "the past year"
                      : `the last ${rangeDays} days`}
                  </p>
                </div>
                <div className="cd-mode-toggle" role="tablist" aria-label="Chart view">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={chartMode === "activity"}
                    onClick={() => setChartMode("activity")}
                  >
                    <Activity size={14} /> Curve
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={chartMode === "bars"}
                    onClick={() => setChartMode("bars")}
                  >
                    <BarChart3 size={14} /> Bars
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={chartMode === "heatmap"}
                    onClick={() => setChartMode("heatmap")}
                  >
                    <LayoutGrid size={14} /> Heat
                  </button>
                </div>
              </div>

              {chartMode === "activity" || chartMode === "bars" ? (
                <div className="cd-chart-wrap" onMouseLeave={() => setHoverIdx(null)}>
                  <svg
                    viewBox={`0 0 ${W} ${H}`}
                    className="cd-chart-svg"
                    role="img"
                    aria-label="Usage activity chart over time"
                  >
                    <defs>
                      <linearGradient id="cdAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.38" />
                        <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.01" />
                      </linearGradient>
                      <linearGradient id="cdBarGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.95" />
                        <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.35" />
                      </linearGradient>
                    </defs>

                    {yTicks.map((val) => {
                      const y = padT + plotH - (val / maxVal) * plotH;
                      return (
                        <g key={val}>
                          <line
                            x1={padL}
                            y1={y}
                            x2={W - padR}
                            y2={y}
                            className="cd-grid-line"
                          />
                          <text x={padL - 8} y={y + 4} textAnchor="end" className="cd-axis-text">
                            {val}
                          </text>
                        </g>
                      );
                    })}

                    {chartMode === "activity" ? (
                      <>
                        {areaD && <path d={areaD} fill="url(#cdAreaGrad)" />}
                        {lineD && <path d={lineD} className="cd-line-stroke" />}
                        {hovered && (
                          <line
                            x1={hovered.x}
                            y1={padT}
                            x2={hovered.x}
                            y2={padT + plotH}
                            className="cd-cursor-line"
                          />
                        )}
                      </>
                    ) : (
                      chartPoints.map((pt, i) => {
                        const bw = Math.max(
                          6,
                          Math.min(28, (plotW / Math.max(1, chartPoints.length)) * 0.66),
                        );
                        const bh = Math.max(pt.count > 0 ? 5 : 2, padT + plotH - pt.y);
                        return (
                          <rect
                            key={"bar-" + i}
                            x={pt.x - bw / 2}
                            y={padT + plotH - bh}
                            width={bw}
                            height={bh}
                            rx={Math.min(6, bw / 2)}
                            className={
                              "cd-chart-bar" + (hoverIdx === i ? " hot" : "") + (pt.count === 0 ? " zero" : "")
                            }
                          />
                        );
                      })
                    )}

                    {chartPoints.map((pt, i) => {
                      const showTick =
                        i % labelStride === 0 || i === chartPoints.length - 1;
                      const isHot = hoverIdx === i;
                      const hitW = Math.max(12, plotW / Math.max(1, chartPoints.length));
                      return (
                        <g key={pt.from + i}>
                          {showTick && (
                            <text
                              x={pt.x}
                              y={H - 10}
                              textAnchor="middle"
                              className="cd-axis-text"
                            >
                              {pt.label}
                            </text>
                          )}
                          {chartMode === "activity" && (pt.count > 0 || isHot) && (
                            <circle
                              cx={pt.x}
                              cy={pt.y}
                              r={isHot ? 5.5 : 3}
                              className={isHot ? "cd-dot-hot" : "cd-dot"}
                            />
                          )}
                          <rect
                            x={pt.x - hitW / 2}
                            y={padT}
                            width={hitW}
                            height={plotH}
                            fill="transparent"
                            onMouseEnter={() => setHoverIdx(i)}
                            onFocus={() => setHoverIdx(i)}
                            tabIndex={0}
                            aria-label={`${pt.label}: ${pt.count} records`}
                          />
                        </g>
                      );
                    })}
                  </svg>

                  {hovered && (
                    <div
                      className="cd-tooltip"
                      style={{
                        left: `${Math.min(82, Math.max(18, (hovered.x / W) * 100))}%`,
                      }}
                    >
                      <strong>
                        {hovered.from === hovered.to
                          ? hovered.label
                          : `${hovered.label} – ${shortDate(hovered.to)}`}
                      </strong>
                      <span>
                        {hovered.count} {hovered.count === 1 ? "entry" : "entries"}
                      </span>
                      {Object.keys(hovered.kinds).length > 0 && (
                        <small>
                          {(Object.entries(hovered.kinds) as [Kind, number][])
                            .slice(0, 3)
                            .map(([k, n]) => `${k} ${n}`)
                            .join(" · ")}
                        </small>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="cd-heatmap-wrap">
                  <div className="cd-heatmap" role="grid" aria-label="12 week activity heatmap">
                    {heatmapDays.map((cell) => {
                      const lvl =
                        cell.count === 0
                          ? 0
                          : cell.count === 1
                            ? 1
                            : cell.count === 2
                              ? 2
                              : cell.count === 3
                                ? 3
                                : 4;
                      return (
                        <button
                          key={cell.date}
                          type="button"
                          className={`cd-heat-cell lvl-${lvl}`}
                          onMouseEnter={() => setHoverHeat(cell.date)}
                          onFocus={() => setHoverHeat(cell.date)}
                          onMouseLeave={() => setHoverHeat(null)}
                          aria-label={`${shortDate(cell.date)}: ${cell.count} entries`}
                        />
                      );
                    })}
                  </div>
                  <div className="cd-heat-foot">
                    <span>
                      {hoverHeat
                        ? `${shortDate(hoverHeat)} · ${heatmapDays.find((d) => d.date === hoverHeat)?.count || 0} entries${heatmapDays.find((d) => d.date === hoverHeat)?.mood ? " · " + heatmapDays.find((d) => d.date === hoverHeat)?.mood : ""}`
                        : "Last 12 weeks consistency"}
                    </span>
                    <div className="cd-heat-legend">
                      <small>Less</small>
                      <i className="lvl-0" />
                      <i className="lvl-1" />
                      <i className="lvl-2" />
                      <i className="lvl-3" />
                      <i className="lvl-4" />
                      <small>More</small>
                    </div>
                  </div>
                </div>
              )}

              <div className="cd-breakdown">
                {windowStats.breakdown.length ? (
                  <>
                    <div className="cd-stack-bar" aria-hidden>
                      {windowStats.breakdown.slice(0, 6).map(([k, n]) => (
                        <i
                          key={k}
                          style={{
                            width: `${(n / Math.max(1, windowStats.total)) * 100}%`,
                            background: KIND_META[k]?.color || "var(--accent)",
                          }}
                        />
                      ))}
                    </div>
                    <div className="cd-legend-row">
                      {windowStats.breakdown.slice(0, 5).map(([k, n]) => (
                        <span key={k}>
                          <i style={{ background: KIND_META[k]?.color || "var(--accent)" }} />
                          {KIND_META[k]?.label || k} <b>{n}</b>
                        </span>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="cd-muted-line">
                    Add a note, journal reflection, or goal to bring your activity curve alive.
                  </p>
                )}
              </div>
            </section>
        );
      case "growth":
        return (
            <section className="cd-card cd-growth-card" aria-label="Personal growth">
              <div className="cd-card-head">
                <div>
                  <h3>Personal growth</h3>
                  <p>Balanced across 6 life pillars</p>
                </div>
                <div className="cd-week-ring" title={`${weekCount} of ${dashboard.weeklyTarget} weekly target`}>
                  <svg viewBox="0 0 64 64" aria-hidden>
                    <circle cx="32" cy="32" r={ringR} className="cd-ring-bg" />
                    <circle
                      cx="32"
                      cy="32"
                      r={ringR}
                      className="cd-ring-fg"
                      strokeDasharray={ringC}
                      strokeDashoffset={ringC - (weekPct / 100) * ringC}
                    />
                  </svg>
                  <span>
                    <b>{weekCount}</b>/{dashboard.weeklyTarget}
                  </span>
                </div>
              </div>

              <div className="cd-radar-wrap">
                <svg viewBox="0 0 256 256" className="cd-radar-svg" role="img" aria-label="Personal growth balance chart">
                  {[0.33, 0.66, 1].map((step) => (
                    <polygon
                      key={step}
                      points={pillarScores
                        .map((_, i) => {
                          const a = (Math.PI * 2 * i) / pillarScores.length - Math.PI / 2;
                          return `${(RC + Math.cos(a) * RR * step).toFixed(1)},${(RC + Math.sin(a) * RR * step).toFixed(1)}`;
                        })
                        .join(" ")}
                      className="cd-radar-grid"
                    />
                  ))}
                  {radarVerts.map((v) => (
                    <line
                      key={v.key}
                      x1={RC}
                      y1={RC}
                      x2={v.ox}
                      y2={v.oy}
                      className="cd-radar-grid"
                    />
                  ))}
                  <polygon points={radarPoly} className="cd-radar-fill" />
                  {radarVerts.map((v) => {
                    const active = activePillar?.key === v.key;
                    return (
                      <g
                        key={v.key}
                        className="cd-radar-node"
                        onMouseEnter={() => setHoverPillar(v.key)}
                        onClick={() => setHoverPillar(v.key)}
                      >
                        <circle
                          cx={v.px}
                          cy={v.py}
                          r={active ? 6 : 4}
                          fill={v.color}
                        />
                        <text
                          x={v.lx}
                          y={v.ly + 4}
                          textAnchor="middle"
                          className={active ? "cd-radar-label hot" : "cd-radar-label"}
                        >
                          {v.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {activePillar && (
                <div className="cd-pillar-detail">
                  <span
                    className="cd-pillar-dot"
                    style={{ background: activePillar.color }}
                  />
                  <div>
                    <strong>
                      {activePillar.label} · {activePillar.score}/100
                    </strong>
                    <small>{activePillar.detail}</small>
                  </div>
                  <button
                    type="button"
                    className="cd-mini-link"
                    onClick={() => setOptionsOpen(true)}
                  >
                    Tune
                  </button>
                </div>
              )}

              <div className="cd-pillar-bars">
                {pillarScores.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    className={hoverPillar === p.key ? "on" : ""}
                    onMouseEnter={() => setHoverPillar(p.key)}
                    onClick={() => setHoverPillar(p.key)}
                  >
                    <span>{p.label}</span>
                    <i>
                      <b style={{ width: `${p.score}%`, background: p.color }} />
                    </i>
                    <em>{p.score}</em>
                  </button>
                ))}
              </div>
            </section>
        );
      case "distribution":
        return (
          <section className="cd-card cd-donut-card" aria-label="Category mix">
            <div className="cd-card-head">
              <div>
                <h3>Category mix</h3>
                <p>Share of everything in your universe</p>
              </div>
              <PieChart size={16} style={{ color: "var(--link)" }} />
            </div>
            {donutData.total > 0 ? (
              <div className="cd-donut-layout">
                <div className="cd-donut-wrap" onMouseLeave={() => setHoverDonut(null)}>
                  <svg viewBox="0 0 132 132" className="cd-donut-svg" role="img" aria-label="Category distribution donut chart">
                    <circle cx="66" cy="66" r="52" className="cd-donut-track" />
                    {donutData.slices.map((s) => (
                      <circle
                        key={s.kind}
                        cx="66"
                        cy="66"
                        r="52"
                        className="cd-donut-slice"
                        stroke={s.color}
                        strokeWidth={hoverDonut === s.kind ? 16 : 12}
                        strokeDasharray={`${s.dash} ${donutData.circ}`}
                        strokeDashoffset={s.offset}
                        opacity={hoverDonut && hoverDonut !== s.kind ? 0.32 : 1}
                        onMouseEnter={() => setHoverDonut(s.kind)}
                      />
                    ))}
                  </svg>
                  <div className="cd-donut-center">
                    <strong>
                      {activeDonutSlice ? `${Math.round(activeDonutSlice.pct)}%` : donutData.total}
                    </strong>
                    <small>
                      {activeDonutSlice ? activeDonutSlice.label : "Total"}
                    </small>
                  </div>
                </div>
                <div className="cd-donut-legend">
                  {donutData.slices.slice(0, 7).map((s) => (
                    <button
                      key={s.kind}
                      type="button"
                      className={hoverDonut === s.kind ? "on" : ""}
                      onMouseEnter={() => setHoverDonut(s.kind)}
                      onMouseLeave={() => setHoverDonut(null)}
                    >
                      <i style={{ background: s.color }} />
                      <span>{s.label}</span>
                      <b>{s.count}</b>
                      <em>{Math.round(s.pct)}%</em>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="cd-muted-line">Start adding entries to see your category mix.</p>
            )}
          </section>
        );
      case "cadence":
        return (
          <section className="cd-card cd-cadence-card" aria-label="Weekly rhythm and energy">
            <div className="cd-card-head">
              <div>
                <h3>Weekly rhythm</h3>
                <p>
                  {weekdayData.total
                    ? `Most active on ${WEEKDAYS[weekdayData.peakIdx]} · ${weekdayData.counts[weekdayData.peakIdx]} moments`
                    : "Your day-of-week activity pattern"}
                </p>
              </div>
              {energyData.topMood && (
                <span className="cd-done-pill">{energyData.topMood}</span>
              )}
            </div>

            <div className="cd-week-bars" role="img" aria-label="Activity by day of week">
              {WEEKDAYS.map((day, idx) => {
                const c = weekdayData.counts[idx];
                const h = Math.max(c ? 12 : 5, (c / weekdayData.max) * 100);
                const peak = weekdayData.total > 0 && idx === weekdayData.peakIdx;
                return (
                  <div key={day} className={"cd-week-col" + (peak ? " peak" : "")}>
                    <em>{c || ""}</em>
                    <div className="cd-week-track">
                      <i style={{ height: `${h}%` }} />
                    </div>
                    <span>{day}</span>
                  </div>
                );
              })}
            </div>

            <div className="cd-energy-trend">
              <div className="cd-energy-head">
                <strong>Energy pulse</strong>
                <small>
                  {energyData.sorted.length
                    ? `Avg ${energyData.avg.toFixed(1)}/5 · last ${energyData.sorted.length} check-ins`
                    : "Log check-ins to track energy"}
                </small>
              </div>
              {energyData.pts.length > 0 ? (
                <svg viewBox="0 0 220 56" className="cd-energy-svg" aria-hidden>
                  {energyData.line && <path d={energyData.line} className="cd-energy-line" />}
                  {energyData.pts.map((p) => (
                    <circle key={p.date} cx={p.x} cy={p.y} r="3.5" className="cd-dot" />
                  ))}
                </svg>
              ) : (
                <div className="cd-energy-empty">No check-in trend yet</div>
              )}
            </div>
          </section>
        );
      case "goals":
        return (
            <section className="cd-card" aria-label="Goals">
              <div className="cd-card-head">
                <div>
                  <h3>Goals</h3>
                  <p>
                    {goals.length
                      ? `${goalSummary.done} of ${goals.length} completed · ${goalSummary.avg}% average`
                      : "Set clear targets and track every step"}
                  </p>
                </div>
                <div className="cd-head-links">
                  <button
                    type="button"
                    className="cd-mini-link"
                    onClick={() => navigate("Goals")}
                  >
                    View all <ArrowUpRight size={13} />
                  </button>
                  <button
                    type="button"
                    className="cd-inline-add"
                    onClick={() => addKind("Goal")}
                  >
                    <Plus size={14} /> New goal
                  </button>
                </div>
              </div>

              {goals.length ? (
                <div className="cd-goals-list">
                  {goals.slice(0, 4).map((g) => {
                    const pct = progress(g);
                    const done = pct === 100;
                    const due = g.details["Due date"];
                    const overdue = due && !done && due < realToday;
                    const steps = (g.details.Steps || "").split("\n").filter(Boolean);
                    const checked = new Set(
                      (g.details.Checked || "").split(",").filter(Boolean),
                    );
                    const busy = goalBusyId === g.id;
                    return (
                      <article
                        key={g.id}
                        className={"cd-goal-item" + (done ? " is-done" : "")}
                      >
                        <div className="cd-goal-top">
                          <button
                            type="button"
                            className="cd-goal-check"
                            disabled={busy}
                            aria-label={done ? `Reopen ${g.title}` : `Complete ${g.title}`}
                            onClick={() =>
                              nudgeGoal(g, done ? -100 : 100 - pct)
                            }
                          >
                            {done ? (
                              <CheckCircle2 size={19} />
                            ) : (
                              <Circle size={19} />
                            )}
                          </button>
                          <button
                            type="button"
                            className="cd-goal-title"
                            onClick={() => openEntry(g)}
                          >
                            <strong>{g.title}</strong>
                            <small>
                              {due
                                ? `${overdue ? "Overdue · " : "Due "}${shortDate(due)}`
                                : g.details.Status || "In progress"}
                            </small>
                          </button>
                          <span className="cd-goal-pct">{pct}%</span>
                        </div>

                        <div className="cd-goal-bar">
                          <i style={{ width: `${pct}%` }} />
                        </div>

                        <div className="cd-goal-actions">
                          <div className="cd-step-chips">
                            {steps.slice(0, 3).map((step, i) => {
                              const isChecked = checked.has(String(i));
                              return (
                                <button
                                  key={i}
                                  type="button"
                                  disabled={busy}
                                  className={isChecked ? "done" : ""}
                                  onClick={() => toggleGoalStep(g, i)}
                                >
                                  {isChecked ? <Check size={11} /> : <i />}
                                  <span>{step}</span>
                                </button>
                              );
                            })}
                          </div>
                          <div className="cd-nudge">
                            <button
                              type="button"
                              disabled={busy || pct <= 0}
                              aria-label={`Decrease ${g.title} by 10%`}
                              onClick={() => nudgeGoal(g, -10)}
                            >
                              <Minus size={12} />
                            </button>
                            <button
                              type="button"
                              disabled={busy || pct >= 100}
                              aria-label={`Increase ${g.title} by 10%`}
                              onClick={() => nudgeGoal(g, 10)}
                            >
                              <Plus size={12} />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="cd-empty-inline">
                  <Target size={22} />
                  <p>No goals yet. Create your first milestone to track progress here.</p>
                  <button type="button" className="action fill" onClick={() => addKind("Goal")}>
                    <Plus size={14} /> Add first goal
                  </button>
                </div>
              )}
            </section>
        );
      case "checkin":
        return (
            <section className="cd-card cd-checkin-card" aria-label="Daily check-in">
              <div className="cd-card-head">
                <div>
                  <h3>Daily check-in</h3>
                  <p>
                    {todayCheckIn
                      ? `Logged today · ${todayCheckIn.mood}, energy ${todayCheckIn.energy}/5`
                      : shortDate(realToday) + " · Take a quick pulse"}
                  </p>
                </div>
                {todayCheckIn && (
                  <span className="cd-done-pill">
                    <Check size={12} /> Saved
                  </span>
                )}
              </div>

              <div className="cd-mood-grid" role="group" aria-label="Current mood">
                {MOODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={currentMood === m}
                    onClick={() => setMoodDraft(m)}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="cd-energy-row">
                <span>Energy</span>
                <div role="group" aria-label="Energy level 1 to 5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={currentEnergy === n}
                      className={n <= currentEnergy ? "lit" : ""}
                      onClick={() => setEnergyDraft(n)}
                      aria-label={`Energy ${n} of 5`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="text"
                className="cd-checkin-input"
                maxLength={180}
                placeholder="One-line focus, gratitude, or win…"
                value={currentNote}
                onChange={(e) => setNoteDraft(e.target.value)}
                aria-label="Daily reflection note"
              />

              <button
                type="button"
                className="action fill cd-checkin-save"
                onClick={saveCheckIn}
              >
                <Sparkles size={14} />
                {guest
                  ? "Sign in to save check-in"
                  : todayCheckIn
                    ? "Update today’s check-in"
                    : "Save check-in"}
              </button>
            </section>
        );
      case "photos":
        return (
        <section className="cd-card cd-photos-card" aria-label="Personal photo frames">
          <div className="cd-card-head">
            <div>
              <h3>Moments & vision</h3>
              <p>
                {filledFramesCount} of {dashboard.frameCount} small frames filled ·
                click any frame to add, swap, or caption a photo
              </p>
            </div>
            <div className="cd-head-links">
              {([4, 6, 8] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  className={
                    "cd-count-chip" + (dashboard.frameCount === n ? " on" : "")
                  }
                  onClick={() => updateDashboard({ frameCount: n })}
                  aria-label={`Show ${n} photo frames`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div
            className={
              "cd-frames-grid" +
              (dashboard.frameCount === 4
                ? " cols-4"
                : dashboard.frameCount === 8
                  ? " cols-8"
                  : " cols-6")
            }
          >
            {Array.from({ length: dashboard.frameCount }, (_, i) => {
              if (guest) {
                const sample = SAMPLE_FRAMES[i % SAMPLE_FRAMES.length];
                return (
                  <button
                    key={"sample-" + i}
                    type="button"
                    className="cd-frame filled"
                    onClick={() => openSlotPicker(i)}
                    aria-label={`Sample frame ${i + 1}: ${sample.caption}`}
                  >
                    <img src={sample.src} alt={sample.caption} loading="lazy" />
                    <span className="cd-frame-cap">{sample.caption}</span>
                  </button>
                );
              }
              const f = frameSlots[i];
              if (f) {
                return (
                  <button
                    key={f.id + "-" + i}
                    type="button"
                    className="cd-frame filled"
                    onClick={() => {
                      setSlotCaption(f.caption);
                      setLightboxIdx(i);
                    }}
                    aria-label={f.caption || `Open photo frame ${i + 1}`}
                  >
                    <img
                      src={photo(f.id)}
                      alt={f.caption || `Dashboard moment ${i + 1}`}
                      loading="lazy"
                    />
                    {f.caption && <span className="cd-frame-cap">{f.caption}</span>}
                  </button>
                );
              }
              return (
                <button
                  key={"empty-" + i}
                  type="button"
                  className="cd-frame empty"
                  onClick={() => openSlotPicker(i)}
                  aria-label={`Add photo to frame ${i + 1}`}
                >
                  <ImagePlus size={18} />
                  <span>Add photo</span>
                </button>
              );
            })}
          </div>
        </section>
        );
      case "recent":
        return (
            <section className="cd-card" aria-label="Recent highlights">
              <div className="cd-card-head">
                <div>
                  <h3>Recent highlights</h3>
                  <p>Your latest saved entries</p>
                </div>
                <button
                  type="button"
                  className="cd-mini-link"
                  onClick={() => navigate("Timeline")}
                >
                  Timeline <ArrowUpRight size={13} />
                </button>
              </div>
              {recentEntries.length ? (
                <div className="cd-highlight-list">
                  {recentEntries.map((e) => {
                    const k = kind(e);
                    const Icon = kindIcon(k);
                    const thumb = shots(e)[0];
                    return (
                      <button
                        key={e.id}
                        type="button"
                        className="cd-highlight-row"
                        onClick={() => openEntry(e)}
                      >
                        {thumb ? (
                          <img src={thumb} alt="" className="cd-hl-thumb" loading="lazy" />
                        ) : (
                          <span
                            className="cd-hl-icon"
                            style={{ color: KIND_META[k]?.color || "var(--link)" }}
                          >
                            <Icon size={16} />
                          </span>
                        )}
                        <span className="cd-hl-body">
                          <strong>{k === "Quote" && e.content ? `“${e.content}”` : e.title}</strong>
                          <small>
                            {k}
                            {e.details.Location ? ` · ${e.details.Location}` : ""}
                            {e.details.Mood ? ` · ${e.details.Mood}` : ""}
                          </small>
                        </span>
                        <time>{shortDate(e.event_date)}</time>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="cd-muted-line">Nothing saved yet. Use quick add above to begin.</p>
              )}
            </section>
        );
      case "upcoming":
        return (
            <section className="cd-card" aria-label="Coming up">
              <div className="cd-card-head">
                <div>
                  <h3>Coming up</h3>
                  <p>Upcoming dates & deadlines</p>
                </div>
                <button
                  type="button"
                  className="cd-mini-link"
                  onClick={() => navigate("Calendar")}
                >
                  Calendar <ArrowUpRight size={13} />
                </button>
              </div>
              {upcoming.length ? (
                <div className="cd-upcoming-list">
                  {upcoming.map((u) => {
                    const days = diffDays(anchorDay, u.date);
                    const badge =
                      days < 0
                        ? `${Math.abs(days)}d late`
                        : days === 0
                          ? "Today"
                          : days === 1
                            ? "Tomorrow"
                            : `In ${days}d`;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        className="cd-upcoming-row"
                        onClick={() => openEntry(u.entry)}
                      >
                        <div className="cd-date-badge">
                          <b>{Number(u.date.slice(-2))}</b>
                          <small>
                            {parseISO(u.date).toLocaleDateString("en-US", {
                              month: "short",
                            })}
                          </small>
                        </div>
                        <div className="cd-up-body">
                          <strong>{u.entry.title}</strong>
                          <small>{u.label}</small>
                        </div>
                        <span className={"cd-due-chip" + (days < 0 ? " late" : days <= 3 ? " soon" : "")}>
                          {badge}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="cd-empty-inline">
                  <CalendarDays size={20} />
                  <p>No upcoming dates or goal deadlines right now.</p>
                  <button type="button" className="cd-inline-add" onClick={() => addKind("Date")}>
                    <Plus size={13} /> Add date
                  </button>
                </div>
              )}
            </section>
        );
    }
  }

  return (
    <div
      className={
        "cd-root" +
        (dashboard.compact ? " cd-compact" : "") +
        (arrange ? " cd-arranging" : "")
      }
    >
      {/* Top toolbar row */}
      <div className="cd-topbar">
        <div className="cd-topbar-title">
          <span className="cd-live-dot" aria-hidden />
          <h2>Overview</h2>
          <small>
            {guest ? "Sample preview" : `${entries.length} entries synced`}
          </small>
        </div>
        <div className="cd-topbar-actions">
          <div className="cd-range-pills" role="group" aria-label="Activity range">
            {(["7D", "30D", "90D", "1Y"] as DashboardRange[]).map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={dashboard.range === r}
                onClick={() => updateDashboard({ range: r })}
              >
                {r}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={"cd-opt-btn" + (arrange ? " on" : "")}
            aria-pressed={arrange}
            onClick={() => setArrange((v) => !v)}
            title="Drag and resize dashboard cards"
          >
            <Move size={15} />
            <span>{arrange ? "Done" : "Arrange"}</span>
          </button>
          <button
            type="button"
            className="cd-opt-btn cd-icon-only"
            onClick={() => setOptionsOpen(true)}
            aria-label="Dashboard options"
            title="Dashboard options"
          >
            <SlidersHorizontal size={15} />
          </button>
        </div>
      </div>

      {arrange && (
        <div className="cd-arrange-hint" role="status">
          <GripVertical size={15} />
          <span>
            Drag any card to reorder, pick its width (⅓ · ½ · ⅔ · Full), or use ↑ ↓ arrows. Changes save automatically.
          </span>
          <button
            type="button"
            className="cd-mini-link"
            onClick={() =>
              updateDashboard({
                order: [...dashboardBoardIds],
                sizes: { ...defaultDashboardSizes },
              })
            }
          >
            Reset layout
          </button>
        </div>
      )}

      {/* Draggable & resizable 12-column bento grid */}
      <div className="cd-bento">
        {visibleOrder.map((id, idx) => {
          const size = dashboard.sizes?.[id] || defaultDashboardSizes[id] || "half";
          return (
            <div
              key={id}
              className={
                `cd-slot span-${size}` +
                (dragId === id ? " is-dragging" : "") +
                (overId === id && dragId !== id ? " is-drop-target" : "")
              }
              draggable={arrange}
              onDragStart={(e) => {
                if (!arrange) return;
                setDragId(id);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", id);
              }}
              onDragOver={(e) => {
                if (!arrange || !dragId || dragId === id) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (overId !== id) setOverId(id);
              }}
              onDragLeave={() => {
                if (overId === id) setOverId(null);
              }}
              onDrop={(e) => {
                if (!arrange) return;
                e.preventDefault();
                const from = (e.dataTransfer.getData("text/plain") || dragId) as DashboardBoardId;
                if (from && from !== id) reorderBoard(from, id);
                setDragId(null);
                setOverId(null);
              }}
              onDragEnd={() => {
                setDragId(null);
                setOverId(null);
              }}
            >
              {arrange && (
                <div className="cd-arrange-bar">
                  <span className="cd-grip" title="Drag to reorder">
                    <GripVertical size={14} />
                    <b>{boardLabel(id)}</b>
                  </span>
                  <div className="cd-size-pills" role="group" aria-label={`Width for ${boardLabel(id)}`}>
                    {SIZE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={size === opt.value}
                        onClick={() => setBoardSize(id, opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="cd-move-btns">
                    <button
                      type="button"
                      disabled={idx === 0}
                      aria-label={`Move ${boardLabel(id)} up`}
                      onClick={() => moveBoard(id, -1)}
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      disabled={idx === visibleOrder.length - 1}
                      aria-label={`Move ${boardLabel(id)} down`}
                      onClick={() => moveBoard(id, 1)}
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Hide ${boardLabel(id)}`}
                      onClick={() =>
                        updateDashboard({
                          widgets: { ...dashboard.widgets, [id]: false },
                        })
                      }
                    >
                      <EyeOff size={13} />
                    </button>
                  </div>
                </div>
              )}
              {renderBoard(id)}
            </div>
          );
        })}
      </div>

      {/* Photo Frame Picker Modal */}
      {activeSlot !== null && (
        <Modal
          title={`Frame ${activeSlot + 1} photo`}
          onClose={() => {
            if (!uploading) setActiveSlot(null);
          }}
        >
          <div className="cd-slot-modal">
            <label className="cd-field">
              Caption (optional)
              <input
                type="text"
                maxLength={80}
                placeholder="Morning light, next chapter, quiet moment…"
                value={slotCaption}
                onChange={(e) => setSlotCaption(e.target.value)}
              />
            </label>

            <label className="cd-upload-zone">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploading}
                onChange={(e) => void handleFrameUpload(e.target.files?.[0])}
              />
              <Upload size={20} />
              <strong>{uploading ? "Uploading photo…" : "Upload a new photo"}</strong>
              <small>Saved privately to your Supabase storage</small>
            </label>

            {slotError && (
              <p className="notice" role="alert">
                {slotError}
              </p>
            )}

            {libraryPhotos.length > 0 && (
              <div className="cd-lib-pick">
                <h4>Or pick from your saved photos</h4>
                <div className="cd-lib-grid">
                  {libraryPhotos.slice(0, 12).map((lp) => (
                    <button
                      key={lp.id}
                      type="button"
                      disabled={uploading}
                      onClick={() => {
                        saveSlot(activeSlot, {
                          id: lp.id,
                          caption: slotCaption.trim().slice(0, 80),
                          source: "library",
                        });
                        setActiveSlot(null);
                        notify("Frame updated");
                      }}
                      title={lp.title}
                    >
                      <img src={lp.url} alt={lp.title} loading="lazy" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Photo Lightbox Modal */}
      {lightboxIdx !== null && frameSlots[lightboxIdx] && (
        <Modal
          title={frameSlots[lightboxIdx]!.caption || `Moment ${lightboxIdx + 1}`}
          wide
          onClose={() => setLightboxIdx(null)}
        >
          <div className="cd-lightbox">
            <img
              src={photo(frameSlots[lightboxIdx]!.id)}
              alt={frameSlots[lightboxIdx]!.caption || "Dashboard photo"}
            />
            <div className="cd-lightbox-edit">
              <input
                type="text"
                maxLength={80}
                value={slotCaption}
                placeholder="Add a short caption…"
                onChange={(e) => setSlotCaption(e.target.value)}
                aria-label="Edit photo caption"
              />
              <button
                type="button"
                className="action fill"
                onClick={() => {
                  const cur = frameSlots[lightboxIdx]!;
                  saveSlot(lightboxIdx, {
                    ...cur,
                    caption: slotCaption.trim().slice(0, 80),
                  });
                  setLightboxIdx(null);
                  notify("Caption saved");
                }}
              >
                Save caption
              </button>
            </div>
            <div className="cd-lightbox-actions">
              <button
                type="button"
                className="action"
                onClick={() => {
                  const idx = lightboxIdx;
                  setLightboxIdx(null);
                  openSlotPicker(idx);
                }}
              >
                <ImagePlus size={15} /> Replace
              </button>
              <button
                type="button"
                className="action danger"
                onClick={() => {
                  saveSlot(lightboxIdx, null);
                  setLightboxIdx(null);
                  notify("Frame cleared");
                }}
              >
                <Trash2 size={15} /> Remove
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Dashboard Options Modal */}
      {optionsOpen && (
        <Modal title="Dashboard options" wide onClose={() => setOptionsOpen(false)}>
          <div className="cd-options-modal">
            <div className="cd-opt-section">
              <h4>Visible sections</h4>
              <div className="cd-widget-toggles">
                {WIDGET_LABELS.map(({ key, label, hint }) => {
                  const on = dashboard.widgets[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      className={"cd-toggle-tile" + (on ? " on" : "")}
                      aria-pressed={on}
                      onClick={() =>
                        updateDashboard({
                          widgets: { ...dashboard.widgets, [key]: !on },
                        })
                      }
                    >
                      <div>
                        <strong>{label}</strong>
                        <small>{hint}</small>
                      </div>
                      <span className="cd-switch" aria-hidden>
                        <i />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="cd-opt-grid">
              <label className="cd-field">
                Weekly entry target · {dashboard.weeklyTarget}
                <input
                  type="range"
                  min={1}
                  max={30}
                  value={dashboard.weeklyTarget}
                  onChange={(e) =>
                    updateDashboard({ weeklyTarget: Number(e.target.value) })
                  }
                />
              </label>

              <label className="cd-field">
                Small photo frames
                <select
                  value={dashboard.frameCount}
                  onChange={(e) =>
                    updateDashboard({
                      frameCount: Number(e.target.value) as 4 | 6 | 8,
                    })
                  }
                >
                  <option value={4}>4 frames</option>
                  <option value={6}>6 frames</option>
                  <option value={8}>8 frames</option>
                </select>
              </label>

              <label className="cd-field">
                Default graph window
                <select
                  value={dashboard.range}
                  onChange={(e) =>
                    updateDashboard({ range: e.target.value as DashboardRange })
                  }
                >
                  <option value="7D">Last 7 days</option>
                  <option value="30D">Last 30 days</option>
                  <option value="90D">Last 90 days</option>
                  <option value="1Y">Last year</option>
                </select>
              </label>

              <label className="cd-check-row">
                <input
                  type="checkbox"
                  checked={dashboard.compact}
                  onChange={(e) => updateDashboard({ compact: e.target.checked })}
                />
                Compact card spacing
              </label>
            </div>

            <div className="cd-opt-section">
              <h4>Personal growth focus baselines</h4>
              <p className="cd-opt-desc">
                Add optional self-assessed baselines to blend with your real recorded activity.
              </p>
              <div className="cd-boost-grid">
                {growthPillars.map((p) => (
                  <label key={p.key} className="cd-field">
                    <span>
                      <i
                        className="cd-pillar-dot"
                        style={{ background: p.color, display: "inline-block", marginRight: 6 }}
                      />
                      {p.label} · +{dashboard.pillarBoost[p.key] || 0}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={dashboard.pillarBoost[p.key] || 0}
                      onChange={(e) =>
                        updateDashboard({
                          pillarBoost: {
                            ...dashboard.pillarBoost,
                            [p.key]: Number(e.target.value),
                          },
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="cd-opt-foot">
              <button
                type="button"
                className="action"
                onClick={() => {
                  updateDashboard({
                    range: defaultDashboardLook.range,
                    frameCount: defaultDashboardLook.frameCount,
                    weeklyTarget: defaultDashboardLook.weeklyTarget,
                    compact: false,
                    widgets: { ...defaultDashboardLook.widgets },
                    order: [...dashboardBoardIds],
                    sizes: { ...defaultDashboardSizes },
                    pillarBoost: { ...defaultDashboardLook.pillarBoost },
                  });
                  notify("Dashboard layout reset (photos & check-ins kept)");
                }}
              >
                <RotateCcw size={14} /> Reset layout
              </button>
              <button
                type="button"
                className="action fill"
                onClick={() => setOptionsOpen(false)}
              >
                <X size={14} /> Done
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
