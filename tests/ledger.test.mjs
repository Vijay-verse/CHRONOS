import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { registerHooks } from "node:module";
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "./model" && context.parentURL?.endsWith(".ts"))
      return next("./model.ts", context);
    return next(specifier, context);
  },
});
const { blank, defaults } = await import("../lib/model.ts");
const { inspectCapture, relatedEntries } = await import("../lib/capture.ts");
const { initialize, ledger } = await import("../lib/ledger.ts");

test("Study suggestions are reviewable and leave the new entry untouched", () => {
  const row = blank();
  row.content =
    "Today I studied machine learning for two hours, understood linear regression, but struggled with gradient descent. I think I might want to pursue AI engineering.";
  const suggestions = inspectCapture(row.content);
  const values = Object.fromEntries(
    suggestions.hints.map((h) => [h.field, h.value]),
  );
  assert.equal(values.Minutes, "120");
  assert.equal(values["Concept understood"], "linear regression");
  assert.equal(values["Needs review"], "gradient descent");
  assert.equal(values.Interests, "AI engineering");
  assert.equal(values["Action plan"], "Review gradient descent");
  assert.deepEqual(row.modules, []);
  assert.deepEqual(suggestions.modules, [
    "Genesis",
    "Atlas",
    "Ascend",
    "Compass",
    "Horizon",
  ]);
  assert.equal(
    relatedEntries({ ...row, tags: ["data"] }, [
      { ...blank(), title: "Prior work", tags: ["Data"] },
    ])[0].reason,
    "Shared tag · Data",
  );
});
test("Hosted schema survives a round trip with full text, due dates and consent checks", () => {
  const db = new DatabaseSync(":memory:");
  const copy = new DatabaseSync(":memory:");
  try {
    initialize(db);
    db.prepare(
      "insert into account(id,username,salt,passhash,recovery,prefs) values(?,?,?,?,?,?)",
    ).run(
      crypto.randomUUID(),
      "fixture",
      "test",
      "test",
      "test",
      JSON.stringify(defaults),
    );
    const item = ledger(db, "save", {
      record: {
        ...blank("Compass"),
        title: "Water plants",
        details: { "Due date": "2026-05-07" },
      },
    });
    const privateRow = ledger(db, "save", {
      record: { ...blank("Mirror"), title: "Water journal", ai_allowed: true },
    });
    const card = ledger(db, "save", {
      record: {
        ...blank("Atlas"),
        title: "Hydrology",
        details: { "Recall question": "Why?", "Recall answer": "Learn more." },
      },
    });
    const other = ledger(db, "save", {
      record: {
        ...blank("Horizon"),
        title: "Reconsider",
        details: { "Revisit date": "2026-05-01" },
      },
    });
    copy.deserialize(db.serialize());
    const search = (filter) =>
      ledger(copy, "search", { filter, offset: 0, limit: 10 });
    assert.equal(search({ search: "water" }).length, 2);
    assert.equal(search({ search: "water", ai: true }).length, 0);
    assert.throws(() =>
      ledger(copy, "oracleSources", { ids: [privateRow.id] }),
    );
    const due = (day) =>
      ledger(copy, "overview", { day })
        .agenda.map((x) => x.id)
        .sort();
    assert.deepEqual(due("2026-05-01"), [other.id, item.id, card.id].sort());
    assert.deepEqual(due("2026-04-01"), [card.id]);
    ledger(copy, "save", {
      record: { ...item, details: { ...item.details, Status: "Complete" } },
    });
    assert.deepEqual(due("2026-05-01"), [other.id, card.id].sort());
    assert.throws(() => ledger(copy, "save", { record: item }));
    assert.equal(
      ledger(copy, "history", { id: item.id })[0].snapshot.title,
      item.title,
    );
  } finally {
    db.close();
    copy.close();
  }
});

test("only an exact offline replay can acknowledge a lost save response", () => {
  const db = new DatabaseSync(":memory:");
  try {
    initialize(db);
    const draft = {
      ...blank(),
      title: "Disconnected",
      details: { Project: "Notes", Day: "Sunday" },
    };
    const saved = ledger(db, "save", { record: draft });
    const retry = ledger(db, "save", { record: draft, retry: true });
    assert.deepEqual(retry, saved);
    assert.equal(ledger(db, "history", { id: draft.id }).length, 0);
    assert.throws(
      () =>
        ledger(db, "save", {
          record: { ...draft, title: "Different" },
          retry: true,
        }),
      /changed/,
    );
    assert.throws(() => ledger(db, "save", { record: draft }), /changed/);
  } finally {
    db.close();
  }
});
