"use client";
import { useEffect, useState } from "react";
import {
  Archive,
  Save,
  RotateCcw,
  Trash2,
  Sparkles,
  Link as LinkIcon,
} from "lucide-react";
import {
  catalog,
  domains,
  type Entity,
  relations,
  dateLabel,
} from "@/lib/model";
import {
  inspectCapture,
  relatedEntries,
  type CaptureHint,
} from "@/lib/capture";
import { message } from "@/lib/cloud";
import Modal from "./Modal";
import { Glyph } from "./Icons";
export default function Editor({
  initial,
  close,
  save,
  remove,
  connect,
  lookup,
  history,
  owner,
  saveDraft,
}: {
  initial: Entity;
  close: () => void;
  save: (e: Entity) => Promise<void>;
  remove: (e: Entity) => Promise<void>;
  connect: (a: string, b: string, r: string) => Promise<void>;
  lookup: (q: string) => Promise<Entity[]>;
  history: (e: Entity) => Promise<{ revision: number; snapshot: Entity }[]>;
  owner?: string;
  saveDraft?: (e: Entity, pass: string) => Promise<void>;
}) {
  const [e, setE] = useState(initial),
    [tab, setTab] = useState("Write"),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false),
    [deleting, setDeleting] = useState(false),
    [review, setReview] = useState(false),
    [discard, setDiscard] = useState(false),
    [tagText, setTagText] = useState(initial.tags.join(", ")),
    [past, setPast] = useState<{ revision: number; snapshot: Entity }[]>([]),
    [q, setQ] = useState(""),
    [targets, setTargets] = useState<Entity[]>([]),
    [target, setTarget] = useState(""),
    [rel, setRel] = useState(relations[0]),
    [pass, setPass] = useState("");
  const patch = (v: Partial<Entity>) => setE((a) => ({ ...a, ...v }));
  const detail = (key: string, v: string) =>
    patch({ details: { ...e.details, [key]: v } });
  const primary = e.modules[0];
  const normalized = () => ({
    ...e,
    tags: tagText
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  });
  const suggestions = review ? inspectCapture(e.title + " " + e.content) : null;
  const applyHint = (hint: CaptureHint) => {
    if (hint.apply === "tag") {
      setTagText([...new Set([...normalized().tags, hint.value])].join(", "));
      return;
    }
    const modules =
      hint.module && !e.modules.includes(hint.module)
        ? [...e.modules, hint.module]
        : e.modules;
    if (hint.apply === "source") patch({ source: hint.value });
    if (hint.apply === "date") patch({ event_date: hint.value });
    if (hint.apply === "detail" && hint.field)
      patch({ modules, details: { ...e.details, [hint.field]: hint.value } });
    if (hint.apply === "kind") patch({ modules, kind: hint.value });
  };
  const pendingHints =
    suggestions?.hints.filter((h) => {
      if (h.apply === "source") return !e.source;
      if (h.apply === "date") return e.event_date !== h.value;
      if (h.apply === "tag") return !normalized().tags.includes(h.value);
      if (h.apply === "detail" && h.field) return !e.details[h.field];
      if (h.apply === "kind")
        return (
          e.kind === "Note" ||
          (!e.revision && e.kind === initial.kind && e.kind !== h.value)
        );
      return false;
    }) ?? [];
  const related =
    tab === "Connections" && !q ? relatedEntries(normalized(), targets) : [];
  const changed = JSON.stringify(normalized()) !== JSON.stringify(initial);
  async function run(fn: () => Promise<void>) {
    setErr("");
    setBusy(true);
    try {
      await fn();
    } catch (x) {
      setErr(message(x));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    let live = true;
    if (tab === "History")
      history(initial)
        .then((x) => {
          if (live) setPast(x);
        })
        .catch((x) => {
          if (live) setErr(message(x));
        });
    return () => {
      live = false;
    };
  }, [tab, history, initial]);
  useEffect(() => {
    if (tab !== "Connections") return;
    let live = true;
    const t = setTimeout(
      () =>
        lookup(q)
          .then((x) => {
            if (live) setTargets(x.filter((r) => r.id !== initial.id));
          })
          .catch((x) => {
            if (live) setErr(message(x));
          }),
      220,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [tab, q, lookup, initial.id]);
  return (
    <Modal
      title={initial.revision ? "Record details" : "Universal capture"}
      onClose={() => {
        if (!busy) {
          if (changed) setDiscard(true);
          else close();
        }
      }}
      wide
    >
      {discard && (
        <div className="danger-box" role="alert">
          <p>Discard unsaved changes?</p>
          <button
            type="button"
            className="quiet"
            onClick={() => setDiscard(false)}
          >
            Keep writing
          </button>{" "}
          <button type="button" className="danger" onClick={close}>
            Discard changes
          </button>
        </div>
      )}
      <div className="subtabs">
        {[
          "Write",
          "Details",
          ...(initial.revision ? ["Connections", "History"] : []),
          ...(owner && saveDraft ? ["Offline draft"] : []),
        ].map((x) => (
          <button
            className={tab === x ? "selected" : ""}
            onClick={() => setTab(x)}
            key={x}
          >
            {x}
          </button>
        ))}
      </div>
      <form
        className="form-stack"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (busy || tab === "Offline draft") return;
          if (!e.title.trim()) {
            setTab("Write");
            setErr("Give this record a title.");
            return;
          }
          run(async () => {
            await save(normalized());
            close();
          });
        }}
      >
        {tab === "Write" && (
          <>
            <label>
              Title
              <input
                value={e.title}
                onChange={(x) => patch({ title: x.target.value })}
                maxLength={240}
                placeholder="What would you like to remember?"
                required
                autoFocus
              />
            </label>
            <label>
              Entry
              <textarea
                rows={6}
                value={e.content}
                onChange={(x) => patch({ content: x.target.value })}
                maxLength={64000}
                placeholder="Keep the thought in your own words…"
              />
            </label>
            <div className="field-line">
              <strong>File in your universe</strong>
              <button
                className="text-btn"
                type="button"
                onClick={() => setReview(!review)}
                aria-expanded={review}
              >
                <Sparkles size={14} />{" "}
                {review ? "Hide suggestions" : "Suggest modules"}
              </button>
            </div>
            {suggestions && (
              <div className="notice capture-review">
                <p>
                  {suggestions.modules.length
                    ? "Suggested from your wording · " +
                      suggestions.modules.join(", ")
                    : "No clear module match. You can keep this in your inbox."}
                </p>
                {suggestions.modules.some((m) => !e.modules.includes(m)) && (
                  <button
                    type="button"
                    className="text-btn"
                    onClick={() =>
                      patch({
                        modules: [
                          ...new Set([...e.modules, ...suggestions.modules]),
                        ],
                      })
                    }
                  >
                    Select suggested modules
                  </button>
                )}
                {!!pendingHints.length && (
                  <>
                    <small>
                      Choose any details to add. You can edit them in Details
                      before saving.
                    </small>
                    <div className="chips">
                      {pendingHints.map((h) => (
                        <button
                          type="button"
                          className="chip"
                          key={h.label + h.value}
                          onClick={() => applyHint(h)}
                        >
                          + {h.module && h.module + " · "}
                          {h.label} · {h.value}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
            <div className="chips">
              {domains.map((m) => (
                <button
                  type="button"
                  key={m}
                  aria-pressed={e.modules.includes(m)}
                  className={e.modules.includes(m) ? "chip active" : "chip"}
                  onClick={() =>
                    patch({
                      modules: e.modules.includes(m)
                        ? e.modules.filter((v) => v !== m)
                        : [...e.modules, m],
                    })
                  }
                >
                  <Glyph name={m} size={14} />
                  {m}
                </button>
              ))}
            </div>
            <small>
              {e.modules.length
                ? "One shared record appears in each selected module."
                : "This record will go to your inbox."}
            </small>
          </>
        )}
        {tab === "Details" && (
          <>
            <div className="form-pair">
              <label>
                Record type
                <select
                  value={e.kind}
                  onChange={(x) => patch({ kind: x.target.value })}
                >
                  {[
                    ...new Set([
                      e.kind,
                      "Note",
                      ...(primary
                        ? catalog[primary].kinds
                        : domains.flatMap((m) => catalog[m].kinds)),
                    ]),
                  ].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <label>
                Event date
                <input
                  type="date"
                  required
                  value={e.event_date}
                  onChange={(x) => patch({ event_date: x.target.value })}
                />
              </label>
            </div>
            <label>
              Tags, separated by commas
              <input
                value={tagText}
                maxLength={1100}
                onChange={(x) => setTagText(x.target.value)}
              />
            </label>
            <label>
              Source URL
              <input
                type="url"
                pattern="https?://.+"
                value={e.source}
                onChange={(x) => patch({ source: x.target.value })}
              />
            </label>
            {primary && (
              <>
                <label>
                  Status
                  <select
                    value={e.details.Status || ""}
                    onChange={(x) => detail("Status", x.target.value)}
                  >
                    <option value="">Unspecified</option>
                    {catalog[primary].states.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <div className="form-pair">
                  {[
                    ...new Set(e.modules.flatMap((m) => catalog[m].fields)),
                  ].map((k) => (
                    <label key={k}>
                      {k}
                      <input
                        type={
                          /date|Next review/i.test(k)
                            ? "date"
                            : /Minutes|pages/i.test(k)
                              ? "number"
                              : "text"
                        }
                        min="0"
                        value={e.details[k] || ""}
                        maxLength={1000}
                        onChange={(x) => detail(k, x.target.value)}
                      />
                    </label>
                  ))}
                </div>
              </>
            )}
            <label className="check">
              <input
                type="checkbox"
                checked={e.ai_allowed}
                onChange={(x) => patch({ ai_allowed: x.target.checked })}
              />
              Allow Oracle to use this record
            </label>
          </>
        )}
        {tab === "History" && (
          <div className="prose">
            <h3>Original capture</h3>
            <p className="preserve">
              {initial.original || "No body text was recorded."}
            </p>
            <small>
              Recorded {dateLabel(initial.created_at)} · Current revision{" "}
              {initial.revision}
            </small>
            {past.map((p) => (
              <details key={p.revision}>
                <summary>
                  Revision {p.revision} · {p.snapshot.title}
                </summary>
                <p className="preserve">{p.snapshot.content}</p>
                <p>{p.snapshot.modules.join(", ")}</p>
                <button
                  className="text-btn"
                  type="button"
                  onClick={() => {
                    setE({
                      ...p.snapshot,
                      revision: initial.revision,
                      original: initial.original,
                      archived: initial.archived,
                      ai_allowed: false,
                      id: initial.id,
                    });
                    setTagText(p.snapshot.tags.join(", "));
                    setTab("Write");
                    setErr(
                      "Revision loaded for review. Oracle access is off. Save changes to create a new revision.",
                    );
                  }}
                >
                  Review this revision in the editor
                </button>
              </details>
            ))}
          </div>
        )}
        {tab === "Connections" && (
          <>
            {!!related.length && (
              <div className="notice capture-review">
                <strong>Possible connections</strong>
                {related.map(({ row, reason }) => (
                  <button
                    key={row.id}
                    className="text-btn"
                    type="button"
                    onClick={() => setTarget(row.id)}
                  >
                    {row.title} · {reason}
                  </button>
                ))}
                <small>
                  Choose a record and relationship. Use Add connection to
                  confirm.
                </small>
              </div>
            )}
            <label>
              Find another record
              <input
                value={q}
                onChange={(x) => {
                  setQ(x.target.value);
                  setTarget("");
                  setTargets([]);
                }}
                placeholder="Search titles and content"
              />
            </label>
            <label>
              Connect to
              <select
                value={target}
                onChange={(x) => setTarget(x.target.value)}
              >
                <option value="">Choose a record</option>
                {targets.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Relationship
              <select value={rel} onChange={(x) => setRel(x.target.value)}>
                {relations.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <button
              className="ghost-button"
              type="button"
              disabled={!target || busy}
              onClick={() =>
                run(async () => {
                  await connect(e.id, target, rel);
                  setTarget("");
                  setErr("Connection saved. Open Nexus to explore it.");
                })
              }
            >
              <LinkIcon size={15} /> Add connection
            </button>
          </>
        )}
        {tab === "Offline draft" && (
          <>
            <p>
              Encrypt this draft on this device. Unlock it from your inbox to
              sync it with your account when you reconnect.
            </p>
            <label>
              Draft passphrase
              <input
                type="password"
                minLength={12}
                value={pass}
                onChange={(x) => setPass(x.target.value)}
                autoComplete="new-password"
              />
            </label>
            <button
              className="ghost-button"
              type="button"
              disabled={pass.length < 12 || !e.title.trim() || busy}
              onClick={() =>
                run(async () => {
                  await saveDraft!(normalized(), pass);
                  close();
                })
              }
            >
              Save encrypted draft
            </button>
          </>
        )}
        {err && (
          <p role="status" className="notice">
            {err}
          </p>
        )}
        {deleting && (
          <div className="danger-box">
            <p>
              Permanently delete this record, its history, and its connections?
            </p>
            <button
              type="button"
              className="danger"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await remove(e);
                  close();
                })
              }
            >
              Confirm deletion
            </button>{" "}
            <button
              type="button"
              className="quiet"
              onClick={() => setDeleting(false)}
            >
              Keep record
            </button>
          </div>
        )}
        <div className="editor-actions">
          {!!e.revision && (
            <>
              <button
                className="icon"
                type="button"
                aria-label={e.archived ? "Restore record" : "Archive record"}
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await save({ ...normalized(), archived: !e.archived });
                    close();
                  })
                }
              >
                {e.archived ? <RotateCcw size={17} /> : <Archive size={17} />}
              </button>
              <button
                className="icon"
                type="button"
                aria-label="Delete record"
                disabled={busy}
                onClick={() => setDeleting(true)}
              >
                <Trash2 size={16} />
              </button>
            </>
          )}
          {tab !== "Offline draft" && (
            <button className="gold-button" disabled={busy}>
              <Save size={15} />
              {busy ? "Working…" : e.revision ? "Save changes" : "Save capture"}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
