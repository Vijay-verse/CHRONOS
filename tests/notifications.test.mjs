import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, next) {
    if (
      specifier.startsWith("./") &&
      !specifier.endsWith(".ts") &&
      !specifier.endsWith(".js") &&
      !specifier.endsWith(".mjs") &&
      context.parentURL?.endsWith(".ts")
    ) {
      return next(specifier + ".ts", context);
    }
    return next(specifier, context);
  },
});

const { initialize, ledger } = await import("../lib/ledger.ts");
const { defaults, blank } = await import("../lib/model.ts");
const { defaultLook, defaultNotificationPrefs, normalizeLook } = await import(
  "../lib/studio.ts"
);
const { evaluateDueAlerts } = await import("../lib/notifications.ts");

function setupDb() {
  const db = new DatabaseSync(":memory:");
  initialize(db);
  db.prepare(
    "insert into account(id,username,salt,passhash,recovery,prefs) values(?,?,?,?,?,?)",
  ).run(randomUUID(), "noti-user", "s", "h", "r", JSON.stringify(defaults));
  return db;
}

test("normalizeLook backfills notification prefs for legacy accounts", () => {
  const legacy = { ...defaultLook };
  delete legacy.notifications;
  const out = normalizeLook(legacy);
  assert.deepEqual(out.notifications, defaultNotificationPrefs);
});

test("appearance persists notification prefs and rejects invalid times", () => {
  const db = setupDb();
  try {
    const prefs = {
      ...defaultNotificationPrefs,
      dailyDigestEnabled: true,
      dailyDigestTime: "08:30",
      goalLeadDays: 3,
      custom: [
        {
          id: randomUUID(),
          title: "Evening reflection",
          date: "2026-12-20",
          time: "21:00",
          repeat: "daily",
          enabled: true,
          note: "Write 3 lines",
        },
      ],
    };
    assert.equal(
      ledger(db, "appearance", {
        settings: { ...defaultLook, notifications: prefs },
      }),
      true,
    );
    const saved = ledger(db, "profile", {});
    assert.equal(saved.appearance.notifications.dailyDigestTime, "08:30");
    assert.equal(saved.appearance.notifications.custom[0].title, "Evening reflection");

    assert.throws(() =>
      ledger(db, "appearance", {
        settings: {
          ...defaultLook,
          notifications: { ...prefs, dailyDigestTime: "25:99" },
        },
      }),
    );
  } finally {
    db.close();
  }
});

test("evaluateDueAlerts handles custom reminders, entry reminders, goals, repeats, snooze, and digest", () => {
  const now = new Date("2026-12-20T10:30:00");
  const goalDueSoon = {
    ...blank("Compass"),
    kind: "Goal",
    title: "Finish portfolio",
    details: { "Due date": "2026-12-21", Progress: "40", Status: "In progress" },
  };
  const goalDone = {
    ...blank("Compass"),
    kind: "Goal",
    title: "Done goal",
    details: { "Due date": "2026-12-20", Progress: "100", Status: "Complete" },
  };
  const entryRem = {
    ...blank("Mirror"),
    kind: "Note",
    title: "Call Alex",
    details: { Reminder: "2026-12-20T10:00", ReminderRepeat: "none" },
  };
  const futureRem = {
    ...blank("Mirror"),
    kind: "Note",
    title: "Later note",
    details: { Reminder: "2026-12-20T15:00", ReminderRepeat: "none" },
  };
  const prefs = {
    enabled: true,
    goalDueAlerts: true,
    goalLeadDays: 1,
    dailyDigestEnabled: true,
    dailyDigestTime: "09:00",
    sound: false,
    custom: [
      {
        id: "r1",
        title: "Hydrate",
        date: "2026-12-19",
        time: "09:00",
        repeat: "daily",
        enabled: true,
        note: "",
      },
      {
        id: "r2",
        title: "Sunday review",
        date: "2026-12-13", // Sunday, same weekday as 2026-12-20
        time: "10:00",
        repeat: "weekly",
        enabled: true,
        note: "",
      },
      {
        id: "r3",
        title: "Monthly reset",
        date: "2026-11-20",
        time: "08:00",
        repeat: "monthly",
        enabled: true,
        note: "",
      },
      {
        id: "r4",
        title: "Disabled one",
        date: "2026-12-20",
        time: "08:00",
        repeat: "none",
        enabled: false,
        note: "",
      },
    ],
  };

  const alerts = evaluateDueAlerts(
    [goalDueSoon, goalDone, entryRem, futureRem],
    prefs,
    now,
    {},
    {},
  );
  const titles = alerts.map((a) => a.title);
  assert.ok(titles.includes("Hydrate"));
  assert.ok(titles.includes("Sunday review"));
  assert.ok(titles.includes("Monthly reset"));
  assert.ok(titles.includes("Call Alex"));
  assert.ok(titles.includes("Finish portfolio"));
  assert.ok(titles.includes("Daily goal check-in"));
  assert.ok(!titles.includes("Done goal"));
  assert.ok(!titles.includes("Later note"));
  assert.ok(!titles.includes("Disabled one"));

  // Verify fired dedupe & snooze suppress properly
  const afterFired = evaluateDueAlerts(
    [goalDueSoon, entryRem],
    prefs,
    now,
    { "digest:daily": "2026-12-20", "rem:r1": "2026-12-20" },
    { [`goal:${goalDueSoon.id}:2026-12-21`]: now.getTime() + 3600000 },
  );
  const afterTitles = afterFired.map((a) => a.title);
  assert.ok(!afterTitles.includes("Daily goal check-in"));
  assert.ok(!afterTitles.includes("Hydrate"));
  assert.ok(!afterTitles.includes("Finish portfolio"));
  assert.ok(afterTitles.includes("Call Alex"));
});
