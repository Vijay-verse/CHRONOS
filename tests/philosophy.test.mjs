import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const { rows, paths, closing } = JSON.parse(
  readFileSync(new URL("../lib/philosophy.json", import.meta.url), "utf8"),
);
test("The four parts keep the original quote order and attributions", () => {
  assert.equal(rows.length, 150);
  assert.equal(new Set(rows.map((x) => x.text)).size, rows.length);
  for (const [i, r] of rows.entries()) {
    assert.equal(r.n, i + 1);
    assert.equal(
      r.section,
      r.n <= 18
        ? "Images"
        : r.n <= 25
          ? "Personal philosophy"
          : r.n <= 39
            ? "Scripture"
            : "Original writing",
    );
    assert.ok(r.theme && r.text);
    assert.equal(r.text.includes("&#x20;"), false);
    assert.equal(!!r.ref, r.section === "Scripture");
  }
  assert.match(rows[6].note, /Reconstructed/);
  assert.match(rows[8].note, /Attributed/);
  assert.equal(rows[25].ref, "Bhagavad Gita 2.47");
  assert.equal(rows[38].ref, "Mundaka Upanishad 3.1.6");
  assert.equal(rows.filter((x) => x.verse).length, 10);
  assert.equal(closing.length, 14);
});
test("Every reading path uses valid distinct quote numbers", () => {
  assert.equal(Object.keys(paths).length, 7);
  for (const values of Object.values(paths)) {
    assert.ok(values.length > 1);
    assert.equal(new Set(values).size, values.length);
    for (const n of values) assert.equal(rows[n - 1].n, n);
  }
});
