/* eslint-disable @next/next/no-img-element */
import { useState, useEffect, useRef } from "react";
import {
  Trash2,
  Heart,
  Check,
  X,
  RotateCcw,
  Archive,
  ImagePlus,
  Music2,
  Plus,
  Video,
  Quote,
  Bell,
  ChevronDown,
  ChevronUp,
  Columns2,
  FileText,
  GitFork,
  ListChecks,
  LayoutPanelLeft,
  SlidersHorizontal,
  Table2,
  ArrowLeft,
} from "lucide-react";
import { type Entity, clean } from "@/lib/model";
import { call } from "@/lib/account";
import { getStatus, type Attachment } from "@/lib/offline";
import {
  kind,
  kinds,
  ids,
  loved,
  photo,
  media,
  safe,
  compress,
  sendPhoto,
  sendClip,
  removeFile,
  motivated,
  progress,
  type Kind,
} from "@/lib/studio";
import { extractLinks, stripRichText } from "@/lib/rich-text";
import {
  NOTE_ALIGNS,
  NOTE_BADGES,
  NOTE_FONTS,
  NOTE_FORMATS,
  NOTE_PATTERNS,
  NOTE_SIZES,
  NOTE_SPACINGS,
  type NoteFormat,
  defaultTable,
  defaultTree,
  getNoteFormat,
  noteStyleClass,
  safeParseTable,
  safeParseTree,
  serializeTree,
  tableToPlainText,
  treeToOutlineText,
} from "@/lib/note-types";
import Modal from "./Modal";
import RichEditor from "./RichEditor";
import LinkPreview from "./LinkPreview";
import NoteTree from "./NoteTree";
import {
  ChecklistNoteEditor,
  CornellEditor,
  TableNoteEditor,
  TwoColEditor,
} from "./NoteStructuredEditors";
type Item = { url: string; id?: string; blob?: Blob; name?: string };
type Props = {
  entry: Entity;
  close: () => void;
  done: (message: string, item: Entity | null) => void;
};
export const papers = {
  lavender: "#c9b6ff",
  butter: "#f6da76",
  sage: "#94d8bc",
  rose: "#f1a4bb",
  blue: "#a8c9ff",
  plain: "#9998a1",
};
export function StudioEditor({ entry, close, done }: Props) {
  const [r, set] = useState(entry),
    [tags, setTags] = useState(r.tags.join(", ")),
    [busy, status] = useState(""),
    [error, fail] = useState(""),
    [warn, confirm] = useState(""),
    [pictures, pics] = useState<Item[]>(
      ids(r).map((id) => ({ url: photo(id), id })),
    ),
    [clip, attach] = useState<File | null>(null),
    [clipURL, clipSrc] = useState(
      r.details.Media ? media(r.details.Media) : "",
    ),
    urls = useRef<string[]>([]);
  const k = kind(r),
    d = r.details,
    isGoal = k === "Goal",
    isQ = k === "Quote",
    isJ = k === "Journal",
    isNoteOrJ = k === "Note" || k === "Journal",
    noteFormat = isNoteOrJ ? getNoteFormat(d) : "standard",
    hasClip = !!clipURL;
  const [styleOpen, setStyleOpen] = useState(false);
  const [steps, changeSteps] = useState(
    (d.Steps || "")
      .split("\n")
      .filter(Boolean)
      .map((title, i) => ({
        title,
        done: (d.Checked || "").split(",").includes(String(i)),
      })),
  );
  useEffect(() => {
    const all = urls.current;
    return () => all.forEach((u) => URL.revokeObjectURL(u));
  }, []);
  const url = (b: Blob) => {
    const u = URL.createObjectURL(b);
    urls.current.push(u);
    return u;
  };
  const edit = (patch: Partial<Entity>) => set((x) => ({ ...x, ...patch }));
  const detail = (key: string, value: string) =>
    set((x) => ({ ...x, details: { ...x.details, [key]: value } }));
  function select(t: Kind) {
    set((x) => ({
      ...x,
      kind: t,
      details: {
        ...x.details,
        ...(k === "Favorite" ? { Loved: "" } : {}),
        ...(t === "Quote" ? { Motivation: "yes" } : {}),
      },
    }));
  }
  async function addPictures(files: File[]) {
    if (files.length + pictures.length > 8) {
      fail("Choose up to 8 photos per entry.");
      return;
    }
    try {
      status("Preparing images…");
      fail("");
      const items: Item[] = [];
      for (const f of files) {
        const blob = await compress(f);
        items.push({ blob, url: url(blob), name: f.name });
      }
      pics((p) => [...p, ...items]);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      status("");
    }
  }
  function addClip(file?: File) {
    if (!file) return;
    if (
      file.size > 40 * 1024 * 1024 ||
      file.size < 16 ||
      !/^(audio|video)\//.test(file.type)
    )
      return fail("Choose an audio or video file up to 40 MB.");
    fail("");
    attach(file);
    clipSrc(url(file));
  }
  function requestClose() {
    if (busy) return;
    if (
      entry !== r ||
      tags !== entry.tags.join(", ") ||
      pictures.some((p) => p.blob) ||
      pictures.length !== ids(entry).length ||
      !!entry.details.Media !== hasClip ||
      clip ||
      JSON.stringify(steps.map((s) => s.title)) !==
        JSON.stringify((d.Steps || "").split("\n").filter(Boolean))
    )
      confirm("discard");
    else close();
  }
  async function save(action: "save" | "archive" | "delete" = "save") {
    if (busy) return;
    const removed = action === "delete";
    const title =
      r.title.trim() ||
      stripRichText(r.content).trim().split("\n")[0].slice(0, 100) ||
      pictures[0]?.name ||
      clip?.name ||
      r.source.trim();
    if (!removed && (!title || !r.event_date))
      return fail("Enter a title, a thought or a file, and choose a date.");
    if (!removed && k === "Photo" && !pictures.length)
      return fail("Attach a photo to this entry.");
    if (!removed && r.source && !safe(r.source))
      return fail("Enter a complete link starting with https:// or http://.");
    const attachments: Attachment[] = [];
    const offline = !navigator.onLine || getStatus().offline;
    const stage = (blob: Blob) => {
      const id = "pending-" + crypto.randomUUID();
      attachments.push({ id, blob });
      return id;
    };
    const files: string[] = [],
      saved: string[] = [];
    let audio = "",
      result: Entity | null = null;
    try {
      status("Saving…");
      fail("");
      confirm("");
      if (removed) await call("remove", { id: r.id, revision: r.revision });
      else {
        for (const p of pictures) {
          if (p.id) {
            saved.push(p.id);
            continue;
          }
          if (offline) {
            saved.push(stage(p.blob!));
            continue;
          }
          status("Uploading image " + (saved.length + 1) + "…");
          const id = await sendPhoto(p.blob!);
          saved.push(id);
          files.push(photo(id));
        }
        if (clip && offline) audio = stage(clip);
        else if (clip) {
          audio = await sendClip(clip, status);
          files.push(media(audio));
        } else if (hasClip) audio = d.Media;
        status("Saving…");
        const checked = steps.filter((s) => s.title.trim());
        const pct = progress(r);
        const details = {
          ...d,
          Pictures: saved.join(","),
          Media: audio,
          MediaType: audio
            ? clip
              ? clip.type.startsWith("video")
                ? "Video"
                : "Music"
              : d.MediaType
            : "",
          File: audio ? clip?.name || d.File || "" : "",
          ...(isGoal
            ? {
                Progress: String(pct),
                Status:
                  pct === 100 ? "Complete" : pct ? "In progress" : "Planned",
                Steps: checked.map((s) => s.title.trim()).join("\n"),
                Checked: checked
                  .flatMap((s, i) => (s.done ? [i] : []))
                  .join(","),
              }
            : {}),
        };
        const modules = r.modules.filter(
          (m) =>
            !(
              (entry.kind === "Goal" && m === "Compass" && !isGoal) ||
              (entry.kind === "Journal" && m === "Mirror" && !isJ) ||
              (entry.kind === "Memory" && m === "Archive" && k !== "Memory")
            ),
        );
        if (isGoal && !modules.includes("Compass")) modules.push("Compass");
        if (isJ && !modules.includes("Mirror")) modules.push("Mirror");
        if (k === "Memory" && !modules.includes("Archive"))
          modules.push("Archive");
        const baseContent =
          isNoteOrJ && noteFormat === "tree"
            ? treeToOutlineText(safeParseTree(d.TreeData))
            : isNoteOrJ && noteFormat === "table"
              ? tableToPlainText(safeParseTable(d.TableData))
              : r.content;
        const record = clean({
          ...r,
          content: baseContent,
          details,
          modules,
          title: title.slice(0, 240),
          tags: tags.split(","),
          archived: action === "archive" ? !entry.archived : r.archived,
        });
        result = await call<Entity>("save", {
          record: { ...record, revision: r.revision },
          attachments,
        });
      }
    } catch (e) {
      await Promise.allSettled(files.map(removeFile));
      fail((e as Error).message);
      status("");
      return;
    }
    if (!removed && (offline || getStatus().offline || attachments.length)) {
      done("Saved on this device. Sync will resume automatically.", result);
      return;
    }
    const detached = ids(entry)
      .filter((id) => !saved.includes(id))
      .map(photo);
    if (entry.details.Media && entry.details.Media !== audio)
      detached.push(media(entry.details.Media));
    const cleanup = await Promise.allSettled(detached.map(removeFile));
    done(
      cleanup.some((x) => x.status === "rejected" || !x.value)
        ? "Saved. Some detached files could not be removed."
        : removed
          ? "Entry deleted"
          : action === "archive"
            ? entry.archived
              ? "Entry restored"
              : "Entry archived"
            : "Saved to your collection",
      result,
    );
  }
  function setChecklist(next: typeof steps) {
    changeSteps(next);
    set((x) => ({
      ...x,
      details: {
        ...x.details,
        Status: "In progress",
        Progress: String(
          next.length
            ? Math.round(
                (100 * next.filter((s) => s.done).length) / next.length,
              )
            : 0,
        ),
      },
    }));
  }
  const video = clip ? clip.type.startsWith("video") : d.MediaType === "Video";
  const fullPage = isNoteOrJ;
  const writerTitle = entry.revision
    ? isJ
      ? "Edit journal"
      : "Edit note"
    : isQ
      ? "Add motivation"
      : isGoal
        ? "New goal"
        : isJ
          ? "Journal entry"
          : "New note";

  useEffect(() => {
    if (!fullPage) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") requestClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  });

  const confirmPane = (
    <div className="form-stack fw-confirm">
      <p>
        {warn === "delete"
          ? "Permanently delete this entry, its attachments and revision history?"
          : "Discard the changes you’ve made?"}
      </p>
      <button
        type="button"
        className="action danger"
        onClick={() => (warn === "delete" ? save("delete") : close())}
      >
        {warn === "delete" ? "Delete permanently" : "Discard changes"}
      </button>
      <button type="button" className="action" onClick={() => confirm("")}>
        Keep editing
      </button>
    </div>
  );

  const formBody = (
        <form
          className={fullPage ? "composer fw-composer" : "composer"}
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          {fullPage && (
            <header className="fw-topbar">
              <div className="fw-topbar-left">
                <button
                  type="button"
                  className="fw-back"
                  onClick={requestClose}
                  disabled={!!busy}
                >
                  <ArrowLeft size={16} />
                  <span>Back</span>
                </button>
                <span className="fw-topbar-label">{writerTitle}</span>
              </div>
              <div className="fw-topbar-right">
                {entry.revision !== 0 && (
                  <>
                    <button
                      type="button"
                      aria-label="Delete"
                      className="action danger fw-icon-btn"
                      onClick={() => confirm("delete")}
                      disabled={!!busy}
                    >
                      <Trash2 size={16} />
                    </button>
                    <button
                      type="button"
                      className="action fw-sec-btn"
                      onClick={() => save("archive")}
                      disabled={!!busy}
                    >
                      {entry.archived ? (
                        <RotateCcw size={15} />
                      ) : (
                        <Archive size={15} />
                      )}
                      <span>{entry.archived ? "Restore" : "Archive"}</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="action fw-sec-btn"
                  onClick={requestClose}
                  disabled={!!busy}
                >
                  Discard
                </button>
                <button className="action fill fw-save-btn" disabled={!!busy}>
                  <Check size={16} />
                  <span>{busy || "Save"}</span>
                </button>
              </div>
            </header>
          )}
          <div className={fullPage ? "fw-sheet" : ""}>
          {fullPage && error && (
            <p role="alert" className="notice">
              {error}
            </p>
          )}
          <fieldset disabled={!!busy}>
            <div className="split">
              <label>
                Entry type
                <select
                  value={k}
                  onChange={(e) => select(e.target.value as Kind)}
                >
                  {kinds.map((x) => (
                    <option key={x} value={x}>
                      {x === "Quote"
                        ? "Quote & motivation"
                        : x === "Favorite"
                          ? "Favorite thing"
                          : x}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Entry date
                <input
                  type="date"
                  value={r.event_date}
                  required
                  onChange={(e) => edit({ event_date: e.target.value })}
                />
              </label>
            </div>
            <input
              aria-label="Title"
              className="write-title"
              placeholder={
                isQ
                  ? "Title (optional)"
                  : isGoal
                    ? "What’s your goal?"
                    : isJ
                      ? "Today’s story"
                      : "Title"
              }
              maxLength={240}
              value={r.title}
              onChange={(e) => edit({ title: e.target.value })}
            />
            {isNoteOrJ && (
              <>
                <div className="nfmt-picker" role="group" aria-label="Note type">
                  {NOTE_FORMATS.map((f) => {
                    const Icon =
                      f.id === "tree"
                        ? GitFork
                        : f.id === "checklist"
                          ? ListChecks
                          : f.id === "cornell"
                            ? LayoutPanelLeft
                            : f.id === "columns"
                              ? Columns2
                              : f.id === "table"
                                ? Table2
                                : FileText;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        aria-pressed={noteFormat === f.id}
                        title={f.hint}
                        onClick={() => {
                          set((x) => {
                            const nextDetails: Record<string, string> = {
                              ...x.details,
                              NoteFormat: f.id,
                            };
                            if (f.id === "tree" && !nextDetails.TreeData) {
                              nextDetails.TreeData = serializeTree(defaultTree());
                            } else if (f.id === "table" && !nextDetails.TableData) {
                              nextDetails.TableData = JSON.stringify(defaultTable());
                            } else if (f.id === "columns") {
                              if (!nextDetails.ColLeftTitle) nextDetails.ColLeftTitle = "Pros";
                              if (!nextDetails.ColRightTitle) nextDetails.ColRightTitle = "Cons";
                            }
                            return { ...x, details: nextDetails };
                          });
                        }}
                      >
                        <Icon size={15} />
                        <span>{f.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="nstyle-panel">
                  <button
                    type="button"
                    className="nstyle-toggle"
                    aria-expanded={styleOpen}
                    onClick={() => setStyleOpen((v) => !v)}
                  >
                    <span>
                      <SlidersHorizontal size={14} /> Note style & options
                    </span>
                    {styleOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>
                  {styleOpen && (
                    <div className="nstyle-body">
                      <div className="nstyle-row">
                        <span>Font</span>
                        <div className="nstyle-chips">
                          {NOTE_FONTS.map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              aria-pressed={(d.NoteFont || "sans") === f.id}
                              onClick={() => detail("NoteFont", f.id)}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="nstyle-row">
                        <span>Size</span>
                        <div className="nstyle-chips">
                          {NOTE_SIZES.map((sz) => (
                            <button
                              key={sz.id}
                              type="button"
                              aria-pressed={(d.NoteSize || "md") === sz.id}
                              onClick={() => detail("NoteSize", sz.id)}
                            >
                              {sz.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="nstyle-row">
                        <span>Spacing</span>
                        <div className="nstyle-chips">
                          {NOTE_SPACINGS.map((sp) => (
                            <button
                              key={sp.id}
                              type="button"
                              aria-pressed={(d.NoteSpacing || "normal") === sp.id}
                              onClick={() => detail("NoteSpacing", sp.id)}
                            >
                              {sp.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="nstyle-row">
                        <span>Align</span>
                        <div className="nstyle-chips">
                          {NOTE_ALIGNS.map((al) => (
                            <button
                              key={al}
                              type="button"
                              aria-pressed={(d.NoteAlign || "left") === al}
                              onClick={() => detail("NoteAlign", al)}
                            >
                              {al[0].toUpperCase() + al.slice(1)}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="nstyle-row">
                        <span>Paper</span>
                        <div className="nstyle-chips">
                          {NOTE_PATTERNS.map((pt) => (
                            <button
                              key={pt.id}
                              type="button"
                              aria-pressed={(d.NotePattern || "plain") === pt.id}
                              onClick={() => detail("NotePattern", pt.id)}
                            >
                              {pt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="nstyle-row">
                        <span>Label</span>
                        <select
                          className="nstyle-badge-sel"
                          value={d.NoteBadge || ""}
                          aria-label="Note label badge"
                          onChange={(e) => detail("NoteBadge", e.target.value)}
                        >
                          {NOTE_BADGES.map((b) => (
                            <option key={b || "none"} value={b}>
                              {b || "None"}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            <div className={isNoteOrJ ? noteStyleClass(d) : ""}>
              {isNoteOrJ && (noteFormat as NoteFormat) === "tree" ? (
                <NoteTree
                  nodes={safeParseTree(d.TreeData)}
                  onChange={(next) =>
                    set((x) => ({
                      ...x,
                      content: treeToOutlineText(next),
                      details: {
                        ...x.details,
                        NoteFormat: "tree",
                        TreeData: serializeTree(next),
                      },
                    }))
                  }
                />
              ) : isNoteOrJ && (noteFormat as NoteFormat) === "checklist" ? (
                <ChecklistNoteEditor
                  value={r.content}
                  onChange={(next) => edit({ content: next })}
                />
              ) : isNoteOrJ && (noteFormat as NoteFormat) === "cornell" ? (
                <CornellEditor
                  cues={d.CornellCues || ""}
                  notes={r.content}
                  summary={d.CornellSummary || ""}
                  onChange={(patch) =>
                    set((x) => ({
                      ...x,
                      content: patch.notes !== undefined ? patch.notes : x.content,
                      details: {
                        ...x.details,
                        ...(patch.cues !== undefined
                          ? { CornellCues: patch.cues }
                          : {}),
                        ...(patch.summary !== undefined
                          ? { CornellSummary: patch.summary }
                          : {}),
                      },
                    }))
                  }
                />
              ) : isNoteOrJ && (noteFormat as NoteFormat) === "columns" ? (
                <TwoColEditor
                  leftTitle={d.ColLeftTitle ?? "Pros"}
                  rightTitle={d.ColRightTitle ?? "Cons"}
                  leftBody={r.content}
                  rightBody={d.ColRight || ""}
                  onChange={(patch) =>
                    set((x) => ({
                      ...x,
                      content:
                        patch.leftBody !== undefined ? patch.leftBody : x.content,
                      details: {
                        ...x.details,
                        ...(patch.leftTitle !== undefined
                          ? { ColLeftTitle: patch.leftTitle }
                          : {}),
                        ...(patch.rightTitle !== undefined
                          ? { ColRightTitle: patch.rightTitle }
                          : {}),
                        ...(patch.rightBody !== undefined
                          ? { ColRight: patch.rightBody }
                          : {}),
                      },
                    }))
                  }
                />
              ) : isNoteOrJ && (noteFormat as NoteFormat) === "table" ? (
                <TableNoteEditor
                  raw={d.TableData}
                  onChange={(serialized) =>
                    set((x) => ({
                      ...x,
                      content: tableToPlainText(safeParseTable(serialized)),
                      details: {
                        ...x.details,
                        NoteFormat: "table",
                        TableData: serialized,
                      },
                    }))
                  }
                />
              ) : (
                <RichEditor
                  ariaLabel={isQ ? "Quote" : "Content"}
                  rows={isJ ? 7 : 5}
                  value={r.content}
                  maxLength={64000}
                  placeholder={
                    isQ
                      ? "Words that keep you going…"
                      : isJ
                        ? "What do you want to remember about today?"
                        : isGoal
                          ? "Why it matters, or how you’ll get there…"
                          : "Write something… paste any link to preview it"
                  }
                  onChange={(next) => edit({ content: next })}
                />
              )}
            </div>
            {(() => {
              const inlineUrls = extractLinks(r.content, 3).filter(
                (u) => u !== r.source.trim(),
              );
              return inlineUrls.length > 0 ? (
                <div className="lp-stack" aria-label="Inline link previews">
                  {inlineUrls.slice(0, 2).map((u) => (
                    <LinkPreview key={u} url={u} compact />
                  ))}
                </div>
              ) : null;
            })()}
            {isQ && (
              <input
                aria-label="Author"
                value={d.Author || ""}
                maxLength={140}
                placeholder="Author or source"
                onChange={(e) => detail("Author", e.target.value)}
              />
            )}
            {isJ && (
              <label>
                Mood
                <select
                  value={d.Mood || ""}
                  onChange={(e) => detail("Mood", e.target.value)}
                >
                  <option value="">Choose a mood</option>
                  {[
                    "Happy",
                    "Grateful",
                    "Inspired",
                    "Peaceful",
                    "Reflective",
                    "Tired",
                    "Anxious",
                    "Sad",
                    "Frustrated",
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            )}
            {k === "Song" && (
              <input
                aria-label="Artist"
                value={d.Artist || ""}
                placeholder="Artist"
                maxLength={140}
                onChange={(e) => detail("Artist", e.target.value)}
              />
            )}
            {["Memory", "Date", "Photo", "Favorite", "Journal"].includes(k) && (
              <input
                aria-label="Location"
                value={d.Location || ""}
                placeholder="Location"
                maxLength={160}
                onChange={(e) => detail("Location", e.target.value)}
              />
            )}
            {isGoal && (
              <>
                <div className="split">
                  <label>
                    Target date
                    <input
                      type="date"
                      value={d["Due date"] || ""}
                      onChange={(e) => detail("Due date", e.target.value)}
                    />
                  </label>
                  <label>
                    Progress · {progress(r)}%
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="1"
                      value={progress(r)}
                      onChange={(e) =>
                        edit({
                          details: {
                            ...d,
                            Status: "In progress",
                            Progress: e.target.value,
                          },
                        })
                      }
                    />
                  </label>
                </div>
                {steps.map((s, i) => (
                  <div className="step" key={i}>
                    <input
                      type="checkbox"
                      checked={s.done}
                      aria-label={"Complete step " + (i + 1)}
                      onChange={() =>
                        setChecklist(
                          steps.map((s, j) =>
                            i === j ? { ...s, done: !s.done } : s,
                          ),
                        )
                      }
                    />
                    <input
                      aria-label={"Step " + (i + 1)}
                      maxLength={140}
                      value={s.title}
                      placeholder="A small, concrete step"
                      onChange={(e) =>
                        changeSteps(
                          steps.map((x, j) =>
                            j === i ? { ...x, title: e.target.value } : x,
                          ),
                        )
                      }
                    />
                    <button
                      type="button"
                      aria-label="Remove step"
                      onClick={() => {
                        setChecklist(steps.filter((_, j) => i !== j));
                      }}
                    >
                      <X size={18} />
                    </button>
                  </div>
                ))}
                {steps.length < 24 && (
                  <button
                    type="button"
                    className="action"
                    onClick={() =>
                      setChecklist([...steps, { title: "", done: false }])
                    }
                  >
                    <Plus size={16} />
                    Add step
                  </button>
                )}
              </>
            )}
            <div className="files">
              <label>
                <ImagePlus />
                Images
                <input
                  hidden
                  type="file"
                  aria-label="Attach photos"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  onChange={(e) => {
                    addPictures(Array.from(e.target.files || []));
                    e.target.value = "";
                  }}
                />
              </label>
              {(["Video", "Music"] as const).map((t) => (
                <label key={t}>
                  {t === "Music" ? <Music2 /> : <Video />}
                  {t}
                  <input
                    hidden
                    type="file"
                    aria-label={"Attach " + t.toLowerCase()}
                    accept={
                      t === "Music"
                        ? "audio/mpeg,audio/mp4,audio/x-m4a,audio/ogg,audio/wav,audio/x-wav,audio/webm"
                        : "video/mp4,video/webm,video/quicktime"
                    }
                    onChange={(e) => {
                      addClip(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
              ))}
            </div>
            <small>
              Up to 8 resized images and one video or audio file per entry.
              Clips can be up to 40 MB each, with 256 MB per account. Keep your
              originals.
            </small>
            {pictures.length > 0 && (
              <div className="thumbs">
                {pictures.map((p, i) => (
                  <div key={p.url}>
                    <img src={p.url} alt={"Photo " + (i + 1)} />
                    <button
                      type="button"
                      aria-label={"Remove photo " + (i + 1)}
                      onClick={() => pics(pictures.filter((x) => x !== p))}
                    >
                      <X size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {hasClip && (
              <div className="clip">
                {video ? (
                  <video src={clipURL} controls playsInline />
                ) : (
                  <audio src={clipURL} controls />
                )}
                <button
                  type="button"
                  className="low"
                  onClick={() => {
                    attach(null);
                    clipSrc("");
                  }}
                >
                  Remove {video ? "video" : "music"}
                </button>
              </div>
            )}
            <input
              aria-label="Link"
              type="url"
              maxLength={2000}
              placeholder="Paste any YouTube, Spotify, Vimeo, photo, video or webpage link"
              value={r.source}
              onChange={(e) => edit({ source: e.target.value })}
            />
            {r.source.trim() && safe(r.source.trim()) && (
              <LinkPreview
                url={r.source.trim()}
                compact
                onClear={() => edit({ source: "" })}
              />
            )}
            <input
              aria-label="Tags"
              maxLength={1000}
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="Tags, separated by commas"
            />
            <div className="nt-editor-box">
              <div className="nt-editor-head">
                <span>
                  <Bell size={13} /> Reminder notification (optional)
                </span>
                {d.Reminder && (
                  <button
                    type="button"
                    className="nt-text-btn"
                    onClick={() =>
                      set((x) => ({
                        ...x,
                        details: {
                          ...x.details,
                          Reminder: "",
                          ReminderRepeat: "",
                        },
                      }))
                    }
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="nt-editor-row">
                <input
                  type="datetime-local"
                  aria-label="Reminder date and time"
                  value={d.Reminder || ""}
                  onChange={(e) => detail("Reminder", e.target.value)}
                />
                <select
                  aria-label="Reminder repeat"
                  value={d.ReminderRepeat || "none"}
                  disabled={!d.Reminder}
                  onChange={(e) => detail("ReminderRepeat", e.target.value)}
                >
                  <option value="none">Once</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
            </div>
            <div className="tone">
              <span>Card color</span>
              {Object.entries(papers).map(([key, color]) => (
                <button
                  aria-label={key}
                  type="button"
                  key={key}
                  style={{ background: color }}
                  aria-pressed={(d.Paper || "lavender") === key}
                  onClick={() => detail("Paper", key)}
                />
              ))}
            </div>
            <div className="tagswitch">
              {k !== "Favorite" && (
                <button
                  type="button"
                  aria-pressed={loved(r)}
                  onClick={() => detail("Loved", loved(r) ? "" : "yes")}
                >
                  <Heart size={15} />
                  Favorite
                </button>
              )}
              {!isQ && (
                <button
                  type="button"
                  aria-pressed={motivated(r)}
                  onClick={() =>
                    detail("Motivation", motivated(r) ? "" : "yes")
                  }
                >
                  <Quote size={15} />
                  Show in motivation
                </button>
              )}
            </div>
          </fieldset>
          {!fullPage && (
            <div className="sticky-actions">
              {error && (
                <p role="alert" className="notice">
                  {error}
                </p>
              )}
              <div className="row-actions">
                {entry.revision !== 0 && (
                  <>
                    <button
                      type="button"
                      aria-label="Delete"
                      className="action danger"
                      onClick={() => confirm("delete")}
                      disabled={!!busy}
                    >
                      <Trash2 size={17} />
                    </button>
                    <button
                      type="button"
                      className="action"
                      onClick={() => save("archive")}
                      disabled={!!busy}
                    >
                      {entry.archived ? (
                        <RotateCcw size={17} />
                      ) : (
                        <Archive size={17} />
                      )}
                      {entry.archived ? "Restore" : "Archive"}
                    </button>
                  </>
                )}
                <button className="action fill" disabled={!!busy}>
                  <Check size={17} />
                  {busy || "Save entry"}
                </button>
              </div>
            </div>
          )}
          </div>
        </form>
  );

  if (fullPage) {
    return (
      <div
        className="fw-overlay"
        role="dialog"
        aria-modal="true"
        aria-label={writerTitle}
      >
        {warn ? (
          <div className="fw-confirm-wrap">
            <div className="fw-confirm-card">{confirmPane}</div>
          </div>
        ) : (
          formBody
        )}
      </div>
    );
  }

  return (
    <Modal title={writerTitle} wide onClose={requestClose}>
      {warn ? confirmPane : formBody}
    </Modal>
  );
}
