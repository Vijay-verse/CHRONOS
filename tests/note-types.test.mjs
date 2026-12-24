import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addTreeChild,
  addTreeSibling,
  countTreeNodes,
  deleteTreeNode,
  getNoteFormat,
  indentTreeNode,
  moveTreeNode,
  noteStyleClass,
  outdentTreeNode,
  safeParseTable,
  safeParseTree,
  serializeTree,
  tableToPlainText,
  treeToOutlineText,
} from "../lib/note-types.ts";

test("tree operations add, indent, outdent, move, delete, and serialize cleanly", () => {
  const root = [{ id: "a", text: "Root A", children: [] }];
  const withSib = addTreeSibling(root, "a", "Root B");
  assert.equal(withSib.tree.length, 2);

  const withChild = addTreeChild(withSib.tree, "a", "Child A1");
  assert.equal(countTreeNodes(withChild.tree), 3);

  const indented = indentTreeNode(withChild.tree, withSib.newId);
  assert.equal(indented.length, 1);
  assert.equal(indented[0].children.length, 2);

  const outdented = outdentTreeNode(indented, withSib.newId);
  assert.equal(outdented.length, 2);

  const moved = moveTreeNode(outdented, withSib.newId, -1);
  assert.equal(moved[0].text, "Root B");

  const deleted = deleteTreeNode(moved, withChild.newId);
  assert.equal(countTreeNodes(deleted), 2);

  const raw = serializeTree(deleted);
  const parsed = safeParseTree(raw);
  assert.equal(countTreeNodes(parsed), 2);

  const outline = treeToOutlineText(deleted);
  assert.ok(outline.includes("- Root B"));
  assert.ok(outline.includes("- Root A"));
});

test("safeParseTree handles invalid JSON safely", () => {
  const fallback = safeParseTree("{not-json");
  assert.ok(fallback.length >= 1);
  assert.ok(countTreeNodes(fallback) >= 1);
});

test("table parsing and plain-text export work accurately", () => {
  const tbl = safeParseTable(
    JSON.stringify({ headers: ["Idea", "Impact"], rows: [["Notes tree", "High"]] }),
  );
  assert.deepEqual(tbl.headers, ["Idea", "Impact"]);
  assert.equal(tableToPlainText(tbl), "Idea | Impact\nNotes tree | High");
});

test("getNoteFormat and noteStyleClass default safely", () => {
  assert.equal(getNoteFormat({}), "standard");
  assert.equal(getNoteFormat({ NoteFormat: "tree" }), "tree");
  assert.equal(getNoteFormat({ NoteFormat: "unknown" }), "standard");
  assert.equal(
    noteStyleClass({
      NotePattern: "dotted",
      NoteFont: "serif",
      NoteSize: "lg",
      NoteSpacing: "relaxed",
      NoteAlign: "center",
    }),
    "nstyle npaper-dotted nfont-serif nsize-lg nspace-relaxed nalign-center",
  );
});
