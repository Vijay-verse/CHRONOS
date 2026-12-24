import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  GitFork,
  ListTree,
  Plus,
  Trash2,
} from "lucide-react";
import {
  MAX_DETAILS_FIELD,
  TREE_COLORS,
  type TreeNode,
  addTreeChild,
  addTreeSibling,
  countTreeNodes,
  deleteTreeNode,
  indentTreeNode,
  makeNodeId,
  moveTreeNode,
  outdentTreeNode,
  serializeTree,
  updateTreeNode,
} from "@/lib/note-types";

function MindBranch({
  node,
  editable,
  onSelect,
  onToggleCollapse,
}: {
  node: TreeNode;
  editable?: boolean;
  onSelect?: (id: string) => void;
  onToggleCollapse: (id: string) => void;
}) {
  const hasKids = node.children.length > 0;
  return (
    <div className="ntm-branch">
      <div
        className={"ntm-node" + (node.done ? " is-done" : "")}
        style={
          node.color
            ? ({ "--node-c": node.color } as React.CSSProperties)
            : undefined
        }
      >
        {node.color && <i className="ntm-dot" aria-hidden />}
        <button
          type="button"
          className="ntm-label"
          onClick={() => (editable && onSelect ? onSelect(node.id) : hasKids && onToggleCollapse(node.id))}
        >
          {node.text || "Untitled"}
        </button>
        {hasKids && (
          <button
            type="button"
            className="ntm-exp"
            aria-label={node.collapsed ? "Expand branch" : "Collapse branch"}
            onClick={() => onToggleCollapse(node.id)}
          >
            {node.collapsed ? `+${node.children.length}` : "−"}
          </button>
        )}
      </div>
      {hasKids && !node.collapsed && (
        <div className="ntm-children">
          {node.children.map((child) => (
            <MindBranch
              key={child.id}
              node={child}
              editable={editable}
              onSelect={onSelect}
              onToggleCollapse={onToggleCollapse}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function NoteTree({
  nodes,
  onChange,
  readOnly = false,
}: {
  nodes: TreeNode[];
  onChange?: (next: TreeNode[]) => void;
  readOnly?: boolean;
}) {
  const [view, setView] = useState<"outline" | "map">("outline");
  const [localNodes, setLocalNodes] = useState<TreeNode[]>(nodes);
  const focusId = useRef<string | null>(null);
  const current = readOnly || !onChange ? localNodes : nodes;

  function commit(next: TreeNode[]) {
    if (readOnly || !onChange) {
      setLocalNodes(next);
      return;
    }
    const serialized = serializeTree(next);
    if (serialized.length > MAX_DETAILS_FIELD) return;
    onChange(next);
  }

  function focusSoon(id: string) {
    focusId.current = id;
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLInputElement>(
        `[data-tree-id="${id}"]`,
      );
      if (el) {
        el.focus();
        el.select();
      }
      focusId.current = null;
    });
  }

  function setAllCollapsed(collapsed: boolean) {
    const walk = (arr: TreeNode[]): TreeNode[] =>
      arr.map((n) => ({
        ...n,
        collapsed: n.children.length ? collapsed : n.collapsed,
        children: walk(n.children),
      }));
    commit(walk(current));
  }

  function renderOutline(arr: TreeNode[], depth = 0) {
    return (
      <ul className={"ntr-list" + (depth > 0 ? " nested" : "")}>
        {arr.map((node, idx) => {
          const hasKids = node.children.length > 0;
          const nextColorIdx =
            (TREE_COLORS.indexOf(
              (node.color || "") as (typeof TREE_COLORS)[number],
            ) +
              1) %
            TREE_COLORS.length;
          return (
            <li key={node.id} className="ntr-item">
              <div
                className={"ntr-row" + (node.done ? " is-done" : "")}
                style={
                  node.color
                    ? ({ "--node-c": node.color } as React.CSSProperties)
                    : undefined
                }
              >
                <button
                  type="button"
                  className={"ntr-chevron" + (!hasKids ? " leaf" : "")}
                  aria-label={
                    hasKids
                      ? node.collapsed
                        ? "Expand branch"
                        : "Collapse branch"
                      : "Branch point"
                  }
                  onClick={() =>
                    hasKids &&
                    commit(
                      updateTreeNode(current, node.id, (n) => ({
                        ...n,
                        collapsed: !n.collapsed,
                      })),
                    )
                  }
                >
                  {hasKids ? (
                    node.collapsed ? (
                      <ChevronRight size={14} />
                    ) : (
                      <ChevronDown size={14} />
                    )
                  ) : (
                    <i className="ntr-bullet" />
                  )}
                </button>

                <button
                  type="button"
                  className={"ntr-check" + (node.done ? " on" : "")}
                  aria-label={node.done ? "Mark incomplete" : "Mark complete"}
                  aria-pressed={!!node.done}
                  onClick={() =>
                    commit(
                      updateTreeNode(current, node.id, (n) => ({
                        ...n,
                        done: !n.done,
                      })),
                    )
                  }
                >
                  {node.done && <Check size={11} />}
                </button>

                {readOnly ? (
                  <span className="ntr-text">
                    {node.color && <i className="ntm-dot" aria-hidden />}
                    {node.text || "Untitled"}
                  </span>
                ) : (
                  <input
                    data-tree-id={node.id}
                    type="text"
                    className="ntr-input"
                    maxLength={220}
                    value={node.text}
                    placeholder="Branch idea…"
                    aria-label="Tree node text"
                    onChange={(e) =>
                      commit(
                        updateTreeNode(current, node.id, (n) => ({
                          ...n,
                          text: e.target.value,
                        })),
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        const res = addTreeSibling(current, node.id, "");
                        commit(res.tree);
                        focusSoon(res.newId);
                      } else if (e.key === "Tab" && !e.shiftKey) {
                        e.preventDefault();
                        commit(indentTreeNode(current, node.id));
                        focusSoon(node.id);
                      } else if (e.key === "Tab" && e.shiftKey) {
                        e.preventDefault();
                        commit(outdentTreeNode(current, node.id));
                        focusSoon(node.id);
                      }
                    }}
                  />
                )}

                {!readOnly && (
                  <div className="ntr-ops">
                    <button
                      type="button"
                      title="Cycle color"
                      aria-label="Cycle branch color"
                      onClick={() =>
                        commit(
                          updateTreeNode(current, node.id, (n) => ({
                            ...n,
                            color: TREE_COLORS[nextColorIdx],
                          })),
                        )
                      }
                    >
                      <i
                        className="ntr-swatch"
                        style={{
                          background: node.color || "var(--line)",
                        }}
                      />
                    </button>
                    <button
                      type="button"
                      title="Add child branch"
                      aria-label="Add child branch"
                      onClick={() => {
                        const res = addTreeChild(current, node.id, "");
                        commit(res.tree);
                        focusSoon(res.newId);
                      }}
                    >
                      <Plus size={13} />
                    </button>
                    <button
                      type="button"
                      title="Indent (Tab)"
                      aria-label="Indent branch"
                      disabled={idx === 0}
                      onClick={() => commit(indentTreeNode(current, node.id))}
                    >
                      <ArrowRight size={12} />
                    </button>
                    <button
                      type="button"
                      title="Outdent (Shift+Tab)"
                      aria-label="Outdent branch"
                      disabled={depth === 0}
                      onClick={() => commit(outdentTreeNode(current, node.id))}
                    >
                      <ArrowLeft size={12} />
                    </button>
                    <button
                      type="button"
                      title="Move up"
                      aria-label="Move branch up"
                      disabled={idx === 0}
                      onClick={() => commit(moveTreeNode(current, node.id, -1))}
                    >
                      <ArrowUp size={12} />
                    </button>
                    <button
                      type="button"
                      title="Move down"
                      aria-label="Move branch down"
                      disabled={idx === arr.length - 1}
                      onClick={() => commit(moveTreeNode(current, node.id, 1))}
                    >
                      <ArrowDown size={12} />
                    </button>
                    <button
                      type="button"
                      className="danger"
                      title="Delete branch"
                      aria-label="Delete branch"
                      disabled={depth === 0 && arr.length === 1 && !node.children.length}
                      onClick={() => commit(deleteTreeNode(current, node.id))}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                )}
              </div>
              {hasKids && !node.collapsed && renderOutline(node.children, depth + 1)}
            </li>
          );
        })}
      </ul>
    );
  }

  const totalNodes = countTreeNodes(current);
  const usedBytes = serializeTree(current).length;

  return (
    <div className="ntr-wrap">
      <div className="ntr-toolbar">
        <div className="ntr-view-pills" role="tablist" aria-label="Tree view mode">
          <button
            type="button"
            role="tab"
            aria-selected={view === "outline"}
            onClick={() => setView("outline")}
          >
            <ListTree size={14} /> Outline
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "map"}
            onClick={() => setView("map")}
          >
            <GitFork size={14} /> Mind map
          </button>
        </div>
        <div className="ntr-meta">
          <span>
            {totalNodes} {totalNodes === 1 ? "node" : "nodes"}
          </span>
          <button type="button" onClick={() => setAllCollapsed(false)}>
            Expand
          </button>
          <button type="button" onClick={() => setAllCollapsed(true)}>
            Collapse
          </button>
        </div>
      </div>

      {view === "outline" ? (
        <div className="ntr-canvas">{renderOutline(current)}</div>
      ) : (
        <div className="ntm-canvas" role="region" aria-label="Visual mind map">
          {current.map((root) => (
            <MindBranch
              key={root.id}
              node={root}
              editable={!readOnly}
              onSelect={(id) => {
                setView("outline");
                focusSoon(id);
              }}
              onToggleCollapse={(id) =>
                commit(
                  updateTreeNode(current, id, (n) => ({
                    ...n,
                    collapsed: !n.collapsed,
                  })),
                )
              }
            />
          ))}
        </div>
      )}

      {!readOnly && (
        <div className="ntr-foot">
          <button
            type="button"
            className="ntr-add-root"
            onClick={() => {
              const id = makeNodeId();
              commit([...current, { id, text: "", children: [] }]);
              focusSoon(id);
            }}
          >
            <Plus size={14} /> Add root branch
          </button>
          <small>
            Enter: sibling · Tab: child · Shift+Tab: outdent
            {usedBytes > 3200 ? ` · ${Math.round((usedBytes / MAX_DETAILS_FIELD) * 100)}% full` : ""}
          </small>
        </div>
      )}
    </div>
  );
}
