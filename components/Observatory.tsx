import { useEffect, useState } from "react";
import type { Entity } from "@/lib/model";
import { today } from "@/lib/model";
import { call } from "@/lib/account";
import { client, message, db } from "@/lib/cloud";
type Report = {
  total: number;
  minutes: number;
  complete: number;
  months: { month: string; records: number }[];
  kinds: { kind: string; records: number }[];
};
export default function Observatory({
  demo,
  rows,
}: {
  demo: boolean;
  rows: Entity[];
}) {
  const [period, setPeriod] = useState("Month"),
    [report, setReport] = useState<Report | null>(null),
    [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    const start = new Date();
    if (period === "Week") start.setDate(start.getDate() - 6);
    if (period === "Month") start.setDate(1);
    if (period === "Year") start.setMonth(0, 1);
    const from =
      period === "Lifetime"
        ? null
        : period === "Day"
          ? today()
          : start.toISOString().slice(0, 10);
    const to = today();
    async function run() {
      if (!demo) {
        if (!db)
          return call<Report>("report", { start_day: from, end_day: to });
        const { data, error } = await client().rpc("activity_report", {
          start_day: from,
          end_day: to,
        });
        if (error) throw error;
        return data as Report;
      }
      const subset = rows.filter(
        (e) =>
          !e.archived && (!from || e.event_date >= from) && e.event_date <= to,
      );
      const m: Record<string, number> = {},
        k: Record<string, number> = {};
      subset.forEach((e) => {
        const month = e.event_date.slice(0, 7);
        m[month] = (m[month] || 0) + 1;
        k[e.kind] = (k[e.kind] || 0) + 1;
      });
      return {
        total: subset.length,
        minutes: subset.reduce(
          (n, e) => n + (Number(e.details.Minutes) || 0),
          0,
        ),
        complete: subset.filter(
          (e) =>
            e.modules.includes("Compass") && e.details.Status === "Complete",
        ).length,
        months: Object.entries(m)
          .sort()
          .map(([month, records]) => ({ month, records })),
        kinds: Object.entries(k).map(([kind, records]) => ({ kind, records })),
      };
    }
    setReport(null);
    setErr("");
    run()
      .then((r) => {
        if (live) setReport(r);
      })
      .catch((e) => {
        if (live) setErr(message(e));
      });
    return () => {
      live = false;
    };
  }, [period, rows, demo]);
  return (
    <>
      <div className="subtabs">
        {["Day", "Week", "Month", "Year", "Lifetime"].map((x) => (
          <button
            className={period === x ? "selected" : ""}
            onClick={() => setPeriod(x)}
            key={x}
          >
            {x}
          </button>
        ))}
      </div>
      {err && <p role="alert">{err}</p>}
      {report ? (
        <>
          <div className="metrics">
            {[
              ["Recorded entries", report.total],
              ["Logged minutes", report.minutes],
              ["Completed plans", report.complete],
            ].map(([label, n]) => (
              <div className="panel pad" key={label}>
                <small>{label}</small>
                <strong>{n}</strong>
              </div>
            ))}
          </div>
          <section className="panel pad">
            <h2>Activity over time</h2>
            {report.months.map((m) => (
              <div className="bar-row" key={m.month}>
                <span>{m.month.slice(0, 7)}</span>
                <i
                  style={{
                    width:
                      Math.max(
                        1,
                        (m.records /
                          Math.max(...report.months.map((r) => r.records))) *
                          65,
                      ) + "%",
                  }}
                />
                <b>{m.records}</b>
              </div>
            ))}
            {!report.total && (
              <p className="muted">No entries are recorded in this period.</p>
            )}
            <small>
              Counts reflect recorded activity. Time includes only entries with
              minutes logged.
            </small>
          </section>
          <section className="panel pad">
            <h2>Record types</h2>
            {report.kinds.map((k) => (
              <div className="focus-row" key={k.kind}>
                <strong>{k.kind}</strong>
                <small>{k.records}</small>
              </div>
            ))}
          </section>
        </>
      ) : (
        !err && <p>Loading report…</p>
      )}
    </>
  );
}
