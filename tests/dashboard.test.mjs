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
const { defaults } = await import("../lib/model.ts");
const { defaultLook, defaultDashboardLook, normalizeLook } = await import(
  "../lib/studio.ts"
);

function setupDb() {
  const db = new DatabaseSync(":memory:");
  initialize(db);
  db.prepare(
    "insert into account(id,username,salt,passhash,recovery,prefs) values(?,?,?,?,?,?)",
  ).run(
    randomUUID(),
    "dash-tester",
    "salt",
    "hash",
    "recovery",
    JSON.stringify(defaults),
  );
  return db;
}

test("normalizeLook backfills dashboardView for legacy accounts", () => {
  const legacy = { ...defaultLook };
  delete legacy.dashboardView;
  const out = normalizeLook(legacy);
  assert.deepEqual(out.dashboardView, defaultDashboardLook);
  assert.equal(out.dashboardView.frameCount, 6);
  assert.equal(out.dashboardView.range, "30D");
  assert.equal(out.dashboardView.widgets.distribution, true);
  assert.equal(out.dashboardView.widgets.cadence, true);
  assert.ok(out.dashboardView.order.includes("distribution"));
  assert.equal(out.dashboardView.sizes.graph, "two-thirds");
});

test("appearance stores dashboardView and photoUnused protects frame photos", () => {
  const db = setupDb();
  try {
    const framePhotoId = randomUUID();
    const unusedPhotoId = randomUUID();
    const settings = {
      ...defaultLook,
      dashboardView: {
        ...defaultDashboardLook,
        range: "90D",
        frameCount: 8,
        weeklyTarget: 10,
        compact: true,
        order: ["photos", "graph", "goals", "growth", "stats"],
        sizes: { ...defaultDashboardLook.sizes, photos: "half", graph: "full" },
        frames: [
          { id: framePhotoId, caption: "Morning light", source: "upload" },
        ],
        pillarBoost: {
          mind: 20,
          reflection: 15,
          goals: 30,
          wellbeing: 10,
          creativity: 25,
          connection: 5,
        },
        checkins: [
          {
            date: "2026-12-19",
            mood: "Focused",
            energy: 5,
            note: "Shipped the premium dashboard",
          },
        ],
      },
    };
    assert.equal(ledger(db, "appearance", { settings }), true);
    const saved = ledger(db, "profile", {});
    assert.equal(saved.appearance.dashboardView.range, "90D");
    assert.equal(saved.appearance.dashboardView.frameCount, 8);
    assert.equal(saved.appearance.dashboardView.frames[0].id, framePhotoId);
    assert.equal(saved.appearance.dashboardView.checkins[0].mood, "Focused");
    assert.equal(saved.appearance.dashboardView.order[0], "photos");
    assert.equal(saved.appearance.dashboardView.sizes.photos, "half");
    // Photo referenced in dashboardView.frames must be protected
    assert.equal(ledger(db, "photoUnused", { id: framePhotoId }), false);
    assert.equal(ledger(db, "photoUnused", { id: unusedPhotoId }), true);
  } finally {
    db.close();
  }
});

test("appearance rejects invalid dashboardView photo IDs and out-of-range values", () => {
  const db = setupDb();
  try {
    assert.throws(() =>
      ledger(db, "appearance", {
        settings: {
          ...defaultLook,
          dashboardView: {
            ...defaultDashboardLook,
            frames: [{ id: "not-a-uuid", caption: "Bad" }],
          },
        },
      }),
    );
    assert.throws(() =>
      ledger(db, "appearance", {
        settings: {
          ...defaultLook,
          dashboardView: {
            ...defaultDashboardLook,
            weeklyTarget: 999,
          },
        },
      }),
    );
    assert.throws(() =>
      ledger(db, "appearance", {
        settings: {
          ...defaultLook,
          dashboardView: {
            ...defaultDashboardLook,
            checkins: [
              { date: "invalid", mood: "Calm", energy: 3, note: "" },
            ],
          },
        },
      }),
    );
  } finally {
    db.close();
  }
});
