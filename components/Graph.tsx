import { useState, useRef } from "react";
import { Minus, Plus, Maximize2 } from "lucide-react";
import { catalog, type Entity, type Edge } from "@/lib/model";
export default function Graph({
  rows,
  edges,
  edit,
  change,
  remove,
}: {
  rows: Entity[];
  edges: Edge[];
  edit: (e: Entity) => void;
  change: (e: Edge) => void;
  remove: (e: Edge) => void;
}) {
  const [focus, setFocus] = useState(""),
    [zoom, setZoom] = useState(1),
    [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const visible = focus
    ? rows.filter(
        (r) =>
          r.id === focus ||
          edges.some(
            (e) =>
              (e.from_id === focus && e.to_id === r.id) ||
              (e.to_id === focus && e.from_id === r.id),
          ),
      )
    : rows;
  const pts = new Map(
    visible.map((e, i) => {
      const a = i * 2.39996,
        r =
          visible.length === 1
            ? 0
            : 82 + 105 * Math.sqrt(i / Math.max(1, visible.length - 1));
      return [e.id, { x: Math.cos(a) * r * 1.5, y: Math.sin(a) * r }];
    }),
  );
  return (
    <div className="panel graph">
      <div className="graph-tools">
        <label>
          Graph view
          <select value={focus} onChange={(e) => setFocus(e.target.value)}>
            <option value="">All visible records</option>
            {rows.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>
        </label>
        <div className="zoom">
          <button
            aria-label="Zoom graph out"
            onClick={() => setZoom(Math.max(0.4, zoom - 0.2))}
          >
            <Minus size={16} />
          </button>
          <button
            aria-label="Zoom graph in"
            onClick={() => setZoom(Math.min(4, zoom + 0.2))}
          >
            <Plus size={16} />
          </button>
          <button
            aria-label="Reset graph view"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
          >
            <Maximize2 size={15} />
          </button>
        </div>
      </div>
      <svg
        viewBox="0 0 820 470"
        className="graph-canvas"
        role="group"
        aria-label="Record relationships"
        onPointerDown={(e) => {
          if ((e.target as Element).closest("[role=button]")) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const k = 820 / e.currentTarget.getBoundingClientRect().width;
          const dx = (e.clientX - drag.current.x) * k,
            dy = (e.clientY - drag.current.y) * k;
          setPan((v) => ({ x: v.x + dx, y: v.y + dy }));
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <g
          transform={
            "translate(" +
            (410 + pan.x) +
            " " +
            (235 + pan.y) +
            ") scale(" +
            zoom +
            ")"
          }
        >
          {edges.map((e) => {
            const a = pts.get(e.from_id),
              b = pts.get(e.to_id);
            return a && b ? (
              <line
                key={e.id}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="var(--gold)"
                opacity=".55"
              />
            ) : null;
          })}
          {visible.map((e) => {
            const p = pts.get(e.id)!;
            return (
              <g
                key={e.id}
                className="svg-link"
                role="button"
                tabIndex={0}
                aria-label={e.title}
                onClick={() => edit(e)}
                onKeyDown={(k) => {
                  if (k.key === "Enter") edit(e);
                }}
                transform={"translate(" + p.x + " " + p.y + ")"}
              >
                <title>{e.title}</title>
                <circle
                  r="12"
                  opacity=".14"
                  fill={e.modules[0] ? catalog[e.modules[0]].color : "#c9ac78"}
                />
                <circle
                  r="4"
                  fill={e.modules[0] ? catalog[e.modules[0]].color : "#c9ac78"}
                />
                <text y="25" textAnchor="middle" className="orbit-text">
                  {e.title.slice(0, 22)}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
      <div className="panel-title">
        <h2>Stored connections</h2>
        <span>{edges.length} shown</span>
      </div>
      {edges.length ? (
        edges
          .filter((e) => !focus || e.from_id === focus || e.to_id === focus)
          .map((e) => (
            <div className="edge-row" key={e.id}>
              <span>
                {rows.find((x) => x.id === e.from_id)?.title}{" "}
                <em>{e.relation.toLowerCase()}</em>{" "}
                {rows.find((x) => x.id === e.to_id)?.title}
              </span>
              <button className="text-btn" onClick={() => change(e)}>
                Edit
              </button>
              <button className="quiet" onClick={() => remove(e)}>
                Remove
              </button>
            </div>
          ))
      ) : (
        <p className="pad muted">
          Open a record and choose Connections to create your first link.
        </p>
      )}
    </div>
  );
}
