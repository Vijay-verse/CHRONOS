import type { Entity } from "./model";
import {
  type CustomReminder,
  type NotificationPrefs,
  type Page,
  type ReminderRepeat,
  kind,
  progress,
} from "./studio";

export type DueAlert = {
  key: string;
  source: "goal" | "entry" | "reminder" | "digest";
  title: string;
  body: string;
  dueLabel: string;
  targetPage: Page;
  entryId?: string;
  reminderId?: string;
  repeat: ReminderRepeat;
  urgency: "overdue" | "now" | "soon" | "digest";
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}

export function localDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function localTimeKey(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function dayDiff(fromISO: string, toISO: string): number {
  const a = new Date(fromISO + "T12:00:00").getTime();
  const b = new Date(toISO + "T12:00:00").getTime();
  return Math.round((b - a) / 86400000);
}

function matchesRepeat(
  startISO: string,
  todayISO: string,
  repeat: ReminderRepeat,
): boolean {
  if (repeat === "none") return todayISO >= startISO;
  if (todayISO < startISO) return false;
  if (repeat === "daily") return true;
  if (repeat === "weekly") {
    return (
      new Date(startISO + "T12:00:00").getDay() ===
      new Date(todayISO + "T12:00:00").getDay()
    );
  }
  if (repeat === "monthly") {
    return startISO.slice(8, 10) === todayISO.slice(8, 10);
  }
  return false;
}

export function evaluateDueAlerts(
  entries: Entity[],
  prefs: NotificationPrefs,
  now: Date = new Date(),
  fired: Record<string, string> = {},
  snoozed: Record<string, number> = {},
): DueAlert[] {
  if (!prefs.enabled) return [];
  const todayISO = localDateKey(now);
  const timeNow = localTimeKey(now);
  const nowMs = now.getTime();
  const out: DueAlert[] = [];

  const isSuppressed = (key: string, token: string) => {
    if (fired[key] === token) return true;
    const until = snoozed[key];
    return typeof until === "number" && until > nowMs;
  };

  // 1. Custom standalone reminders
  for (const r of prefs.custom) {
    if (!r.enabled) continue;
    const dueDate = matchesRepeat(r.date, todayISO, r.repeat);
    if (!dueDate) continue;
    // If today is the start/repeat date, wait until scheduled time.
    // For past-due one-time reminders, surface immediately.
    const isPastDay = r.repeat === "none" && r.date < todayISO;
    if (!isPastDay && timeNow < r.time) continue;
    const key = `rem:${r.id}`;
    const token = r.repeat === "none" ? "once" : todayISO;
    if (isSuppressed(key, token)) continue;
    out.push({
      key,
      source: "reminder",
      title: r.title,
      body: r.note || (r.repeat === "none" ? "Scheduled reminder" : `Repeats ${r.repeat}`),
      dueLabel: isPastDay ? `Overdue · ${r.date}` : `Today · ${r.time}`,
      targetPage: "Dashboard",
      reminderId: r.id,
      repeat: r.repeat,
      urgency: isPastDay ? "overdue" : "now",
    });
  }

  // 2. Entry-level reminders (any Goal, Date, Note, Journal, Memory, etc.)
  for (const e of entries) {
    if (e.archived) continue;
    const rem = e.details.Reminder || "";
    const m = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d)$/.exec(rem);
    if (!m) continue;
    const rDate = m[1];
    const rTime = `${m[2]}:${m[3]}`;
    const repRaw = e.details.ReminderRepeat || "none";
    const repeat: ReminderRepeat =
      repRaw === "daily" || repRaw === "weekly" || repRaw === "monthly"
        ? repRaw
        : "none";
    if (!matchesRepeat(rDate, todayISO, repeat)) continue;
    const isPastDay = repeat === "none" && rDate < todayISO;
    if (!isPastDay && timeNow < rTime) continue;
    const key = `entry:${e.id}:${rem}`;
    const token = repeat === "none" ? "once" : todayISO;
    if (isSuppressed(key, token)) continue;
    const k = kind(e);
    out.push({
      key,
      source: "entry",
      title: e.title,
      body: e.details.ReminderNote || `${k} reminder`,
      dueLabel: isPastDay ? `Overdue · ${rDate}` : `Today · ${rTime}`,
      targetPage:
        k === "Goal"
          ? "Goals"
          : k === "Journal"
            ? "Journal"
            : k === "Date"
              ? "Calendar"
              : "Dashboard",
      entryId: e.id,
      repeat,
      urgency: isPastDay ? "overdue" : "now",
    });
  }

  // 3. Automatic Goal due-date alerts
  const activeGoals = entries.filter(
    (e) => !e.archived && kind(e) === "Goal" && progress(e) < 100,
  );
  if (prefs.goalDueAlerts) {
    for (const g of activeGoals) {
      const due = g.details["Due date"];
      if (!due || !/^\d{4}-\d{2}-\d{2}$/.test(due)) continue;
      const diff = dayDiff(todayISO, due);
      if (diff > prefs.goalLeadDays) continue;
      const key = `goal:${g.id}:${due}`;
      if (isSuppressed(key, todayISO)) continue;
      const pct = progress(g);
      out.push({
        key,
        source: "goal",
        title: g.title,
        body:
          diff < 0
            ? `Goal is ${Math.abs(diff)} day${Math.abs(diff) === 1 ? "" : "s"} overdue (${pct}% done)`
            : diff === 0
              ? `Goal due today (${pct}% done)`
              : `Goal due in ${diff} day${diff === 1 ? "" : "s"} (${pct}% done)`,
        dueLabel:
          diff < 0
            ? `${Math.abs(diff)}d overdue`
            : diff === 0
              ? "Due today"
              : `In ${diff}d`,
        targetPage: "Goals",
        entryId: g.id,
        repeat: "none",
        urgency: diff < 0 ? "overdue" : diff === 0 ? "now" : "soon",
      });
    }
  }

  // 4. Daily Goal check-in digest
  if (prefs.dailyDigestEnabled && timeNow >= prefs.dailyDigestTime) {
    const key = "digest:daily";
    if (!isSuppressed(key, todayISO)) {
      const overdueCount = activeGoals.filter(
        (g) => g.details["Due date"] && g.details["Due date"] < todayISO,
      ).length;
      out.push({
        key,
        source: "digest",
        title: "Daily goal check-in",
        body: activeGoals.length
          ? `You have ${activeGoals.length} active goal${activeGoals.length === 1 ? "" : "s"}${overdueCount ? ` (${overdueCount} overdue)` : ""}. Log today’s progress!`
          : "Take a minute to review your universe and set today’s intention.",
        dueLabel: `Today · ${prefs.dailyDigestTime}`,
        targetPage: "Dashboard",
        repeat: "daily",
        urgency: "digest",
      });
    }
  }

  return out;
}

export function playSoftChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.38);
    osc.onended = () => {
      void ctx.close().catch(() => {});
    };
  } catch {
    // Ignore audio restrictions silently
  }
}

export function browserNotificationPermission(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window))
    return "unsupported";
  return Notification.permission;
}

export async function requestBrowserNotifications(): Promise<
  NotificationPermission | "unsupported"
> {
  if (typeof window === "undefined" || !("Notification" in window))
    return "unsupported";
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function deliverBrowserNotification(
  alert: Pick<DueAlert, "key" | "title" | "body" | "targetPage">,
  sound = false,
): Promise<boolean> {
  if (sound) playSoftChime();
  if (typeof window === "undefined" || !("Notification" in window))
    return false;
  if (Notification.permission !== "granted") return false;
  const targetUrl =
    alert.targetPage === "Dashboard"
      ? "/#dashboard"
      : alert.targetPage === "Goals"
        ? "/#goals"
        : alert.targetPage === "Journal"
          ? "/#journal"
          : alert.targetPage === "Calendar"
            ? "/#calendar"
            : "/";
  const options: NotificationOptions = {
    body: alert.body,
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: alert.key,
    data: { url: targetUrl },
  };
  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && "showNotification" in reg) {
        await reg.showNotification(alert.title, options);
        return true;
      }
    }
    new Notification(alert.title, options);
    return true;
  } catch {
    return false;
  }
}

export function loadFiredMap(owner: string): Record<string, string> {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(`chronos-noti-fired:${owner || "guest"}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveFiredMap(owner: string, map: Record<string, string>) {
  if (typeof localStorage === "undefined") return;
  try {
    const entries = Object.entries(map).slice(-200);
    localStorage.setItem(
      `chronos-noti-fired:${owner || "guest"}`,
      JSON.stringify(Object.fromEntries(entries)),
    );
  } catch {
    // Ignore storage quota issues
  }
}

export function loadSnoozeMap(owner: string): Record<string, number> {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(`chronos-noti-snooze:${owner || "guest"}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveSnoozeMap(owner: string, map: Record<string, number>) {
  if (typeof localStorage === "undefined") return;
  try {
    const now = Date.now();
    const active = Object.entries(map)
      .filter(([, until]) => typeof until === "number" && until > now)
      .slice(-100);
    localStorage.setItem(
      `chronos-noti-snooze:${owner || "guest"}`,
      JSON.stringify(Object.fromEntries(active)),
    );
  } catch {
    // Ignore storage quota issues
  }
}

export function createCustomReminder(
  title: string,
  date: string,
  time: string,
  repeat: ReminderRepeat,
  note: string,
): CustomReminder {
  return {
    id: crypto.randomUUID(),
    title: title.trim().slice(0, 120),
    date,
    time,
    repeat,
    enabled: true,
    note: note.trim().slice(0, 200),
  };
}
