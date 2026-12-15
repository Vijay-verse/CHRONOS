import { useState, useEffect } from "react";
import { Plus, Minus, Orbit, Clock3 } from "lucide-react";
import {
  domains,
  catalog,
  type Domain,
  type Entity,
  type Prefs,
  dateLabel,
  today,
} from "@/lib/model";
import { Glyph, type Screen } from "./Icons";
export function RecordList({
  rows,
  edit,
  numbered = false,
}: {
  numbered?: boolean;
  rows: Entity[];
  edit: (e: Entity) => void;
}) {
  return (
    <div className="record-list">
      {rows.map((e, index) => (
        <button className="record-row" key={e.id} onClick={() => edit(e)}>
          <span
            className="rec-icon"
            style={{
              color: e.modules[0] ? catalog[e.modules[0]].color : undefined,
            }}
          >
            <Glyph name={e.modules[0] || "Inbox"} />
          </span>
          <span className="rec-text">
            <strong>
              {numbered && "[" + (index + 1) + "] "}
              {e.title}
            </strong>
            <small>
              {e.kind}
              {e.tags.length
                ? " · " +
                  e.tags
                    .slice(0, 3)
                    .map((t) => "#" + t)
                    .join(" ")
                : ""}
            </small>
          </span>
          <time>{dateLabel(e.event_date)}</time>
        </button>
      ))}
    </div>
  );
}
export function OrbitMap({
  counts,
  go,
  compact = false,
}: {
  counts: Partial<Record<Domain, number>>;
  go: (s: Screen) => void;
  compact?: boolean;
}) {
  const [zoom, setZoom] = useState(1);
  const active = domains.filter((m) => counts[m]);
  return (
    <div className={"orbit-map" + (compact ? " compact" : "")}>
      <div className="star-field" />
      <svg
        viewBox="0 0 600 268"
        role="group"
        aria-label="Orbit map of modules containing records"
      >
        <g transform={"translate(300 134) scale(" + zoom + ")"}>
          <g fill="none" stroke="currentColor" className="orbit-lines">
            <ellipse rx="211" ry="86" transform="rotate(-12)" />
            <ellipse rx="145" ry="63" transform="rotate(16)" />
            <circle r="43" strokeDasharray="2 7" />
          </g>
          <circle r="24" fill="#bca274" opacity=".12" />
          <path d="m0 -14 3 10 11 4-11 3-3 11-3-11-11-3 11-4z" fill="#d7ba83" />
          <text y="42" textAnchor="middle" className="orbit-text">
            You
          </text>
          {active.map((m, i) => {
            const a = (2 * Math.PI * i) / active.length - 0.6,
              x = Math.cos(a) * 200,
              y = Math.sin(a) * 85;
            return (
              <g
                key={m}
                role="button"
                tabIndex={0}
                aria-label={m + ", " + counts[m] + " records"}
                onClick={() => go(m)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    go(m);
                  }
                }}
                className="svg-link"
              >
                <title>
                  {m} · {counts[m]} records
                </title>
                <circle
                  cx={x}
                  cy={y}
                  r="18"
                  fill={catalog[m].color}
                  opacity=".09"
                />
                <circle
                  cx={x}
                  cy={y}
                  r={Math.min(9, 3 + Math.log2(1 + Number(counts[m])))}
                  fill={catalog[m].color}
                />
                <text
                  x={x}
                  y={y + 22}
                  textAnchor="middle"
                  className="orbit-text"
                >
                  {m}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
      <div className="zoom">
        <button
          aria-label="Zoom orbit out"
          onClick={() => setZoom(Math.max(0.65, zoom - 0.1))}
        >
          <Minus size={14} />
        </button>
        <button
          aria-label="Zoom orbit in"
          onClick={() => setZoom(Math.min(1.5, zoom + 0.1))}
        >
          <Plus size={14} />
        </button>
      </div>
    </div>
  );
}
export default function Dashboard({
  prefs,
  counts,
  agenda,
  rows,
  go,
  edit,
  add,
}: {
  prefs: Prefs;
  agenda: Entity[];
  counts: Partial<Record<Domain, number>>;
  rows: Entity[];
  go: (s: Screen) => void;
  edit: (e: Entity) => void;
  add: () => void;
}) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, []);
  const day = today(now ?? new Date()),
    week = new Date(day + "T12:00:00");
  week.setDate(week.getDate() + 7);
  const schedule = agenda
    .flatMap((record) => {
      const d = record.details;
      const actions: {
        record: Entity;
        date: string;
        label: string;
        module: Domain;
      }[] = [];
      const addAction = (date: string, label: string, module: Domain) => {
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
          !Number.isFinite(Date.parse(date))
        )
          return;
        actions.push({ record, date, label, module });
      };
      if (
        record.modules.includes("Compass") &&
        d.Status !== "Complete" &&
        d["Due date"] &&
        d["Due date"] <= today(week)
      )
        addAction(d["Due date"], "Due", "Compass");
      if (
        record.modules.includes("Atlas") &&
        d["Recall question"] &&
        d["Recall answer"] &&
        (!d["Next review"] || d["Next review"] <= day)
      )
        addAction(d["Next review"] || day, "Review", "Atlas");
      if (
        record.modules.includes("Horizon") &&
        d.Status !== "Revisited" &&
        d["Revisit date"] &&
        d["Revisit date"] <= day
      )
        addAction(d["Revisit date"], "Revisit", "Horizon");
      return actions;
    })
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 6);
  return (
    <>
      <div className="workspace-title">
        <div>
          <div className="eyebrow gold">
            <i /> UNIVERSE
          </div>
          <h1>
            {now && now.getHours() < 12
              ? "Good morning"
              : now && now.getHours() < 18
                ? "Good afternoon"
                : "Good evening"}
            {prefs.name ? ", " + prefs.name : ""}.
          </h1>
          <p>
            {prefs.chapter
              ? "Current life chapter · " + prefs.chapter
              : "Your universe at a glance."}
          </p>
        </div>
        <span className="date-block">
          <Clock3 size={14} />
          {now?.toLocaleString(undefined, {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })}
        </span>
      </div>
      <section className="panel map-panel">
        <div className="panel-title">
          <h2>Your constellation</h2>
          <span>
            <Orbit size={14} />{" "}
            {Object.keys(counts).filter((k) => counts[k as Domain]).length}{" "}
            active domains
          </span>
        </div>
        <OrbitMap counts={counts} go={go} />
      </section>
      {!!schedule.length && (
        <section className="panel agenda">
          <div className="panel-title">
            <h2>On your horizon</h2>
            <span>Due now and this week</span>
          </div>
          {schedule.map(({ record, date, label, module }) => (
            <button
              key={record.id + module}
              className="record-row"
              onClick={() => edit(record)}
            >
              <span
                className="rec-icon"
                style={{ color: catalog[module].color }}
              >
                <Glyph name={module} />
              </span>
              <span className="rec-text">
                <strong>{record.title}</strong>
                <small>
                  {module} · {label}
                  {record.details.Priority && module === "Compass"
                    ? " · " + record.details.Priority
                    : ""}
                </small>
              </span>
              <time dateTime={date}>
                {date === day ? "Today" : dateLabel(date)}
              </time>
            </button>
          ))}
        </section>
      )}
      <div className="dashboard-pair">
        <section className="panel">
          <div className="panel-title">
            <h2>Recent entries</h2>
            <button onClick={() => go("Timeline")}>View timeline</button>
          </div>
          {rows.length ? (
            <RecordList rows={rows.slice(0, 5)} edit={edit} />
          ) : (
            <div className="empty">
              <p>Your first entry starts here.</p>
              <button onClick={add} className="text-btn">
                Capture a thought
              </button>
            </div>
          )}
        </section>
        <section className="panel">
          <div className="panel-title">
            <h2>In focus</h2>
            <button onClick={() => go("Settings")}>Customize</button>
          </div>
          {prefs.dashboard.map((m) => (
            <button className="focus-row" onClick={() => go(m)} key={m}>
              <span style={{ color: catalog[m].color }}>
                <Glyph name={m} />
              </span>
              <strong>{m}</strong>
              <small>
                {counts[m] || 0} {counts[m] === 1 ? "record" : "records"}
              </small>
            </button>
          ))}
        </section>
      </div>
    </>
  );
}
