import { useEffect, useRef, useState } from "react";
import {
  Bold,
  CheckSquare,
  Code,
  Columns2,
  Eye,
  Heading2,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  PenLine,
  Quote,
  Redo2,
  RemoveFormatting,
  Sparkles,
  Strikethrough,
  Underline,
  Undo2,
  Upload,
  Video,
  X,
} from "lucide-react";
import {
  classifyDirectMediaUrl,
  safeHref,
  stripRichText,
  toggleChecklistLine,
} from "@/lib/rich-text";
import { compress, sendClip, sendPhoto } from "@/lib/studio";
import RichText from "./RichText";

export default function RichEditor({
  value,
  onChange,
  placeholder,
  ariaLabel,
  rows = 5,
  maxLength = 64000,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  ariaLabel: string;
  rows?: number;
  maxLength?: number;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  }, [value]);
  const mediaFileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"write" | "split" | "preview">("write");
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [mediaPop, setMediaPop] = useState<null | "image" | "gif" | "video">(null);
  const [mediaUrl, setMediaUrl] = useState("");
  const [mediaAlt, setMediaAlt] = useState("");
  const [uploading, setUploading] = useState("");
  const [mediaErr, setMediaErr] = useState("");
  const [dragging, setDragging] = useState(false);
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);

  function insertBlockAt(snippet: string, pos?: number) {
    const cur = valueRef.current;
    const at = pos ?? ref.current?.selectionStart ?? cur.length;
    const before = cur.slice(0, at);
    const after = cur.slice(at);
    const lead =
      before && !before.endsWith("\n\n")
        ? before.endsWith("\n")
          ? "\n"
          : "\n\n"
        : "";
    const trail = after
      ? after.startsWith("\n\n")
        ? ""
        : after.startsWith("\n")
          ? "\n"
          : "\n\n"
      : "\n\n";
    const next = before + lead + snippet + trail + after;
    if (next.length > maxLength) {
      setMediaErr("Entry is too long to insert more content.");
      return;
    }
    const cursorPos = before.length + lead.length + snippet.length + trail.length;
    valueRef.current = next;
    setUndoStack((s) => [...s.slice(-39), cur]);
    setRedoStack([]);
    onChange(next);
    if (mode === "preview") setMode("write");
    requestAnimationFrame(() => {
      if (!ref.current) return;
      ref.current.focus();
      ref.current.setSelectionRange(cursorPos, cursorPos);
    });
  }

  async function uploadInlineFile(file: File, forcedPos?: number) {
    setMediaErr("");
    const cursor = forcedPos ?? ref.current?.selectionStart ?? valueRef.current.length;
    const cleanAlt = (file.name || "")
      .replace(/\.[^.]+$/, "")
      .replace(/[\[\]()]/g, "")
      .slice(0, 60);
    try {
      if (file.type === "image/gif") {
        if (file.size > 40 * 1024 * 1024) throw Error("GIF must be 40 MB or smaller.");
        setUploading("Uploading GIF…");
        const id = await sendClip(file, setUploading);
        insertBlockAt(`![${cleanAlt || "GIF"}](chronos-gif:${id})`, cursor);
      } else if (/^image\/(jpe?g|png|webp|avif)$/.test(file.type)) {
        setUploading("Uploading image…");
        const blob = await compress(file);
        const id = await sendPhoto(blob);
        insertBlockAt(`![${cleanAlt || "Image"}](chronos-photo:${id})`, cursor);
      } else if (/^video\//.test(file.type)) {
        if (file.size > 40 * 1024 * 1024) throw Error("Video must be 40 MB or smaller.");
        setUploading("Uploading video…");
        const id = await sendClip(file, setUploading);
        insertBlockAt(`![${cleanAlt || "Video"}](chronos-video:${id})`, cursor);
      } else {
        throw Error("Paste or pick a JPEG, PNG, WebP, GIF, MP4, WebM, or MOV file.");
      }
      setMediaPop(null);
    } catch (e) {
      setMediaErr((e as Error).message || "Could not upload media. Sign in first.");
    } finally {
      setUploading("");
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(e.clipboardData?.files || []).filter(
      (f) => f.type.startsWith("image/") || f.type.startsWith("video/"),
    );
    if (files.length > 0) {
      e.preventDefault();
      const pos = e.currentTarget.selectionStart;
      void uploadInlineFile(files[0], pos);
      return;
    }
    const text = e.clipboardData?.getData("text/plain")?.trim() || "";
    const mediaKind = text && !text.includes("\n") && !text.includes(" ") ? classifyDirectMediaUrl(text) : null;
    if (mediaKind) {
      e.preventDefault();
      const label = mediaKind === "gif" ? "GIF" : mediaKind === "video" ? "Video" : "Image";
      insertBlockAt(`![${label}](${safeHref(text)})`, e.currentTarget.selectionStart);
    }
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    const file = Array.from(e.dataTransfer?.files || []).find(
      (f) => f.type.startsWith("image/") || f.type.startsWith("video/"),
    );
    if (file) void uploadInlineFile(file);
  }

  function commitMediaUrl() {
    const href = safeHref(mediaUrl);
    if (!href) return;
    const altClean = mediaAlt.trim().replace(/[\[\]()]/g, "").slice(0, 80);
    const fallbackLabel =
      mediaPop === "gif" ? "GIF" : mediaPop === "video" ? "Video" : "Image";
    insertBlockAt(`![${altClean || fallbackLabel}](${href})`);
    setMediaPop(null);
    setMediaUrl("");
    setMediaAlt("");
  }

  function pushValue(next: string, selStart?: number, selEnd?: number) {
    if (next === value) return;
    if (next.length > maxLength) return;
    setUndoStack((s) => [...s.slice(-39), value]);
    setRedoStack([]);
    onChange(next);
    if (selStart !== undefined && ref.current) {
      requestAnimationFrame(() => {
        if (!ref.current) return;
        ref.current.focus();
        ref.current.setSelectionRange(selStart, selEnd ?? selStart);
      });
    }
  }

  function undo() {
    if (!undoStack.length) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s.slice(-39), value]);
    onChange(prev);
    requestAnimationFrame(() => ref.current?.focus());
  }

  function redo() {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s.slice(-39), value]);
    onChange(next);
    requestAnimationFrame(() => ref.current?.focus());
  }

  function wrap(marker: string, fallback = "text") {
    const el = ref.current;
    if (!el) return;
    if (mode !== "write") setMode("write");
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? start;
    const selected = value.slice(start, end);
    // Toggle off if already wrapped
    const before = value.slice(Math.max(0, start - marker.length), start);
    const after = value.slice(end, end + marker.length);
    if (selected && before === marker && after === marker) {
      const next =
        value.slice(0, start - marker.length) +
        selected +
        value.slice(end + marker.length);
      pushValue(next, start - marker.length, end - marker.length);
      return;
    }
    const inner = selected || fallback;
    const next =
      value.slice(0, start) + marker + inner + marker + value.slice(end);
    pushValue(
      next,
      start + marker.length,
      start + marker.length + inner.length,
    );
  }

  function prefixLines(prefix: string, numbered = false) {
    const el = ref.current;
    if (!el) return;
    if (mode !== "write") setMode("write");
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? start;
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const lineEndRaw = value.indexOf("\n", end);
    const lineEnd = lineEndRaw === -1 ? value.length : lineEndRaw;
    const block = value.slice(lineStart, lineEnd);
    const lines = block.split("\n");
    const alreadyAll = lines.every((l) =>
      numbered ? /^\d+\.\s+/.test(l) : l.startsWith(prefix),
    );
    const nextLines = lines.map((l, idx) => {
      if (alreadyAll) {
        return numbered
          ? l.replace(/^\d+\.\s+/, "")
          : l.slice(prefix.length);
      }
      const cleanLine = l.replace(/^(?:#{1,3}\s+|>\s?|[-*]\s+\[[ xX]\]\s*|[-*•]\s+|\d+\.\s+)/, "");
      return numbered ? `${idx + 1}. ${cleanLine}` : `${prefix}${cleanLine}`;
    });
    const replaced = nextLines.join("\n");
    const next = value.slice(0, lineStart) + replaced + value.slice(lineEnd);
    pushValue(next, lineStart, lineStart + replaced.length);
  }

  function insertDivider() {
    const el = ref.current;
    const pos = el?.selectionStart ?? value.length;
    const before = value.slice(0, pos);
    const after = value.slice(el?.selectionEnd ?? pos);
    const lead = before && !before.endsWith("\n\n") ? (before.endsWith("\n") ? "\n" : "\n\n") : "";
    const trail = after && !after.startsWith("\n") ? "\n\n" : "\n";
    const ins = `${lead}---${trail}`;
    pushValue(before + ins + after, before.length + ins.length);
  }

  function clearFormatting() {
    const el = ref.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? start;
    if (start === end) return;
    const stripped = stripRichText(value.slice(start, end));
    pushValue(
      value.slice(0, start) + stripped + value.slice(end),
      start,
      start + stripped.length,
    );
  }

  function openLinkPrompt() {
    const el = ref.current;
    const selected = el
      ? value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0)
      : "";
    if (safeHref(selected)) {
      setLinkUrl(selected);
      setLinkLabel("");
    } else {
      setLinkLabel(selected);
      setLinkUrl("");
    }
    setLinkOpen(true);
  }

  function commitLink() {
    const href = safeHref(linkUrl);
    if (!href) return;
    const el = ref.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? start;
    const label = linkLabel.trim();
    const snippet = label ? `[${label}](${href})` : href;
    pushValue(
      value.slice(0, start) + snippet + value.slice(end),
      start + snippet.length,
    );
    setLinkOpen(false);
    setLinkUrl("");
    setLinkLabel("");
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === "b") {
      e.preventDefault();
      wrap("**");
      return;
    }
    if (mod && e.key.toLowerCase() === "i") {
      e.preventDefault();
      wrap("*");
      return;
    }
    if (mod && e.key.toLowerCase() === "u") {
      e.preventDefault();
      wrap("__");
      return;
    }
    if (mod && e.shiftKey && e.key.toLowerCase() === "s") {
      e.preventDefault();
      wrap("~~");
      return;
    }
    if (mod && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openLinkPrompt();
      return;
    }
    if (mod && e.key.toLowerCase() === "z" && !e.shiftKey && undoStack.length) {
      e.preventDefault();
      undo();
      return;
    }
    if (
      mod &&
      (e.key.toLowerCase() === "y" ||
        (e.shiftKey && e.key.toLowerCase() === "z")) &&
      redoStack.length
    ) {
      e.preventDefault();
      redo();
      return;
    }

    // Smart Enter continuation for lists, checklists, quotes
    if (e.key === "Enter" && !e.shiftKey && !mod) {
      const el = e.currentTarget;
      const pos = el.selectionStart;
      if (pos !== el.selectionEnd) return;
      const lineStart = value.lastIndexOf("\n", pos - 1) + 1;
      const line = value.slice(lineStart, pos);

      const check = /^([-*]\s+\[[ xX]\]\s+)(.*)$/.exec(line);
      const bullet = /^([-*•]\s+)(.*)$/.exec(line);
      const num = /^(\d+)(\.\s+)(.*)$/.exec(line);
      const qt = /^(>\s?)(.*)$/.exec(line);

      const match = check || bullet || qt;
      if (match) {
        e.preventDefault();
        if (!match[2].trim()) {
          // Exit list on empty item
          const next = value.slice(0, lineStart) + value.slice(pos);
          pushValue(next, lineStart);
        } else {
          const nextPrefix = check ? "- [ ] " : match[1];
          const ins = "\n" + nextPrefix;
          pushValue(
            value.slice(0, pos) + ins + value.slice(pos),
            pos + ins.length,
          );
        }
        return;
      }
      if (num) {
        e.preventDefault();
        if (!num[3].trim()) {
          const next = value.slice(0, lineStart) + value.slice(pos);
          pushValue(next, lineStart);
        } else {
          const ins = `\n${Number(num[1]) + 1}. `;
          pushValue(
            value.slice(0, pos) + ins + value.slice(pos),
            pos + ins.length,
          );
        }
      }
    }
  }

  const plain = stripRichText(value);
  const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
  const readMin = Math.max(1, Math.round(words / 200));

  return (
    <div
      className={"rte-wrap" + (dragging ? " is-dragging" : "")}
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes("Files")) {
          e.preventDefault();
          if (!dragging) setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={handleDrop}
    >
      <input
        ref={mediaFileRef}
        type="file"
        hidden
        accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void uploadInlineFile(f);
          e.target.value = "";
        }}
      />
      <div className="rte-toolbar" role="toolbar" aria-label="Text formatting">
        <div className="rte-tools">
          <button
            type="button"
            title="Bold (Ctrl+B)"
            aria-label="Bold"
            onClick={() => wrap("**", "bold text")}
          >
            <Bold size={15} />
          </button>
          <button
            type="button"
            title="Italic (Ctrl+I)"
            aria-label="Italic"
            onClick={() => wrap("*", "italic text")}
          >
            <Italic size={15} />
          </button>
          <button
            type="button"
            title="Underline (Ctrl+U)"
            aria-label="Underline"
            onClick={() => wrap("__", "underlined")}
          >
            <Underline size={15} />
          </button>
          <button
            type="button"
            title="Strikethrough (Ctrl+Shift+S)"
            aria-label="Strikethrough"
            onClick={() => wrap("~~", "strikethrough")}
          >
            <Strikethrough size={15} />
          </button>
          <button
            type="button"
            title="Highlight"
            aria-label="Highlight"
            onClick={() => wrap("==", "highlighted")}
          >
            <Highlighter size={15} />
          </button>
          <i className="rte-sep" aria-hidden />
          <button
            type="button"
            title="Heading"
            aria-label="Heading"
            onClick={() => prefixLines("## ")}
          >
            <Heading2 size={15} />
          </button>
          <button
            type="button"
            title="Bullet list"
            aria-label="Bullet list"
            onClick={() => prefixLines("- ")}
          >
            <List size={15} />
          </button>
          <button
            type="button"
            title="Numbered list"
            aria-label="Numbered list"
            onClick={() => prefixLines("1. ", true)}
          >
            <ListOrdered size={15} />
          </button>
          <button
            type="button"
            title="Checklist"
            aria-label="Checklist"
            onClick={() => prefixLines("- [ ] ")}
          >
            <CheckSquare size={15} />
          </button>
          <button
            type="button"
            title="Quote"
            aria-label="Quote"
            onClick={() => prefixLines("> ")}
          >
            <Quote size={15} />
          </button>
          <button
            type="button"
            title="Inline code"
            aria-label="Inline code"
            onClick={() => wrap("`", "code")}
          >
            <Code size={15} />
          </button>
          <button
            type="button"
            title="Insert link (Ctrl+K)"
            aria-label="Insert link"
            onClick={openLinkPrompt}
          >
            <Link2 size={15} />
          </button>
          <button
            type="button"
            title="Divider line"
            aria-label="Insert divider"
            onClick={insertDivider}
          >
            <Minus size={15} />
          </button>
          <i className="rte-sep" aria-hidden />
          <button
            type="button"
            title="Insert image or screenshot inline"
            aria-label="Insert image inline"
            disabled={!!uploading}
            onClick={() => {
              setLinkOpen(false);
              setMediaErr("");
              setMediaPop(mediaPop === "image" ? null : "image");
            }}
          >
            <ImagePlus size={15} />
          </button>
          <button
            type="button"
            title="Insert animated GIF inline"
            aria-label="Insert GIF inline"
            disabled={!!uploading}
            onClick={() => {
              setLinkOpen(false);
              setMediaErr("");
              setMediaPop(mediaPop === "gif" ? null : "gif");
            }}
          >
            <Sparkles size={15} />
          </button>
          <button
            type="button"
            title="Insert video inline"
            aria-label="Insert video inline"
            disabled={!!uploading}
            onClick={() => {
              setLinkOpen(false);
              setMediaErr("");
              setMediaPop(mediaPop === "video" ? null : "video");
            }}
          >
            <Video size={15} />
          </button>
          <i className="rte-sep" aria-hidden />
          <button
            type="button"
            title="Clear formatting on selection"
            aria-label="Clear formatting"
            onClick={clearFormatting}
          >
            <RemoveFormatting size={15} />
          </button>
          <button
            type="button"
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            disabled={!undoStack.length}
            onClick={undo}
          >
            <Undo2 size={15} />
          </button>
          <button
            type="button"
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            disabled={!redoStack.length}
            onClick={redo}
          >
            <Redo2 size={15} />
          </button>
        </div>

        <div className="rte-mode" role="tablist" aria-label="Editor mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "write"}
            onClick={() => setMode("write")}
          >
            <PenLine size={13} /> Write
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "split"}
            className="rte-split-tab"
            onClick={() => setMode("split")}
          >
            <Columns2 size={13} /> Split
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "preview"}
            onClick={() => setMode("preview")}
          >
            <Eye size={13} /> Preview
          </button>
        </div>
      </div>

      {uploading && (
        <div className="rte-status-bar" role="status">
          {uploading}
        </div>
      )}
      {mediaErr && (
        <div className="rte-err-bar" role="alert">
          <span>{mediaErr}</span>
          <button type="button" onClick={() => setMediaErr("")} aria-label="Dismiss error">
            <X size={13} />
          </button>
        </div>
      )}

      {mediaPop && (
        <div className="rte-link-pop">
          <button
            type="button"
            className="action rte-upload-inline"
            disabled={!!uploading}
            onClick={() => {
              if (!mediaFileRef.current) return;
              mediaFileRef.current.accept =
                mediaPop === "gif"
                  ? "image/gif"
                  : mediaPop === "video"
                    ? "video/mp4,video/webm,video/quicktime"
                    : "image/jpeg,image/png,image/webp,image/gif";
              mediaFileRef.current.click();
            }}
          >
            <Upload size={13} /> Upload {mediaPop}
          </button>
          <input
            type="url"
            placeholder={
              mediaPop === "gif"
                ? "Or paste a GIF link (https://…/anim.gif)"
                : mediaPop === "video"
                  ? "Or paste a video link (https://…/clip.mp4)"
                  : "Or paste an image link (https://…/pic.jpg)"
            }
            value={mediaUrl}
            onChange={(e) => setMediaUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitMediaUrl();
              } else if (e.key === "Escape") {
                setMediaPop(null);
              }
            }}
            aria-label={`${mediaPop} URL`}
          />
          <input
            type="text"
            placeholder="Caption (optional)"
            value={mediaAlt}
            onChange={(e) => setMediaAlt(e.target.value)}
            aria-label="Media caption"
          />
          <button
            type="button"
            className="action fill rte-link-add"
            disabled={!safeHref(mediaUrl)}
            onClick={commitMediaUrl}
          >
            Insert
          </button>
          <button
            type="button"
            className="rte-link-cancel"
            onClick={() => setMediaPop(null)}
            aria-label="Cancel media insert"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {linkOpen && (
        <div className="rte-link-pop">
          <input
            type="text"
            placeholder="Label (optional)"
            value={linkLabel}
            onChange={(e) => setLinkLabel(e.target.value)}
            aria-label="Link label"
          />
          <input
            type="url"
            placeholder="https://…"
            value={linkUrl}
            autoFocus
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitLink();
              } else if (e.key === "Escape") {
                setLinkOpen(false);
              }
            }}
            aria-label="Link URL"
          />
          <button
            type="button"
            className="action fill rte-link-add"
            disabled={!safeHref(linkUrl)}
            onClick={commitLink}
          >
            Insert
          </button>
          <button
            type="button"
            className="rte-link-cancel"
            onClick={() => setLinkOpen(false)}
            aria-label="Cancel link"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {mode === "split" ? (
        <div className="rte-split-pane">
          <textarea
            ref={ref}
            aria-label={ariaLabel}
            className="rte-textarea"
            rows={rows}
            maxLength={maxLength}
            value={value}
            placeholder={placeholder}
            onKeyDown={onKeyDown}
            onPaste={handlePaste}
            onChange={(e) => {
              setUndoStack((s) => [...s.slice(-39), value]);
              setRedoStack([]);
              onChange(e.target.value);
            }}
          />
          <div className="rte-preview-pane rte-split-preview">
            {value.trim() ? (
              <RichText
                content={value}
                onToggleCheck={(lineIdx) =>
                  pushValue(toggleChecklistLine(value, lineIdx))
                }
              />
            ) : (
              <p className="rte-empty">
                Live preview appears here — paste images, GIFs or videos right between paragraphs.
              </p>
            )}
          </div>
        </div>
      ) : mode === "write" ? (
        <textarea
          ref={ref}
          aria-label={ariaLabel}
          className="rte-textarea"
          rows={rows}
          maxLength={maxLength}
          value={value}
          placeholder={placeholder}
          onKeyDown={onKeyDown}
          onPaste={handlePaste}
          onChange={(e) => {
            setUndoStack((s) => [...s.slice(-39), value]);
            setRedoStack([]);
            onChange(e.target.value);
          }}
        />
      ) : (
        <div className="rte-preview-pane">
          {value.trim() ? (
            <RichText
              content={value}
              onToggleCheck={(lineIdx) =>
                pushValue(toggleChecklistLine(value, lineIdx))
              }
            />
          ) : (
            <p className="rte-empty">Nothing to preview yet — switch to Write to start typing.</p>
          )}
        </div>
      )}

      <div className="rte-foot">
        <span>
          {words} {words === 1 ? "word" : "words"} · {value.length.toLocaleString()} chars
          {words >= 40 ? ` · ${readMin} min read` : ""}
        </span>
        <span className="rte-hints">Paste/drop images, GIFs &amp; videos inline · Ctrl+B bold · Ctrl+K link</span>
      </div>
    </div>
  );
}
