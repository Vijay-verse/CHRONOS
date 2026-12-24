// Structured note types, Notes Tree helpers, and per-note typography/paper
// customization stored cleanly inside entry.details (100% Supabase-synced and
// backward-compatible with all existing plain-text notes and journals).

export const NOTE_FORMATS = [
  { id: "standard", label: "Rich note", hint: "Formatted text & links" },
  { id: "tree", label: "Notes tree", hint: "Collapsible outline & map" },
  { id: "checklist", label: "Checklist", hint: "Trackable tasks" },
  { id: "cornell", label: "Cornell", hint: "Cues, notes & summary" },
  { id: "columns", label: "Columns", hint: "Side-by-side compare" },
  { id: "table", label: "Table", hint: "Rows & columns grid" },
] as const;
export type NoteFormat = (typeof NOTE_FORMATS)[number]["id"];

export const NOTE_FONTS = [
  { id: "sans", label: "Sans", stack: '"DM Sans", sans-serif' },
  { id: "serif", label: "Serif", stack: '"Cormorant Garamond", Georgia, serif' },
  { id: "editorial", label: "Editorial", stack: "Fraunces, Georgia, serif" },
  { id: "mono", label: "Mono", stack: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" },
  { id: "hand", label: "Handwritten", stack: "Caveat, cursive" },
] as const;
export type NoteFont = (typeof NOTE_FONTS)[number]["id"];

export const NOTE_SIZES = [
  { id: "sm", label: "S", px: "13.5px" },
  { id: "md", label: "M", px: "15.5px" },
  { id: "lg", label: "L", px: "18px" },
  { id: "xl", label: "XL", px: "21px" },
] as const;
export type NoteSize = (typeof NOTE_SIZES)[number]["id"];

export const NOTE_SPACINGS = [
  { id: "tight", label: "Compact", lh: "1.4" },
  { id: "normal", label: "Normal", lh: "1.65" },
  { id: "relaxed", label: "Relaxed", lh: "1.95" },
] as const;
export type NoteSpacing = (typeof NOTE_SPACINGS)[number]["id"];

export const NOTE_ALIGNS = ["left", "center", "justify"] as const;
export type NoteAlign = (typeof NOTE_ALIGNS)[number];

export const NOTE_PATTERNS = [
  { id: "plain", label: "Plain" },
  { id: "lined", label: "Lined" },
  { id: "dotted", label: "Dotted" },
  { id: "grid", label: "Grid" },
  { id: "warm", label: "Warm" },
] as const;
export type NotePattern = (typeof NOTE_PATTERNS)[number]["id"];

export const NOTE_BADGES = [
  "",
  "Pinned",
  "Important",
  "Idea",
  "Study",
  "Draft",
  "Reference",
  "Private",
] as const;

export const TREE_COLORS = [
  "",
  "#c9b6ff",
  "#67e8f9",
  "#94d8bc",
  "#f6da76",
  "#f1a4bb",
  "#a8c9ff",
] as const;

export const MAX_DETAILS_FIELD = 3900;

export type TreeNode = {
  id: string;
  text: string;
  done?: boolean;
  collapsed?: boolean;
  color?: string;
  children: TreeNode[];
};

export function makeNodeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().slice(0, 8);
  }
  return Math.random().toString(36).slice(2, 10);
}

export function defaultTree(): TreeNode[] {
  return [
    {
      id: makeNodeId(),
      text: "Main idea",
      children: [
        { id: makeNodeId(), text: "Branch 1", children: [] },
        { id: makeNodeId(), text: "Branch 2", children: [] },
      ],
    },
  ];
}

export function safeParseTree(raw?: string): TreeNode[] {
  if (!raw) return defaultTree();
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.length) return defaultTree();
    const normalize = (arr: unknown[], depth = 0): TreeNode[] => {
      if (depth > 8) return [];
      const out: TreeNode[] = [];
      for (const item of arr.slice(0, 60)) {
        if (!item || typeof item !== "object") continue;
        const o = item as Record<string, unknown>;
        out.push({
          id: typeof o.id === "string" && o.id ? o.id.slice(0, 24) : makeNodeId(),
          text: typeof o.text === "string" ? o.text.slice(0, 220) : "",
          ...(o.done ? { done: true } : {}),
          ...(o.collapsed ? { collapsed: true } : {}),
          ...(typeof o.color === "string" && /^#[0-9a-fA-F]{6}$/.test(o.color)
            ? { color: o.color }
            : {}),
          children: Array.isArray(o.children)
            ? normalize(o.children, depth + 1)
            : [],
        });
      }
      return out;
    };
    const tree = normalize(parsed);
    return tree.length ? tree : defaultTree();
  } catch {
    return defaultTree();
  }
}

export function serializeTree(nodes: TreeNode[]): string {
  // Strip false/empty optional fields to keep JSON compact inside details limit
  const compact = (arr: TreeNode[]): Record<string, unknown>[] =>
    arr.map((n) => {
      const o: Record<string, unknown> = {
        id: n.id,
        text: n.text,
        children: compact(n.children),
      };
      if (n.done) o.done = true;
      if (n.collapsed) o.collapsed = true;
      if (n.color) o.color = n.color;
      return o;
    });
  return JSON.stringify(compact(nodes));
}

export function countTreeNodes(nodes: TreeNode[]): number {
  let total = 0;
  for (const n of nodes) total += 1 + countTreeNodes(n.children);
  return total;
}

export function treeToOutlineText(nodes: TreeNode[], depth = 0): string {
  const lines: string[] = [];
  const indent = "  ".repeat(depth);
  for (const n of nodes) {
    const label = n.text.trim() || "(untitled)";
    const mark = n.done ? "- [x] " : "- ";
    lines.push(`${indent}${mark}${label}`);
    if (n.children.length) {
      lines.push(treeToOutlineText(n.children, depth + 1));
    }
  }
  return lines.join("\n");
}

export function updateTreeNode(
  nodes: TreeNode[],
  id: string,
  updater: (n: TreeNode) => TreeNode,
): TreeNode[] {
  return nodes.map((n) =>
    n.id === id
      ? updater(n)
      : n.children.length
        ? { ...n, children: updateTreeNode(n.children, id, updater) }
        : n,
  );
}

export function addTreeChild(
  nodes: TreeNode[],
  parentId: string,
  text = "",
): { tree: TreeNode[]; newId: string } {
  const newId = makeNodeId();
  const child: TreeNode = { id: newId, text, children: [] };
  const walk = (arr: TreeNode[]): TreeNode[] =>
    arr.map((n) =>
      n.id === parentId
        ? { ...n, collapsed: false, children: [...n.children, child] }
        : { ...n, children: walk(n.children) },
    );
  return { tree: walk(nodes), newId };
}

export function addTreeSibling(
  nodes: TreeNode[],
  targetId: string,
  text = "",
): { tree: TreeNode[]; newId: string } {
  const newId = makeNodeId();
  const sib: TreeNode = { id: newId, text, children: [] };
  const walk = (arr: TreeNode[]): TreeNode[] => {
    const idx = arr.findIndex((n) => n.id === targetId);
    if (idx !== -1) {
      return [...arr.slice(0, idx + 1), sib, ...arr.slice(idx + 1)];
    }
    return arr.map((n) =>
      n.children.length ? { ...n, children: walk(n.children) } : n,
    );
  };
  return { tree: walk(nodes), newId };
}

export function deleteTreeNode(nodes: TreeNode[], id: string): TreeNode[] {
  const filtered = nodes.filter((n) => n.id !== id);
  if (filtered.length !== nodes.length) return filtered;
  return nodes.map((n) =>
    n.children.length
      ? { ...n, children: deleteTreeNode(n.children, id) }
      : n,
  );
}

export function indentTreeNode(nodes: TreeNode[], id: string): TreeNode[] {
  const walk = (arr: TreeNode[]): TreeNode[] => {
    const idx = arr.findIndex((n) => n.id === id);
    if (idx > 0) {
      const node = arr[idx];
      const prev = arr[idx - 1];
      const nextPrev: TreeNode = {
        ...prev,
        collapsed: false,
        children: [...prev.children, node],
      };
      return [...arr.slice(0, idx - 1), nextPrev, ...arr.slice(idx + 1)];
    }
    return arr.map((n) =>
      n.children.length ? { ...n, children: walk(n.children) } : n,
    );
  };
  return walk(nodes);
}

export function outdentTreeNode(nodes: TreeNode[], id: string): TreeNode[] {
  const walk = (arr: TreeNode[]): TreeNode[] => {
    for (let i = 0; i < arr.length; i++) {
      const parent = arr[i];
      const cIdx = parent.children.findIndex((c) => c.id === id);
      if (cIdx !== -1) {
        const node = parent.children[cIdx];
        const nextParent: TreeNode = {
          ...parent,
          children: parent.children.filter((_, j) => j !== cIdx),
        };
        return [...arr.slice(0, i), nextParent, node, ...arr.slice(i + 1)];
      }
      if (parent.children.length) {
        const nextChildren = walk(parent.children);
        if (nextChildren !== parent.children) {
          return arr.map((n, j) =>
            j === i ? { ...n, children: nextChildren } : n,
          );
        }
      }
    }
    return arr;
  };
  return walk(nodes);
}

export function moveTreeNode(
  nodes: TreeNode[],
  id: string,
  delta: -1 | 1,
): TreeNode[] {
  const walk = (arr: TreeNode[]): TreeNode[] => {
    const idx = arr.findIndex((n) => n.id === id);
    if (idx !== -1) {
      const target = idx + delta;
      if (target < 0 || target >= arr.length) return arr;
      const copy = [...arr];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    }
    return arr.map((n) =>
      n.children.length ? { ...n, children: walk(n.children) } : n,
    );
  };
  return walk(nodes);
}

// Mini Table helpers
export type TableData = {
  headers: string[];
  rows: string[][];
};

export function defaultTable(): TableData {
  return {
    headers: ["Topic", "Notes", "Status"],
    rows: [
      ["", "", ""],
      ["", "", ""],
    ],
  };
}

export function safeParseTable(raw?: string): TableData {
  if (!raw) return defaultTable();
  try {
    const p = JSON.parse(raw) as Partial<TableData>;
    if (!Array.isArray(p.headers) || !p.headers.length || !Array.isArray(p.rows))
      return defaultTable();
    const cols = Math.min(8, Math.max(1, p.headers.length));
    const headers = p.headers
      .slice(0, cols)
      .map((h) => (typeof h === "string" ? h.slice(0, 80) : ""));
    const rows = p.rows.slice(0, 30).map((row) =>
      Array.from({ length: cols }, (_, ci) =>
        Array.isArray(row) && typeof row[ci] === "string"
          ? row[ci].slice(0, 200)
          : "",
      ),
    );
    return { headers, rows: rows.length ? rows : [Array(cols).fill("")] };
  } catch {
    return defaultTable();
  }
}

export function tableToPlainText(t: TableData): string {
  const head = t.headers.filter(Boolean).join(" | ");
  const body = t.rows
    .map((r) => r.join(" | ").trim())
    .filter(Boolean)
    .join("\n");
  return [head, body].filter(Boolean).join("\n");
}

// Note format & typography helpers
export function getNoteFormat(details: Record<string, string>): NoteFormat {
  const f = details.NoteFormat;
  if (
    f === "tree" ||
    f === "checklist" ||
    f === "cornell" ||
    f === "columns" ||
    f === "table"
  ) {
    return f;
  }
  return "standard";
}

export function noteStyleClass(details: Record<string, string>): string {
  const pattern = details.NotePattern || "plain";
  const font = details.NoteFont || "sans";
  const size = details.NoteSize || "md";
  const spacing = details.NoteSpacing || "normal";
  const align = details.NoteAlign || "left";
  return [
    "nstyle",
    `npaper-${pattern}`,
    `nfont-${font}`,
    `nsize-${size}`,
    `nspace-${spacing}`,
    `nalign-${align}`,
  ].join(" ");
}

export function formatLabel(f: NoteFormat): string {
  return NOTE_FORMATS.find((x) => x.id === f)?.label || "Note";
}
