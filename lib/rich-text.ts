// Safe, deterministic rich-text parser & formatter for CHRONOS notes.
// Stores clean Markdown-lite text in Supabase (backward-compatible with all
// existing plain-text entries and searchable without HTML tags).

export type InlineToken =
  | { type: "text"; value: string }
  | { type: "bold"; children: InlineToken[] }
  | { type: "italic"; children: InlineToken[] }
  | { type: "underline"; children: InlineToken[] }
  | { type: "strike"; children: InlineToken[] }
  | { type: "highlight"; children: InlineToken[] }
  | { type: "code"; value: string }
  | { type: "link"; label: string; href: string };

export type BlockNode =
  | { type: "heading"; level: 1 | 2 | 3; children: InlineToken[] }
  | { type: "quote"; children: InlineToken[] }
  | { type: "divider" }
  | {
      type: "media";
      kind: "image" | "gif" | "video";
      alt: string;
      src: string;
    }
  | { type: "codeblock"; lang: string; value: string }
  | { type: "bullet"; items: InlineToken[][] }
  | { type: "numbered"; items: InlineToken[][] }
  | {
      type: "checklist";
      items: { lineIndex: number; checked: boolean; children: InlineToken[] }[];
    }
  | { type: "paragraph"; lines: InlineToken[][] };

export type EditorDocBlock =
  | { type: "text"; value: string }
  | {
      type: "media";
      kind: "image" | "gif" | "video";
      alt: string;
      src: string;
    };

export function formatMediaToken(
  kind: "image" | "gif" | "video",
  alt: string,
  src: string,
): string {
  const cleanAlt = alt.trim().replace(/[\[\]()]/g, "").slice(0, 80);
  const label =
    cleanAlt || (kind === "gif" ? "GIF" : kind === "video" ? "Video" : "Image");
  return `![${label}](${src})`;
}

/** Splits stored note text into alternating text and visual media blocks for the editor. */
export function parseEditorDoc(text: string): EditorDocBlock[] {
  if (!text) return [{ type: "text", value: "" }];
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: EditorDocBlock[] = [];
  let textBuf: string[] = [];
  let inFence = false;

  const flushText = () => {
    if (!textBuf.length) return;
    // Trim boundary blank lines introduced by block separation around media
    let start = 0;
    let end = textBuf.length;
    if (blocks.length > 0) {
      while (start < end && textBuf[start] === "") start++;
    }
    while (end > start && textBuf[end - 1] === "") end--;
    const value = textBuf.slice(start, end).join("\n");
    if (value || blocks.length === 0) {
      blocks.push({ type: "text", value });
    }
    textBuf = [];
  };

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      inFence = !inFence;
      textBuf.push(line);
      continue;
    }
    if (!inFence) {
      const m = parseInlineMediaLine(line);
      if (m) {
        flushText();
        blocks.push({ type: "media", ...m });
        continue;
      }
    }
    textBuf.push(line);
  }
  if (textBuf.length) {
    let start = 0;
    let end = textBuf.length;
    if (blocks.length > 0) {
      while (start < end && textBuf[start] === "") start++;
    }
    const value = textBuf.slice(start, end).join("\n");
    blocks.push({ type: "text", value });
  }

  // Ensure the editor always has a writable text block at the start and end
  if (!blocks.length) return [{ type: "text", value: "" }];
  if (blocks[blocks.length - 1].type === "media") {
    blocks.push({ type: "text", value: "" });
  }
  // Ensure every pair of adjacent media blocks has an optional blank slot only when needed;
  // clicking above/between media also lets users insert text cleanly.
  return blocks;
}

/** Rebuilds stored Markdown-lite text from editor blocks, merging adjacent text cleanly. */
export function serializeEditorDoc(blocks: EditorDocBlock[]): string {
  const parts: string[] = [];
  for (const b of blocks) {
    if (b.type === "media") {
      parts.push(formatMediaToken(b.kind, b.alt, b.src));
    } else if (b.value.length > 0) {
      parts.push(b.value);
    }
  }
  return parts.join("\n\n");
}

const URL_RE = /https?:\/\/[^\s<>()]+/g;

export function safeHref(raw: string): string {
  try {
    const trimmed = raw.trim().replace(/[.,;:!?)]+$/, "");
    const u = new URL(trimmed);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : "";
  } catch {
    return "";
  }
}

const UUID_SRC = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIRECT_IMG_RE = /\.(jpe?g|png|webp|avif|bmp|svg)(?:[?#].*)?$/i;
const DIRECT_GIF_RE = /\.gif(?:[?#].*)?$/i;
const DIRECT_VID_RE = /\.(mp4|webm|mov|m4v|ogv)(?:[?#].*)?$/i;

export function parseInlineMediaLine(
  line: string,
): { kind: "image" | "gif" | "video"; alt: string; src: string } | null {
  const m = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(line.trim());
  if (!m) return null;
  const alt = m[1].trim().slice(0, 140);
  const raw = m[2].trim();
  if (raw.startsWith("chronos-photo:")) {
    const id = raw.slice("chronos-photo:".length);
    return UUID_SRC.test(id) ? { kind: "image", alt: alt || "Image", src: raw } : null;
  }
  if (raw.startsWith("chronos-gif:")) {
    const id = raw.slice("chronos-gif:".length);
    return UUID_SRC.test(id) ? { kind: "gif", alt: alt || "GIF", src: raw } : null;
  }
  if (raw.startsWith("chronos-video:")) {
    const id = raw.slice("chronos-video:".length);
    return UUID_SRC.test(id) ? { kind: "video", alt: alt || "Video", src: raw } : null;
  }
  const href = safeHref(raw);
  if (!href) return null;
  if (DIRECT_GIF_RE.test(href)) return { kind: "gif", alt: alt || "GIF", src: href };
  if (DIRECT_VID_RE.test(href)) return { kind: "video", alt: alt || "Video", src: href };
  if (DIRECT_IMG_RE.test(href) || /image|img|photo|pic/i.test(alt))
    return { kind: "image", alt: alt || "Image", src: href };
  return { kind: "image", alt: alt || "Media", src: href };
}

export function classifyDirectMediaUrl(
  raw: string,
): "image" | "gif" | "video" | null {
  const href = safeHref(raw);
  if (!href) return null;
  if (DIRECT_GIF_RE.test(href)) return "gif";
  if (DIRECT_VID_RE.test(href)) return "video";
  if (DIRECT_IMG_RE.test(href)) return "image";
  return null;
}

export function extractLinks(text: string, max = 6): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  if (!text) return out;
  // Ignore inline media tokens (![alt](url)) so they aren't duplicated as link cards
  const cleaned = text.replace(/!\[[^\]]*\]\([^)]+\)/g, " ");
  // Also match [label](url)
  const mdLink = /\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = mdLink.exec(cleaned)) !== null) {
    const href = safeHref(m[1]);
    if (href && !seen.has(href)) {
      seen.add(href);
      out.push(href);
      if (out.length >= max) return out;
    }
  }
  URL_RE.lastIndex = 0;
  while ((m = URL_RE.exec(cleaned)) !== null) {
    const href = safeHref(m[0]);
    if (href && !seen.has(href)) {
      seen.add(href);
      out.push(href);
      if (out.length >= max) return out;
    }
  }
  return out;
}

export function parseInline(input: string, depth = 0): InlineToken[] {
  if (!input || depth > 4) return input ? [{ type: "text", value: input }] : [];
  const tokens: InlineToken[] = [];
  const pushText = (s: string) => {
    if (!s) return;
    const last = tokens[tokens.length - 1];
    if (last && last.type === "text") last.value += s;
    else tokens.push({ type: "text", value: s });
  };

  let i = 0;
  while (i < input.length) {
    const rest = input.slice(i);

    // Inline code `...`
    if (rest[0] === "`") {
      const end = rest.indexOf("`", 1);
      if (end > 1) {
        tokens.push({ type: "code", value: rest.slice(1, end) });
        i += end + 1;
        continue;
      }
    }

    // Markdown link [label](url)
    if (rest[0] === "[") {
      const m = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/.exec(rest);
      if (m) {
        const href = safeHref(m[2]);
        if (href) {
          tokens.push({ type: "link", label: m[1], href });
          i += m[0].length;
          continue;
        }
      }
    }

    // Paired formatting tokens
    const rules: [string, "bold" | "underline" | "strike" | "highlight" | "italic"][] = [
      ["**", "bold"],
      ["__", "underline"],
      ["~~", "strike"],
      ["==", "highlight"],
      ["*", "italic"],
    ];
    let matched = false;
    for (const [marker, type] of rules) {
      if (rest.startsWith(marker)) {
        // Avoid matching single * when surrounded by spaces (e.g. "2 * 3")
        const next = rest[marker.length];
        if (!next || next === " ") continue;
        const end = rest.indexOf(marker, marker.length);
        if (end > marker.length && rest[end - 1] !== " ") {
          const inner = rest.slice(marker.length, end);
          // For single *, don't accidentally swallow **
          if (marker === "*" && inner.startsWith("*")) continue;
          tokens.push({ type, children: parseInline(inner, depth + 1) });
          i += end + marker.length;
          matched = true;
          break;
        }
      }
    }
    if (matched) continue;

    // Bare URL auto-link
    if (rest.startsWith("http://") || rest.startsWith("https://")) {
      const m = /^https?:\/\/[^\s<>()]+/.exec(rest);
      if (m) {
        const cleaned = m[0].replace(/[.,;:!?)]+$/, "");
        const href = safeHref(cleaned);
        if (href) {
          tokens.push({ type: "link", label: cleaned, href });
          i += cleaned.length;
          continue;
        }
      }
    }

    pushText(rest[0]);
    i += 1;
  }
  return tokens;
}

export function parseBlocks(text: string): BlockNode[] {
  if (!text) return [];
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const line = raw.trim();

    if (!line) {
      i++;
      continue;
    }

    // Fenced code block ```
    if (line.startsWith("```")) {
      const lang = line.slice(3).trim().slice(0, 24);
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        buf.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: "codeblock", lang, value: buf.join("\n") });
      continue;
    }

    // Horizontal rule --- or ***
    if (/^(?:---|\*\*\*|___)$/.test(line)) {
      blocks.push({ type: "divider" });
      i++;
      continue;
    }

    // Inline media block: ![alt](chronos-photo|gif|video:<uuid> or https://...)
    const mediaBlock = parseInlineMediaLine(line);
    if (mediaBlock) {
      blocks.push({ type: "media", ...mediaBlock });
      i++;
      continue;
    }

    // Heading #, ##, ###
    const hm = /^(#{1,3})\s+(.+)$/.exec(line);
    if (hm) {
      blocks.push({
        type: "heading",
        level: hm[1].length as 1 | 2 | 3,
        children: parseInline(hm[2]),
      });
      i++;
      continue;
    }

    // Blockquote >
    if (/^>\s?/.test(line)) {
      const qLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({
        type: "quote",
        children: parseInline(qLines.join("\n")),
      });
      continue;
    }

    // Checklist - [ ] / - [x]
    if (/^[-*]\s+\[[ xX]\]\s*/.test(line)) {
      const items: {
        lineIndex: number;
        checked: boolean;
        children: InlineToken[];
      }[] = [];
      while (i < lines.length && /^[-*]\s+\[[ xX]\]\s*/.test(lines[i].trim())) {
        const cm = /^[-*]\s+\[([ xX])\]\s*(.*)$/.exec(lines[i].trim())!;
        items.push({
          lineIndex: i,
          checked: cm[1].toLowerCase() === "x",
          children: parseInline(cm[2]),
        });
        i++;
      }
      blocks.push({ type: "checklist", items });
      continue;
    }

    // Bullet list - or •
    if (/^[-*•]\s+/.test(line)) {
      const items: InlineToken[][] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(parseInline(lines[i].trim().replace(/^[-*•]\s+/, "")));
        i++;
      }
      blocks.push({ type: "bullet", items });
      continue;
    }

    // Numbered list 1.
    if (/^\d+\.\s+/.test(line)) {
      const items: InlineToken[][] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(parseInline(lines[i].trim().replace(/^\d+\.\s+/, "")));
        i++;
      }
      blocks.push({ type: "numbered", items });
      continue;
    }

    // Paragraph (consecutive plain lines)
    const pLines: InlineToken[][] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !lines[i].trim().startsWith("```") &&
      !/^(?:---|\*\*\*|___)$/.test(lines[i].trim()) &&
      !parseInlineMediaLine(lines[i].trim()) &&
      !/^#{1,3}\s+/.test(lines[i].trim()) &&
      !/^>\s?/.test(lines[i].trim()) &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      pLines.push(parseInline(lines[i]));
      i++;
    }
    blocks.push({ type: "paragraph", lines: pLines });
  }

  return blocks;
}

export function toggleChecklistLine(text: string, lineIndex: number): string {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  if (lineIndex < 0 || lineIndex >= lines.length) return text;
  const line = lines[lineIndex];
  if (/^(\s*[-*]\s+)\[ \]/.test(line)) {
    lines[lineIndex] = line.replace(/^(\s*[-*]\s+)\[ \]/, "$1[x]");
  } else if (/^(\s*[-*]\s+)\[[xX]\]/.test(line)) {
    lines[lineIndex] = line.replace(/^(\s*[-*]\s+)\[[xX]\]/, "$1[ ]");
  }
  return lines.join("\n");
}

export function stripRichText(text: string): string {
  if (!text) return "";
  return text
    .replace(/\r\n/g, "\n")
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/```[a-zA-Z0-9_-]*\n?|\n?```/g, ""))
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1")
    .replace(/^#{1,3}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/^[-*]\s+\[[ xX]\]\s*/gm, "")
    .replace(/^[-*•]\s+/gm, "")
    .replace(/^\d+\.\s+/gm, "")
    .replace(/^(?:---|\*\*\*|___)$/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/~~(.+?)~~/g, "$1")
    .replace(/==(.+?)==/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/\n{2,}/g, "\n")
    .trim();
}
