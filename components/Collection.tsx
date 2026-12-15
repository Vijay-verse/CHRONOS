import { useState } from "react";
import { Plus, Filter, Search } from "lucide-react";
import { catalog, domains, today, type Entity, type Domain } from "@/lib/model";
import { type Screen, Glyph } from "./Icons";
import { RecordList } from "./Dashboard";
import type { Filter as Query } from "@/lib/cloud";
export default function Collection({
  screen,
  items,
  edit,
  add,
  filter,
  change,
  save,
}: {
  screen: Screen;
  items: Entity[];
  edit: (e: Entity) => void;
  add: () => void;
  filter: Query;
  change: (f: Query) => void;
  save: (e: Entity) => Promise<void>;
}) {
  const [view, setView] = useState("List"),
    [extra, setExtra] = useState(false),
    [month, setMonth] = useState(today().slice(0, 7)),
    [flip, setFlip] = useState(false),
    [card, setCard] = useState(0),
    [err, setErr] = useState("");
  const domain = catalog[screen as Domain];
  const views =
    screen === "Compass"
      ? ["List", "Board", "Calendar"]
      : screen === "Atlas"
        ? ["List", "Recall"]
        : screen === "Horizon" || screen === "Genesis"
          ? ["List", "Compare"]
          : screen === "Timeline" || screen === "Archive"
            ? ["List", "Calendar"]
            : ["List"];
  const chooseView = (v: string) => {
    setView(v);
    if (v === "Calendar") filterMonth(month);
    else if (view === "Calendar") change({ ...filter, from: "", to: "" });
  };
  function filterMonth(m: string) {
    setMonth(m);
    const d = new Date(m + "-01T12:00:00");
    d.setMonth(d.getMonth() + 1);
    d.setDate(0);
    change({
      ...filter,
      from: m + "-01",
      to: m + "-" + String(d.getDate()).padStart(2, "0"),
    });
  }
  const cards = items.filter(
      (e) =>
        e.details["Recall question"] &&
        e.details["Recall answer"] &&
        (!e.details["Next review"] || e.details["Next review"] <= today()),
    ),
    current = cards[card % Math.max(cards.length, 1)];
  const mstart = new Date(month + "-01T12:00:00"),
    numDays = new Date(
      mstart.getFullYear(),
      mstart.getMonth() + 1,
      0,
    ).getDate();
  return (
    <>
      <div className="collection-tools">
        <div className="search-input">
          <Search size={16} />
          <input
            aria-label="Search records"
            placeholder="Search records"
            value={filter.search || ""}
            onChange={(e) => change({ ...filter, search: e.target.value })}
          />
        </div>
        <button
          className={"ghost-button " + (extra ? "on" : "")}
          onClick={() => setExtra(!extra)}
        >
          <Filter size={15} /> Filters
        </button>
      </div>
      {extra && (
        <div className="form-pair filter-row">
          {screen === "Timeline" && (
            <label>
              Module
              <select
                value={filter.module || ""}
                onChange={(e) =>
                  change({
                    ...filter,
                    module: (e.target.value || undefined) as Domain | undefined,
                  })
                }
              >
                <option value="">All modules</option>
                {domains.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Record type
            <select
              value={filter.kind || ""}
              onChange={(e) => change({ ...filter, kind: e.target.value })}
            >
              <option value="">All types</option>
              {[
                ...new Set([
                  "Note",
                  ...domains.flatMap((m) => catalog[m].kinds),
                ]),
              ]
                .sort()
                .map((k) => (
                  <option key={k}>{k}</option>
                ))}
            </select>
          </label>
          <label>
            From
            <input
              type="date"
              value={filter.from || ""}
              onChange={(e) => change({ ...filter, from: e.target.value })}
            />
          </label>
          <label>
            Through
            <input
              type="date"
              value={filter.to || ""}
              onChange={(e) => change({ ...filter, to: e.target.value })}
            />
          </label>
          <label>
            Tag
            <input
              value={filter.tag || ""}
              onChange={(e) => change({ ...filter, tag: e.target.value })}
            />
          </label>
          <label>
            Sort
            <select
              value={filter.asc ? "old" : "new"}
              onChange={(e) =>
                change({ ...filter, asc: e.target.value === "old" })
              }
            >
              <option value="new">Newest first</option>
              <option value="old">Oldest first</option>
            </select>
          </label>
          <button
            type="button"
            className="text-btn"
            onClick={() => {
              setView("List");
              change({});
            }}
          >
            Reset filters
          </button>
          <label className="check">
            <input
              type="checkbox"
              checked={!!filter.archived}
              onChange={(e) =>
                change({ ...filter, archived: e.target.checked })
              }
            />
            Archived only
          </label>
        </div>
      )}
      {views.length > 1 && (
        <div className="subtabs">
          {views.map((v) => (
            <button
              key={v}
              className={v === view ? "selected" : ""}
              onClick={() => chooseView(v)}
            >
              {v}
            </button>
          ))}
        </div>
      )}
      {screen === "Timeline" && view === "List" && (
        <div className="chips timeline-range">
          {[
            ["Today", 1],
            ["7 days", 7],
            ["30 days", 30],
            ["Year", 365],
            ["Lifetime", 0],
          ].map(([label, days]) => {
            const past = new Date();
            past.setDate(past.getDate() - Number(days) + 1);
            const from = days ? today(past) : "",
              to = days ? today() : "";
            const selected =
              (filter.from || "") === from && (filter.to || "") === to;
            return (
              <button
                key={label}
                aria-pressed={selected}
                className={"chip" + (selected ? " active" : "")}
                onClick={() => change({ ...filter, from, to })}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
      {view === "List" && (
        <section className="panel">
          {items.length ? (
            <RecordList rows={items} edit={edit} />
          ) : (
            <div className="empty">
              <Glyph name={screen} size={30} />
              <h2>
                {filter.search ? "No matching records" : "No records here yet"}
              </h2>
              <p>
                {filter.search
                  ? "Try a different search or adjust your filters."
                  : "Capture an entry to begin this part of your universe."}
              </p>
              <button className="ghost-button" onClick={add}>
                <Plus size={15} />
                New entry
              </button>
            </div>
          )}
        </section>
      )}
      {view === "Board" && (
        <div className="board">
          {["Planned", "In progress", "Complete"].map((status) => (
            <section className="panel pad" key={status}>
              <h3>{status}</h3>
              {items
                .filter(
                  (r) =>
                    (r.details.Status || "Planned") === status ||
                    (status === "Planned" &&
                      !["In progress", "Complete"].includes(r.details.Status)),
                )
                .map((r) => (
                  <div className="board-card" key={r.id}>
                    <button onClick={() => edit(r)}>{r.title}</button>
                    <select
                      aria-label={"Status for " + r.title}
                      value={r.details.Status || "Planned"}
                      onChange={(e) =>
                        save({
                          ...r,
                          details: { ...r.details, Status: e.target.value },
                        }).catch((x) => setErr(String(x.message || x)))
                      }
                    >
                      {["Planned", "In progress", "Complete"].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                ))}
            </section>
          ))}
        </div>
      )}
      {view === "Calendar" && (
        <section className="panel pad">
          <div className="field-line">
            <h2>
              {mstart.toLocaleDateString(undefined, {
                month: "long",
                year: "numeric",
              })}
            </h2>
            <input
              aria-label="Calendar month"
              type="month"
              value={month}
              onChange={(e) => {
                if (e.target.value) filterMonth(e.target.value);
              }}
            />
          </div>
          <div className="calendar">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <b key={d}>{d}</b>
            ))}
            {Array.from({ length: mstart.getDay() }, (_, i) => (
              <i key={"blank" + i} />
            ))}
            {Array.from({ length: numDays }, (_, i) => {
              const date = month + "-" + String(i + 1).padStart(2, "0");
              return (
                <div key={date}>
                  <strong>{i + 1}</strong>
                  {items
                    .filter((r) => r.event_date === date)
                    .map((r) => (
                      <button key={r.id} onClick={() => edit(r)}>
                        {r.title}
                      </button>
                    ))}
                </div>
              );
            })}
          </div>
        </section>
      )}
      {view === "Compare" && (
        <div className="compare-grid">
          {items.length ? (
            items.map((e) => (
              <article className="panel pad" key={e.id}>
                <small>
                  {e.kind} · {e.event_date}
                </small>
                <h2>{e.title}</h2>
                <p>{e.content}</p>
                {domain.fields
                  .filter((k) => e.details[k])
                  .map((k) => (
                    <p key={k}>
                      <b>{k}</b>
                      <br />
                      {e.details[k]}
                    </p>
                  ))}
                <button className="text-btn" onClick={() => edit(e)}>
                  Edit record
                </button>
              </article>
            ))
          ) : (
            <p className="muted">
              Add two or more entries to compare them here.
            </p>
          )}
        </div>
      )}
      {view === "Recall" && (
        <section className="panel pad form-stack">
          {current ? (
            <>
              <small>
                {cards.length} due · {current.title}
              </small>
              <h2>{current.details["Recall question"]}</h2>
              {flip ? (
                <>
                  <p>{current.details["Recall answer"]}</p>
                  <div className="actions">
                    {[1, 3, 7, 30].map((days) => (
                      <button
                        className="ghost-button"
                        key={days}
                        onClick={async () => {
                          try {
                            const d = new Date();
                            d.setDate(d.getDate() + days);
                            await save({
                              ...current,
                              details: {
                                ...current.details,
                                "Next review": today(d),
                                "Last reviewed": today(),
                              },
                            });
                            setFlip(false);
                            setCard(card + 1);
                          } catch (e) {
                            setErr(
                              e instanceof Error ? e.message : "Review failed",
                            );
                          }
                        }}
                      >
                        Review in {days}d
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <button className="ghost-button" onClick={() => setFlip(true)}>
                  Reveal answer
                </button>
              )}
            </>
          ) : (
            <p className="muted">
              No recall cards due in the loaded records. Add a recall question
              and answer in an Atlas record’s Details tab.
            </p>
          )}
        </section>
      )}
      {err && (
        <p className="notice" role="alert">
          {err}
        </p>
      )}
    </>
  );
}
