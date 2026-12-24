import { Check, Plus, Trash2 } from "lucide-react";
import {
  MAX_DETAILS_FIELD,
  type TableData,
  safeParseTable,
} from "@/lib/note-types";

export function ChecklistNoteEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const rawLines = value ? value.replace(/\r\n/g, "\n").split("\n") : [];
  const items = rawLines.map((line) => {
    const m = /^[-*]\s+\[([ xX])\]\s*(.*)$/.exec(line);
    if (m) return { done: m[1].toLowerCase() === "x", text: m[2] };
    return { done: false, text: line };
  });

  const doneCount = items.filter((i) => i.done && i.text.trim()).length;
  const totalCount = items.filter((i) => i.text.trim()).length;
  const pct = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;

  function emit(next: { done: boolean; text: string }[]) {
    onChange(next.map((i) => `- [${i.done ? "x" : " "}] ${i.text}`).join("\n"));
  }

  return (
    <div className="nfmt-wrap">
      <div className="nfmt-progress">
        <span>
          <b>{doneCount}</b> of {totalCount} completed
        </span>
        <div className="nfmt-bar">
          <i style={{ width: `${pct}%` }} />
        </div>
        <em>{pct}%</em>
      </div>

      <div className="nfmt-checks">
        {(items.length ? items : [{ done: false, text: "" }]).map((item, idx) => (
          <div key={idx} className={"nfmt-check-row" + (item.done ? " done" : "")}>
            <button
              type="button"
              className={"ntr-check" + (item.done ? " on" : "")}
              aria-label={item.done ? "Uncheck item" : "Check item"}
              aria-pressed={item.done}
              onClick={() =>
                emit(
                  (items.length ? items : [{ done: false, text: "" }]).map((x, j) =>
                    j === idx ? { ...x, done: !x.done } : x,
                  ),
                )
              }
            >
              {item.done && <Check size={11} />}
            </button>
            <input
              type="text"
              maxLength={220}
              value={item.text}
              placeholder="To-do item…"
              aria-label={`Checklist item ${idx + 1}`}
              onChange={(e) =>
                emit(
                  (items.length ? items : [{ done: false, text: "" }]).map((x, j) =>
                    j === idx ? { ...x, text: e.target.value } : x,
                  ),
                )
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const base = items.length ? items : [{ done: false, text: "" }];
                  emit([
                    ...base.slice(0, idx + 1),
                    { done: false, text: "" },
                    ...base.slice(idx + 1),
                  ]);
                }
              }}
            />
            <button
              type="button"
              className="nfmt-del"
              aria-label="Remove item"
              onClick={() => emit(items.filter((_, j) => j !== idx))}
            >
              <Trash2 size={13} />
            </button>
          </div>
        ))}
      </div>

      <button
        type="button"
        className="ntr-add-root"
        onClick={() => emit([...items, { done: false, text: "" }])}
      >
        <Plus size={14} /> Add item
      </button>
    </div>
  );
}

export function CornellEditor({
  cues,
  notes,
  summary,
  onChange,
}: {
  cues: string;
  notes: string;
  summary: string;
  onChange: (patch: { cues?: string; notes?: string; summary?: string }) => void;
}) {
  return (
    <div className="nfmt-cornell">
      <div className="nfmt-cornell-top">
        <label className="nfmt-zone cues">
          <span>Cues & questions</span>
          <textarea
            rows={6}
            maxLength={3900}
            value={cues}
            placeholder={"Key terms\nQuestions to revisit\nPrompts…"}
            onChange={(e) => onChange({ cues: e.target.value })}
          />
        </label>
        <label className="nfmt-zone notes">
          <span>Main notes</span>
          <textarea
            rows={6}
            maxLength={64000}
            value={notes}
            placeholder="Write your main thoughts, concepts, examples…"
            onChange={(e) => onChange({ notes: e.target.value })}
          />
        </label>
      </div>
      <label className="nfmt-zone summary">
        <span>Summary & takeaway</span>
        <textarea
          rows={2}
          maxLength={3900}
          value={summary}
          placeholder="In 1–2 sentences, what matters most here?"
          onChange={(e) => onChange({ summary: e.target.value })}
        />
      </label>
    </div>
  );
}

export function TwoColEditor({
  leftTitle,
  rightTitle,
  leftBody,
  rightBody,
  onChange,
}: {
  leftTitle: string;
  rightTitle: string;
  leftBody: string;
  rightBody: string;
  onChange: (patch: {
    leftTitle?: string;
    rightTitle?: string;
    leftBody?: string;
    rightBody?: string;
  }) => void;
}) {
  return (
    <div className="nfmt-twocol">
      <div className="nfmt-col">
        <input
          type="text"
          maxLength={60}
          className="nfmt-col-title"
          value={leftTitle}
          placeholder="Left column (e.g. Pros)"
          onChange={(e) => onChange({ leftTitle: e.target.value })}
          aria-label="Left column title"
        />
        <textarea
          rows={6}
          maxLength={64000}
          value={leftBody}
          placeholder="Points for the left side…"
          onChange={(e) => onChange({ leftBody: e.target.value })}
        />
      </div>
      <div className="nfmt-col">
        <input
          type="text"
          maxLength={60}
          className="nfmt-col-title"
          value={rightTitle}
          placeholder="Right column (e.g. Cons)"
          onChange={(e) => onChange({ rightTitle: e.target.value })}
          aria-label="Right column title"
        />
        <textarea
          rows={6}
          maxLength={3900}
          value={rightBody}
          placeholder="Points for the right side…"
          onChange={(e) => onChange({ rightBody: e.target.value })}
        />
      </div>
    </div>
  );
}

export function TableNoteEditor({
  raw,
  onChange,
}: {
  raw?: string;
  onChange: (serialized: string) => void;
}) {
  const table: TableData = safeParseTable(raw);

  function commit(next: TableData) {
    const json = JSON.stringify(next);
    if (json.length > MAX_DETAILS_FIELD) return;
    onChange(json);
  }

  return (
    <div className="nfmt-table-wrap">
      <div className="nfmt-table-scroll">
        <table className="nfmt-table">
          <thead>
            <tr>
              {table.headers.map((h, ci) => (
                <th key={ci}>
                  <input
                    type="text"
                    maxLength={80}
                    value={h}
                    placeholder={`Column ${ci + 1}`}
                    onChange={(e) =>
                      commit({
                        ...table,
                        headers: table.headers.map((x, j) =>
                          j === ci ? e.target.value : x,
                        ),
                      })
                    }
                  />
                </th>
              ))}
              <th className="nfmt-tbl-act" aria-hidden />
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, ri) => (
              <tr key={ri}>
                {row.map((cell, ci) => (
                  <td key={ci}>
                    <input
                      type="text"
                      maxLength={200}
                      value={cell}
                      placeholder="…"
                      onChange={(e) =>
                        commit({
                          ...table,
                          rows: table.rows.map((r, rj) =>
                            rj === ri
                              ? r.map((c, cj) => (cj === ci ? e.target.value : c))
                              : r,
                          ),
                        })
                      }
                    />
                  </td>
                ))}
                <td className="nfmt-tbl-act">
                  <button
                    type="button"
                    aria-label="Remove row"
                    disabled={table.rows.length <= 1}
                    onClick={() =>
                      commit({
                        ...table,
                        rows: table.rows.filter((_, j) => j !== ri),
                      })
                    }
                  >
                    <Trash2 size={12} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="nfmt-tbl-btns">
        <button
          type="button"
          className="ntr-add-root"
          disabled={table.rows.length >= 25}
          onClick={() =>
            commit({
              ...table,
              rows: [...table.rows, table.headers.map(() => "")],
            })
          }
        >
          <Plus size={13} /> Add row
        </button>
        <button
          type="button"
          className="ntr-add-root"
          disabled={table.headers.length >= 6}
          onClick={() =>
            commit({
              headers: [...table.headers, `Col ${table.headers.length + 1}`],
              rows: table.rows.map((r) => [...r, ""]),
            })
          }
        >
          <Plus size={13} /> Add column
        </button>
        {table.headers.length > 2 && (
          <button
            type="button"
            className="ntr-add-root"
            onClick={() =>
              commit({
                headers: table.headers.slice(0, -1),
                rows: table.rows.map((r) => r.slice(0, -1)),
              })
            }
          >
            Remove column
          </button>
        )}
      </div>
    </div>
  );
}
