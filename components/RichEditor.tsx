/* eslint-disable @next/next/no-img-element */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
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
  PictureInPicture2,
  Quote,
  Redo2,
  RemoveFormatting,
  Sparkles,
  Strikethrough,
  Trash2,
  Type,
  Underline,
  Undo2,
  Upload,
  Video,
  X,
} from "lucide-react";
import {
  classifyDirectMediaUrl,
  type EditorDocBlock,
  parseEditorDoc,
  parseInlineMediaLine,
  safeHref,
  serializeEditorDoc,
  stripRichText,
  toggleChecklistLine,
} from "@/lib/rich-text";
import { compress, sendClip, sendPhoto } from "@/lib/studio";
import RichText, { resolveMediaSrc } from "./RichText";
import { useFloatingPlayer } from "./FloatingPlayer";

type PendingMedia = {
  id: string;
  afterBlockIdx: number;
  kind: "image" | "gif" | "video";
  previewUrl: string;
  label: string;
};

function mergeAdjacentText(blocks: EditorDocBlock[]): EditorDocBlock[] {
  const out: EditorDocBlock[] = [];
  for (const b of blocks) {
    const prev = out[out.length - 1];
    if (b.type === "text" && prev && prev.type === "text") {
      const joined =
        prev.value && b.value
          ? `${prev.value}\n\n${b.value}`
          : prev.value || b.value;
      out[out.length - 1] = { type: "text", value: joined };
    } else {
      out.push(b);
    }
  }
  if (!out.length) return [{ type: "text", value: "" }];
  if (out[out.length - 1].type === "media") {
    out.push({ type: "text", value: "" });
  }
  return out;
}

function AutoTextarea({
  value,
  placeholder,
  ariaLabel,
  maxLength,
  minRows,
  textareaRef,
  onFocus,
  onKeyDown,
  onPaste,
  onChange,
}: {
  value: string;
  placeholder?: string;
  ariaLabel: string;
  maxLength: number;
  minRows: number;
  textareaRef: (el: HTMLTextAreaElement | null) => void;
  onFocus: () => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onPaste: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  onChange: (next: string) => void;
}) {
  const localRef = useRef<HTMLTextAreaElement | null>(null);

  useLayoutEffect(() => {
    const el = localRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(el.scrollHeight, minRows * 24)}px`;
  }, [value, minRows]);

  return (
    <textarea
      ref={(el) => {
        localRef.current = el;
        textareaRef(el);
      }}
      aria-label={ariaLabel}
      className="rte-textarea rte-block-ta"
      rows={minRows}
      maxLength={maxLength}
      value={value}
      placeholder={placeholder}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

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
  const player = useFloatingPlayer();
  const taRefs = useRef<Map<number, HTMLTextAreaElement>>(new Map());
  const mediaFileRef = useRef<HTMLInputElement>(null);
  const lastSerializedRef = useRef(value);
  const pendingFocusRef = useRef<{ idx: number; pos: number; end?: number } | null>(null);

  const [blocks, setBlocks] = useState<EditorDocBlock[]>(() => parseEditorDoc(value));
  const blocksRef = useRef<EditorDocBlock[]>(blocks);
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const activeIdxRef = useRef<number>(0);
  const [selectedMedia, setSelectedMedia] = useState<number | null>(null);
  const [editingCaption, setEditingCaption] = useState<number | null>(null);
  const [pending, setPending] = useState<PendingMedia[]>([]);
  const pendingUrlsRef = useRef<string[]>([]);
  const tempSeqRef = useRef(0);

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

  // Keep refs in sync after commit
  useEffect(() => {
    blocksRef.current = blocks;
  }, [blocks]);
  useEffect(() => {
    activeIdxRef.current = activeIdx;
  }, [activeIdx]);

  // Sync external value changes (switching entries, undo/redo, parent updates)
  useEffect(() => {
    if (value !== lastSerializedRef.current) {
      lastSerializedRef.current = value;
      const parsed = parseEditorDoc(value);
      blocksRef.current = parsed;
      setBlocks(parsed);
      setSelectedMedia(null);
      setEditingCaption(null);
    }
  }, [value]);

  // Revoke any leftover temporary preview URLs on unmount
  useEffect(() => {
    const urls = pendingUrlsRef.current;
    return () => {
      for (const u of urls) URL.revokeObjectURL(u);
    };
  }, []);

  // Apply deferred focus/selection once React paints updated blocks
  useEffect(() => {
    const pf = pendingFocusRef.current;
    if (!pf) return;
    pendingFocusRef.current = null;
    requestAnimationFrame(() => {
      const el = taRefs.current.get(pf.idx);
      if (!el) return;
      el.focus();
      const end = pf.end ?? pf.pos;
      const clampedStart = Math.min(pf.pos, el.value.length);
      const clampedEnd = Math.min(end, el.value.length);
      el.setSelectionRange(clampedStart, clampedEnd);
    });
  }, [blocks, mode]);

  function commitBlocks(
    nextBlocks: EditorDocBlock[],
    recordUndo = true,
    focus?: { idx: number; pos: number; end?: number },
  ) {
    const merged = mergeAdjacentText(nextBlocks);
    const serialized = serializeEditorDoc(merged);
    if (serialized.length > maxLength) {
      setMediaErr("Entry is too long to insert more content.");
      return false;
    }
    const prevSerialized = lastSerializedRef.current;
    if (recordUndo && serialized !== prevSerialized) {
      setUndoStack((s) => [...s.slice(-39), prevSerialized]);
      setRedoStack([]);
    }
    lastSerializedRef.current = serialized;
    blocksRef.current = merged;
    if (focus) pendingFocusRef.current = focus;
    setBlocks(merged);
    onChange(serialized);
    return true;
  }

  function findTargetTextIdx(): number {
    const list = blocksRef.current;
    const cur = activeIdxRef.current;
    if (list[cur]?.type === "text") return cur;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].type === "text") return i;
    }
    return 0;
  }

  function insertMediaBlock(
    mediaBlock: { kind: "image" | "gif" | "video"; alt: string; src: string },
    targetIdx?: number,
    cursorPos?: number,
  ) {
    const cur = blocksRef.current;
    const idx =
      targetIdx !== undefined && cur[targetIdx]?.type === "text"
        ? targetIdx
        : selectedMedia !== null
          ? selectedMedia
          : findTargetTextIdx();

    const block = cur[idx];
    const next: EditorDocBlock[] = [];
    let focusIdx = 0;

    if (block && block.type === "text") {
      const el = taRefs.current.get(idx);
      const pos = cursorPos ?? el?.selectionStart ?? block.value.length;
      const before = block.value.slice(0, pos).replace(/\n+$/, "");
      const after = block.value.slice(pos).replace(/^\n+/, "");

      next.push(...cur.slice(0, idx));
      if (before) next.push({ type: "text", value: before });
      next.push({ type: "media", ...mediaBlock });
      focusIdx = next.length;
      next.push({ type: "text", value: after });
      next.push(...cur.slice(idx + 1));
    } else {
      const insertAt = Math.min(idx + 1, cur.length);
      next.push(...cur.slice(0, insertAt));
      next.push({ type: "media", ...mediaBlock });
      focusIdx = next.length;
      next.push({ type: "text", value: "" });
      next.push(...cur.slice(insertAt));
    }

    if (mode === "preview") setMode("write");
    setSelectedMedia(null);
    setActiveIdx(focusIdx);
    commitBlocks(next, true, { idx: focusIdx, pos: 0 });
  }

  function updateTextBlock(idx: number, nextText: string, selStart?: number, selEnd?: number) {
    const cur = blocksRef.current;
    const next = cur.map((b, i) =>
      i === idx && b.type === "text" ? { type: "text" as const, value: nextText } : b,
    );
    commitBlocks(next, true, selStart !== undefined ? { idx, pos: selStart, end: selEnd } : undefined);
  }

  function removeMediaBlock(idx: number) {
    const cur = blocksRef.current;
    if (cur[idx]?.type !== "media") return;
    const next = cur.filter((_, i) => i !== idx);
    const merged = mergeAdjacentText(next);
    const target = Math.max(0, Math.min(idx - 1, merged.length - 1));
    const focusIdx = merged[target]?.type === "text" ? target : Math.max(0, merged.findIndex((b) => b.type === "text"));
    const focusPos = merged[focusIdx]?.type === "text" ? merged[focusIdx].value.length : 0;
    setSelectedMedia(null);
    setEditingCaption(null);
    setActiveIdx(focusIdx);
    commitBlocks(next, true, { idx: focusIdx, pos: focusPos });
  }

  function moveMediaBlock(idx: number, dir: -1 | 1) {
    const cur = [...blocksRef.current];
    const swap = idx + dir;
    if (swap < 0 || swap >= cur.length || cur[idx]?.type !== "media") return;
    const [item] = cur.splice(idx, 1);
    cur.splice(swap, 0, item);
    setSelectedMedia(swap);
    commitBlocks(cur, true);
  }

  function updateMediaCaption(idx: number, alt: string) {
    const cur = blocksRef.current;
    const next = cur.map((b, i) =>
      i === idx && b.type === "media" ? { ...b, alt } : b,
    );
    commitBlocks(next, false);
  }

  function insertTextAboveFirstMedia() {
    const cur = blocksRef.current;
    if (cur[0]?.type !== "media") return;
    const next: EditorDocBlock[] = [{ type: "text", value: "" }, ...cur];
    setActiveIdx(0);
    setSelectedMedia(null);
    commitBlocks(next, false, { idx: 0, pos: 0 });
  }

  async function uploadInlineFile(file: File, targetIdx?: number, forcedPos?: number) {
    setMediaErr("");
    const idx =
      targetIdx !== undefined && blocksRef.current[targetIdx]?.type === "text"
        ? targetIdx
        : findTargetTextIdx();
    const curBlock = blocksRef.current[idx];
    const el = taRefs.current.get(idx);
    const cursor =
      forcedPos ?? el?.selectionStart ?? (curBlock?.type === "text" ? curBlock.value.length : 0);

    const cleanAlt = (file.name || "")
      .replace(/\.[^.]+$/, "")
      .replace(/[\[\]()]/g, "")
      .slice(0, 60);

    const isGif = file.type === "image/gif";
    const isImage = /^image\/(jpe?g|png|webp|avif)$/.test(file.type);
    const isVideo = /^video\//.test(file.type);

    if (!isGif && !isImage && !isVideo) {
      setMediaErr("Paste or pick a JPEG, PNG, WebP, GIF, MP4, WebM, or MOV file.");
      return;
    }

    const kind: "image" | "gif" | "video" = isGif ? "gif" : isVideo ? "video" : "image";
    const previewUrl = URL.createObjectURL(file);
    pendingUrlsRef.current.push(previewUrl);
    const tempId = `p-${++tempSeqRef.current}`;
    setPending((p) => [
      ...p,
      { id: tempId, afterBlockIdx: idx, kind, previewUrl, label: `Uploading ${kind}…` },
    ]);

    try {
      let src = "";
      if (isGif) {
        if (file.size > 40 * 1024 * 1024) throw Error("GIF must be 40 MB or smaller.");
        setUploading("Uploading GIF…");
        const id = await sendClip(file, (msg) => {
          setUploading(msg);
          setPending((p) => p.map((x) => (x.id === tempId ? { ...x, label: msg } : x)));
        });
        src = `chronos-gif:${id}`;
      } else if (isImage) {
        setUploading("Uploading image…");
        const blob = await compress(file);
        const id = await sendPhoto(blob);
        src = `chronos-photo:${id}`;
      } else {
        if (file.size > 40 * 1024 * 1024) throw Error("Video must be 40 MB or smaller.");
        setUploading("Uploading video…");
        const id = await sendClip(file, (msg) => {
          setUploading(msg);
          setPending((p) => p.map((x) => (x.id === tempId ? { ...x, label: msg } : x)));
        });
        src = `chronos-video:${id}`;
      }
      insertMediaBlock(
        { kind, alt: cleanAlt || (kind === "gif" ? "GIF" : kind === "video" ? "Video" : "Image"), src },
        idx,
        cursor,
      );
      setMediaPop(null);
    } catch (e) {
      setMediaErr((e as Error).message || "Could not upload media. Sign in first.");
    } finally {
      setPending((p) => p.filter((x) => x.id !== tempId));
      URL.revokeObjectURL(previewUrl);
      pendingUrlsRef.current = pendingUrlsRef.current.filter((u) => u !== previewUrl);
      setUploading("");
    }
  }

  function handlePaste(idx: number, e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(e.clipboardData?.files || []).filter(
      (f) => f.type.startsWith("image/") || f.type.startsWith("video/"),
    );
    if (files.length > 0) {
      e.preventDefault();
      const pos = e.currentTarget.selectionStart;
      void uploadInlineFile(files[0], idx, pos);
      return;
    }
    const rawText = e.clipboardData?.getData("text/plain")?.trim() || "";
    if (!rawText) return;

    // Pasting markdown media syntax renders directly as an inline picture/GIF/video
    const mdMedia = parseInlineMediaLine(rawText);
    if (mdMedia) {
      e.preventDefault();
      insertMediaBlock(mdMedia, idx, e.currentTarget.selectionStart);
      return;
    }

    // Pasting a direct image/GIF/video URL renders directly as the actual media
    const mediaKind =
      !rawText.includes("\n") && !rawText.includes(" ")
        ? classifyDirectMediaUrl(rawText)
        : null;
    if (mediaKind) {
      e.preventDefault();
      const href = safeHref(rawText);
      if (href) {
        const label = mediaKind === "gif" ? "GIF" : mediaKind === "video" ? "Video" : "Image";
        insertMediaBlock({ kind: mediaKind, alt: label, src: href }, idx, e.currentTarget.selectionStart);
      }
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
    const kind: "image" | "gif" | "video" =
      mediaPop === "gif"
        ? "gif"
        : mediaPop === "video"
          ? "video"
          : classifyDirectMediaUrl(href) || "image";
    const fallbackLabel =
      kind === "gif" ? "GIF" : kind === "video" ? "Video" : "Image";
    insertMediaBlock({ kind, alt: altClean || fallbackLabel, src: href });
    setMediaPop(null);
    setMediaUrl("");
    setMediaAlt("");
  }

  function undo() {
    if (!undoStack.length) return;
    const prev = undoStack[undoStack.length - 1];
    const current = lastSerializedRef.current;
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s.slice(-39), current]);
    lastSerializedRef.current = prev;
    const parsed = parseEditorDoc(prev);
    blocksRef.current = parsed;
    setBlocks(parsed);
    setSelectedMedia(null);
    onChange(prev);
  }

  function redo() {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    const current = lastSerializedRef.current;
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s.slice(-39), current]);
    lastSerializedRef.current = next;
    const parsed = parseEditorDoc(next);
    blocksRef.current = parsed;
    setBlocks(parsed);
    setSelectedMedia(null);
    onChange(next);
  }

  function wrap(marker: string, fallback = "text") {
    const idx = findTargetTextIdx();
    const block = blocksRef.current[idx];
    if (!block || block.type !== "text") return;
    if (mode === "preview") setMode("write");
    const el = taRefs.current.get(idx);
    const text = block.value;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? start;
    const selected = text.slice(start, end);
    const before = text.slice(Math.max(0, start - marker.length), start);
    const after = text.slice(end, end + marker.length);
    if (selected && before === marker && after === marker) {
      const next =
        text.slice(0, start - marker.length) +
        selected +
        text.slice(end + marker.length);
      updateTextBlock(idx, next, start - marker.length, end - marker.length);
      return;
    }
    const inner = selected || fallback;
    const next = text.slice(0, start) + marker + inner + marker + text.slice(end);
    updateTextBlock(idx, next, start + marker.length, start + marker.length + inner.length);
  }

  function prefixLines(prefix: string, numbered = false) {
    const idx = findTargetTextIdx();
    const block = blocksRef.current[idx];
    if (!block || block.type !== "text") return;
    if (mode === "preview") setMode("write");
    const el = taRefs.current.get(idx);
    const text = block.value;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? start;
    const lineStart = text.lastIndexOf("\n", start - 1) + 1;
    const lineEndRaw = text.indexOf("\n", end);
    const lineEnd = lineEndRaw === -1 ? text.length : lineEndRaw;
    const chunk = text.slice(lineStart, lineEnd);
    const lines = chunk.split("\n");
    const alreadyAll = lines.every((l) =>
      numbered ? /^\d+\.\s+/.test(l) : l.startsWith(prefix),
    );
    const nextLines = lines.map((l, i) => {
      if (alreadyAll) {
        return numbered ? l.replace(/^\d+\.\s+/, "") : l.slice(prefix.length);
      }
      const cleanLine = l.replace(/^(?:#{1,3}\s+|>\s?|[-*]\s+\[[ xX]\]\s*|[-*•]\s+|\d+\.\s+)/, "");
      return numbered ? `${i + 1}. ${cleanLine}` : `${prefix}${cleanLine}`;
    });
    const replaced = nextLines.join("\n");
    const next = text.slice(0, lineStart) + replaced + text.slice(lineEnd);
    updateTextBlock(idx, next, lineStart, lineStart + replaced.length);
  }

  function insertDivider() {
    const idx = findTargetTextIdx();
    const block = blocksRef.current[idx];
    if (!block || block.type !== "text") return;
    const el = taRefs.current.get(idx);
    const text = block.value;
    const pos = el?.selectionStart ?? text.length;
    const before = text.slice(0, pos);
    const after = text.slice(el?.selectionEnd ?? pos);
    const lead = before && !before.endsWith("\n\n") ? (before.endsWith("\n") ? "\n" : "\n\n") : "";
    const trail = after && !after.startsWith("\n") ? "\n\n" : "\n";
    const ins = `${lead}---${trail}`;
    updateTextBlock(idx, before + ins + after, before.length + ins.length);
  }

  function clearFormatting() {
    const idx = findTargetTextIdx();
    const block = blocksRef.current[idx];
    if (!block || block.type !== "text") return;
    const el = taRefs.current.get(idx);
    const start = el?.selectionStart ?? 0;
    const end = el?.selectionEnd ?? start;
    if (start === end) return;
    const stripped = stripRichText(block.value.slice(start, end));
    updateTextBlock(
      idx,
      block.value.slice(0, start) + stripped + block.value.slice(end),
      start,
      start + stripped.length,
    );
  }

  function openLinkPrompt() {
    const idx = findTargetTextIdx();
    const block = blocksRef.current[idx];
    const el = taRefs.current.get(idx);
    const text = block?.type === "text" ? block.value : "";
    const selected = el
      ? text.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0)
      : "";
    if (safeHref(selected)) {
      setLinkUrl(selected);
      setLinkLabel("");
    } else {
      setLinkLabel(selected);
      setLinkUrl("");
    }
    setMediaPop(null);
    setLinkOpen(true);
  }

  function commitLink() {
    const href = safeHref(linkUrl);
    if (!href) return;
    const direct = classifyDirectMediaUrl(href);
    if (direct && !linkLabel.trim()) {
      insertMediaBlock({
        kind: direct,
        alt: direct === "gif" ? "GIF" : direct === "video" ? "Video" : "Image",
        src: href,
      });
      setLinkOpen(false);
      setLinkUrl("");
      setLinkLabel("");
      return;
    }
    const idx = findTargetTextIdx();
    const block = blocksRef.current[idx];
    if (!block || block.type !== "text") return;
    const el = taRefs.current.get(idx);
    const text = block.value;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? start;
    const label = linkLabel.trim();
    const snippet = label ? `[${label}](${href})` : href;
    updateTextBlock(
      idx,
      text.slice(0, start) + snippet + text.slice(end),
      start + snippet.length,
    );
    setLinkOpen(false);
    setLinkUrl("");
    setLinkLabel("");
  }

  function onKeyDown(idx: number, e: React.KeyboardEvent<HTMLTextAreaElement>) {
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

    const el = e.currentTarget;
    const text = el.value;
    const pos = el.selectionStart;

    // Backspace at very start selects the media block above so user can easily remove it
    if (e.key === "Backspace" && pos === 0 && el.selectionEnd === 0 && idx > 0) {
      const prev = blocksRef.current[idx - 1];
      if (prev?.type === "media") {
        e.preventDefault();
        setSelectedMedia(idx - 1);
        el.blur();
        return;
      }
    }

    // Smart Enter continuation for lists, checklists, quotes
    if (e.key === "Enter" && !e.shiftKey && !mod) {
      if (pos !== el.selectionEnd) return;
      const lineStart = text.lastIndexOf("\n", pos - 1) + 1;
      const line = text.slice(lineStart, pos);

      const check = /^([-*]\s+\[[ xX]\]\s+)(.*)$/.exec(line);
      const bullet = /^([-*•]\s+)(.*)$/.exec(line);
      const num = /^(\d+)(\.\s+)(.*)$/.exec(line);
      const qt = /^(>\s?)(.*)$/.exec(line);

      const match = check || bullet || qt;
      if (match) {
        e.preventDefault();
        if (!match[2].trim()) {
          updateTextBlock(idx, text.slice(0, lineStart) + text.slice(pos), lineStart);
        } else {
          const nextPrefix = check ? "- [ ] " : match[1];
          const ins = "\n" + nextPrefix;
          updateTextBlock(idx, text.slice(0, pos) + ins + text.slice(pos), pos + ins.length);
        }
        return;
      }
      if (num) {
        e.preventDefault();
        if (!num[3].trim()) {
          updateTextBlock(idx, text.slice(0, lineStart) + text.slice(pos), lineStart);
        } else {
          const ins = `\n${Number(num[1]) + 1}. `;
          updateTextBlock(idx, text.slice(0, pos) + ins + text.slice(pos), pos + ins.length);
        }
      }
    }
  }

  function handleCanvasClick(e: React.MouseEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return;
    setSelectedMedia(null);
    const lastTextIdx = (() => {
      for (let i = blocksRef.current.length - 1; i >= 0; i--) {
        if (blocksRef.current[i].type === "text") return i;
      }
      return -1;
    })();
    if (lastTextIdx >= 0) {
      const el = taRefs.current.get(lastTextIdx);
      if (el) {
        el.focus();
        const len = el.value.length;
        el.setSelectionRange(len, len);
      }
    }
  }

  const plain = stripRichText(value);
  const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
  const mediaCount = blocks.filter((b) => b.type === "media").length;
  const readMin = Math.max(1, Math.round(words / 200));

  const lastTextIndex = (() => {
    for (let i = blocks.length - 1; i >= 0; i--) {
      if (blocks[i].type === "text") return i;
    }
    return 0;
  })();

  const editorCanvas = (
    <div
      className="rte-doc-canvas"
      onClick={handleCanvasClick}
      onKeyDown={(e) => {
        if (
          selectedMedia !== null &&
          (e.key === "Backspace" || e.key === "Delete") &&
          document.activeElement?.tagName !== "INPUT" &&
          document.activeElement?.tagName !== "TEXTAREA"
        ) {
          e.preventDefault();
          removeMediaBlock(selectedMedia);
        } else if (e.key === "Escape" && selectedMedia !== null) {
          setSelectedMedia(null);
          setEditingCaption(null);
        }
      }}
    >
      {blocks[0]?.type === "media" && (
        <button
          type="button"
          className="rte-write-above"
          onClick={(e) => {
            e.stopPropagation();
            insertTextAboveFirstMedia();
          }}
        >
          + Add text above
        </button>
      )}

      {blocks.map((block, bi) => {
        const blockPending = pending.filter((p) => p.afterBlockIdx === bi);
        if (block.type === "text") {
          const isOnly = blocks.length === 1;
          const isLast = bi === lastTextIndex;
          const ph = isOnly
            ? placeholder
            : isLast
              ? "Continue writing…"
              : "Write here…";
          return (
            <div key={`t-${bi}`} className="rte-doc-text-slot">
              <AutoTextarea
                value={block.value}
                placeholder={ph}
                ariaLabel={isOnly ? ariaLabel : `${ariaLabel} section ${bi + 1}`}
                maxLength={maxLength}
                minRows={isOnly ? rows : isLast ? 3 : 1}
                textareaRef={(el) => {
                  if (el) taRefs.current.set(bi, el);
                  else taRefs.current.delete(bi);
                }}
                onFocus={() => {
                  setActiveIdx(bi);
                  setSelectedMedia(null);
                }}
                onKeyDown={(e) => onKeyDown(bi, e)}
                onPaste={(e) => handlePaste(bi, e)}
                onChange={(nextText) => updateTextBlock(bi, nextText)}
              />
              {blockPending.map((pm) => (
                <div key={pm.id} className="rte-inline-media is-uploading">
                  {pm.kind === "video" ? (
                    <video src={pm.previewUrl} muted playsInline className="rte-inline-vid" />
                  ) : (
                    <img src={pm.previewUrl} alt="Uploading preview" className="rte-inline-img" />
                  )}
                  <span className="rte-upload-badge">{pm.label}</span>
                </div>
              ))}
            </div>
          );
        }

        const resolved = resolveMediaSrc(block.src);
        const isSel = selectedMedia === bi;
        const canUp = bi > 0;
        const canDown = bi < blocks.length - 1;
        const showCustomCap =
          block.alt && !/^(image|gif|photo|pic|media|video)$/i.test(block.alt);

        return (
          <div key={`m-${bi}-${block.src}`}>
            <figure
              className={
                "rte-inline-media" +
                (isSel ? " is-selected" : "") +
                (block.kind === "video" ? " is-video" : "")
              }
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedMedia(isSel ? null : bi);
              }}
            >
              <div className="rte-media-actions" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  title="Move up"
                  aria-label="Move media up"
                  disabled={!canUp}
                  onClick={() => moveMediaBlock(bi, -1)}
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  title="Move down"
                  aria-label="Move media down"
                  disabled={!canDown}
                  onClick={() => moveMediaBlock(bi, 1)}
                >
                  <ArrowDown size={13} />
                </button>
                <button
                  type="button"
                  title="Edit caption"
                  aria-label="Edit caption"
                  onClick={() => {
                    setSelectedMedia(bi);
                    setEditingCaption(editingCaption === bi ? null : bi);
                  }}
                >
                  <Type size={13} />
                </button>
                {block.kind === "video" && resolved && (
                  <button
                    type="button"
                    title="Open in floating player"
                    aria-label="Float video"
                    onClick={() =>
                      player.play({
                        id: "inline:" + block.src,
                        kind: "video",
                        mode: "video",
                        src: resolved,
                        title: block.alt || "Video",
                        externalUrl: resolved.startsWith("http") ? resolved : undefined,
                      })
                    }
                  >
                    <PictureInPicture2 size={13} />
                  </button>
                )}
                <button
                  type="button"
                  title="Remove"
                  aria-label="Remove media"
                  className="danger"
                  onClick={() => removeMediaBlock(bi)}
                >
                  <Trash2 size={13} />
                </button>
              </div>

              {block.kind === "video" ? (
                <video
                  controls
                  playsInline
                  preload="metadata"
                  src={resolved}
                  className="rte-inline-vid"
                />
              ) : (
                <>
                  <img
                    src={resolved}
                    alt={block.alt}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="rte-inline-img"
                  />
                  {block.kind === "gif" && (
                    <span className="rte-gif-badge">GIF</span>
                  )}
                </>
              )}

              {editingCaption === bi ? (
                <input
                  type="text"
                  autoFocus
                  className="rte-inline-cap-input"
                  placeholder="Write a caption (optional)…"
                  value={
                    /^(image|gif|photo|pic|media|video)$/i.test(block.alt)
                      ? ""
                      : block.alt
                  }
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => updateMediaCaption(bi, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === "Escape") {
                      e.preventDefault();
                      setEditingCaption(null);
                    }
                  }}
                  onBlur={() => setEditingCaption(null)}
                />
              ) : (
                showCustomCap && (
                  <figcaption className="rte-inline-cap">{block.alt}</figcaption>
                )
              )}
            </figure>

            {blockPending.map((pm) => (
              <div key={pm.id} className="rte-inline-media is-uploading">
                {pm.kind === "video" ? (
                  <video src={pm.previewUrl} muted playsInline className="rte-inline-vid" />
                ) : (
                  <img src={pm.previewUrl} alt="Uploading preview" className="rte-inline-img" />
                )}
                <span className="rte-upload-badge">{pm.label}</span>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );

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
          {editorCanvas}
          <div className="rte-preview-pane rte-split-preview">
            {value.trim() ? (
              <RichText
                content={value}
                onToggleCheck={(lineIdx) =>
                  onChange(toggleChecklistLine(value, lineIdx))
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
        editorCanvas
      ) : (
        <div className="rte-preview-pane">
          {value.trim() ? (
            <RichText
              content={value}
              onToggleCheck={(lineIdx) =>
                onChange(toggleChecklistLine(value, lineIdx))
              }
            />
          ) : (
            <p className="rte-empty">Nothing to preview yet — switch to Write to start typing.</p>
          )}
        </div>
      )}

      <div className="rte-foot">
        <span>
          {words} {words === 1 ? "word" : "words"}
          {mediaCount > 0 ? ` · ${mediaCount} ${mediaCount === 1 ? "media" : "media items"}` : ""}
          {" · "}
          {value.length.toLocaleString()} chars
          {words >= 40 ? ` · ${readMin} min read` : ""}
        </span>
        <span className="rte-hints">Paste/drop images, GIFs &amp; videos directly inline · Ctrl+B bold · Ctrl+K link</span>
      </div>
    </div>
  );
}
