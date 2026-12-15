import { useState } from "react";
import { Download, Upload } from "lucide-react";
import { type Account, call, setAccount } from "@/lib/account";
import { client, db, message, fields } from "@/lib/cloud";
import {
  domains,
  download,
  type Entity,
  type Prefs,
  type Edge,
} from "@/lib/model";
async function all(table: string, cols = "*") {
  const result = [];
  if (!db) {
    for (let start = 0; ; start += 40) {
      const batch = await call<unknown[]>("export", { table, offset: start });
      result.push(...batch);
      if (batch.length < 40) return result;
    }
  }
  for (let start = 0; ; start += 400) {
    const { data, error } = await client()
      .from(table)
      .select(cols)
      .order("id")
      .range(start, start + 399);
    if (error) throw error;
    result.push(...data);
    if (data.length < 400) break;
  }
  return result;
}
export default function Settings({
  prefs,
  apply,
  demo,
  rows,
  edges,
  importDemo,
  user,
  refresh,
}: {
  prefs: Prefs;
  apply: (p: Prefs) => Promise<void>;
  demo: boolean;
  rows: Entity[];
  edges: Edge[];
  importDemo: (r: Entity[], e: Edge[]) => void;
  user: Account | null;
  refresh: () => void;
}) {
  const [p, setP] = useState(prefs),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [fmt, setFmt] = useState("JSON"),
    [restore, setRestore] = useState<File | null>(null),
    [confirm, setConfirm] = useState(""),
    [danger, setDanger] = useState(false),
    [password, setPassword] = useState("");
  async function work(fn: () => Promise<void>) {
    setBusy(true);
    setNote("");
    try {
      await fn();
    } catch (e) {
      setNote(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function backup() {
    const entries = demo
      ? rows
      : ((await all("entities", fields)) as unknown as Entity[]);
    const relationships = demo
      ? edges
      : await all("relationships", "id,from_id,to_id,relation");
    if (fmt === "JSON") {
      const versions = demo
        ? []
        : await all("versions", "id,entity_id,revision,snapshot,recorded_at");
      download(
        "chronos-backup.json",
        JSON.stringify(
          {
            format: "chronos/1",
            exported_at: new Date().toISOString(),
            preferences: prefs,
            entities: entries,
            relationships,
            versions,
            vault_manifest: demo
              ? []
              : await all("vault_files", "id,label,folder,bytes"),
          },
          null,
          2,
        ),
        "application/json",
      );
    } else if (fmt === "Markdown")
      download(
        "chronos-records.md",
        entries
          .map(
            (e) =>
              "# " +
              e.title +
              "\n\n" +
              e.event_date +
              " · " +
              e.kind +
              "\n\n" +
              e.content +
              "\n\n" +
              (e.source || ""),
          )
          .join("\n\n---\n\n"),
        "text/markdown",
      );
    else {
      const cell = (s: string) =>
        '"' +
        (/^[\s]*[=+\-@]/.test(s) ? "'" : "") +
        s.replaceAll('"', '""') +
        '"';
      download(
        "chronos-records.csv",
        [
          ["Title", "Date", "Type", "Modules", "Content", "Source"],
          ...entries.map((e) => [
            e.title,
            e.event_date,
            e.kind,
            e.modules.join(", "),
            e.content,
            e.source,
          ]),
        ]
          .map((r) => r.map(cell).join(","))
          .join("\r\n"),
        "text/csv",
      );
    }
    setNote("Export downloaded. Back up file contents separately from Vault.");
  }
  async function restoreNow() {
    if (!restore) return;
    if (restore.size > 64000000)
      throw Error("The selected backup is over 64 MB.");
    const b = JSON.parse(await restore.text());
    if (
      b?.format !== "chronos/1" ||
      !Array.isArray(b.entities) ||
      !Array.isArray(b.relationships) ||
      b.entities.some(
        (e: Entity) =>
          !e ||
          typeof e.title !== "string" ||
          !e.title.trim() ||
          typeof e.content !== "string" ||
          typeof e.original !== "string" ||
          typeof e.kind !== "string" ||
          !e.details ||
          typeof e.details !== "object" ||
          Object.values(e.details).some((x) => typeof x !== "string") ||
          !/^\d{4}-\d{2}-\d{2}$/.test(e.event_date) ||
          !Array.isArray(e.modules) ||
          e.modules.some((m) => !domains.includes(m)) ||
          !Array.isArray(e.tags) ||
          e.tags.some((t) => typeof t !== "string") ||
          typeof e.id !== "string" ||
          !/^[a-f\d-]{36}$/i.test(e.id),
      )
    )
      throw Error("This file is not a valid CHRONOS backup.");
    // Historical snapshots and file metadata are archival. Only send current records and links.
    const backup = {
      format: b.format,
      entities: b.entities,
      relationships: b.relationships,
    };
    if (
      !demo &&
      new Blob([JSON.stringify(backup)]).size > (db ? 16000000 : 4000000)
    )
      throw Error(
        "Current records and links exceed the " +
          (db ? 16 : 4) +
          " MB restore limit. Split the backup into smaller sets, importing links last.",
      );
    if (demo)
      importDemo(
        b.entities.map((e: Entity) => ({ ...e, ai_allowed: false })),
        b.relationships,
      );
    else if (!db) await call("restore", { backup });
    else {
      const { error } = await client().rpc("restore_universe", { backup });
      if (error) throw error;
    }
    setRestore(null);
    refresh();
    setNote(
      "Imported missing records and connections. Existing records were preserved.",
    );
  }
  async function deleteAccount() {
    if (!user || confirm !== "DELETE MY UNIVERSE") return;
    if (!db) {
      await call("deleteAccount", { confirmation: confirm, password });
      setAccount(null);
      window.dispatchEvent(new Event("chronos-logout"));
      return;
    }
    const s = client(),
      bucket = s.storage.from("chronos-vault");
    for (;;) {
      const r = await bucket.list(user.id, { limit: 100 });
      if (r.error) throw r.error;
      if (!r.data.length) break;
      const d = await bucket.remove(r.data.map((x) => user.id + "/" + x.name));
      if (d.error) throw d.error;
    }
    const { error } = await s.rpc("delete_my_account", {
      confirmation: confirm,
    });
    if (error) throw error;
    await s.auth.signOut({ scope: "local" });
  }
  return (
    <div className="settings-grid">
      <section className="panel pad">
        <h2>Your workspace</h2>
        <form
          className="form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            work(async () => {
              await apply(p);
              setNote("Preferences saved.");
            });
          }}
        >
          <label>
            Display name
            <input
              maxLength={80}
              value={p.name}
              onChange={(e) => setP({ ...p, name: e.target.value })}
            />
          </label>
          <label>
            Current life chapter
            <input
              maxLength={160}
              value={p.chapter}
              onChange={(e) => setP({ ...p, chapter: e.target.value })}
            />
          </label>
          <label>
            Appearance
            <select
              value={p.theme}
              onChange={(e) =>
                setP({ ...p, theme: e.target.value as Prefs["theme"] })
              }
            >
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </select>
          </label>
          <label>Dashboard focus</label>
          <div className="chips">
            {domains.map((m) => (
              <button
                type="button"
                key={m}
                aria-pressed={p.dashboard.includes(m)}
                className={"chip " + (p.dashboard.includes(m) ? "active" : "")}
                onClick={() =>
                  setP({
                    ...p,
                    dashboard: p.dashboard.includes(m)
                      ? p.dashboard.filter((x) => x !== m)
                      : [...p.dashboard, m],
                  })
                }
              >
                {m}
              </button>
            ))}
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={p.mirror_ai}
              onChange={(e) => setP({ ...p, mirror_ai: e.target.checked })}
            />
            Allow Oracle access to individually approved Mirror entries
          </label>
          <button className="gold-button" disabled={busy}>
            Save preferences
          </button>
        </form>
      </section>
      <div className="form-stack">
        <section className="panel pad form-stack">
          <h2>Data ownership</h2>
          <label>
            Export format
            <select value={fmt} onChange={(e) => setFmt(e.target.value)}>
              {["JSON", "Markdown", "CSV"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <button
            className="ghost-button"
            disabled={busy}
            onClick={() => work(backup)}
          >
            <Download size={15} />
            Export records
          </button>
          <label>
            Restore a CHRONOS JSON backup
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => setRestore(e.target.files?.[0] || null)}
            />
          </label>
          <small>
            Restores missing records and relationships. AI access resets to
            private. Re-upload file contents in Vault.
          </small>
          <button
            className="ghost-button"
            disabled={!restore || busy}
            onClick={() => work(restoreNow)}
          >
            <Upload size={15} />
            Import backup
          </button>
        </section>
        {!demo && (
          <section className="panel pad form-stack">
            <h2>Delete account</h2>
            <p className="muted">
              Permanently remove your records, file contents, and account.
            </p>
            {danger ? (
              <>
                {!db && (
                  <label>
                    Current password
                    <input
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </label>
                )}
                <label>
                  Type DELETE MY UNIVERSE
                  <input
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                  />
                </label>
                <button
                  className="danger"
                  disabled={
                    confirm !== "DELETE MY UNIVERSE" ||
                    busy ||
                    (!db && password.length < 12)
                  }
                  onClick={() => work(deleteAccount)}
                >
                  Permanently delete account
                </button>
                <button className="quiet" onClick={() => setDanger(false)}>
                  Cancel
                </button>
              </>
            ) : (
              <button className="quiet" onClick={() => setDanger(true)}>
                Delete my universe…
              </button>
            )}
          </section>
        )}
      </div>
      {note && (
        <p role="status" className="notice">
          {note}
        </p>
      )}
    </div>
  );
}
