import { test } from "node:test";
import assert from "node:assert/strict";
import {
  classifyDirectMediaUrl,
  extractLinks,
  formatMediaToken,
  parseBlocks,
  parseEditorDoc,
  parseInline,
  parseInlineMediaLine,
  safeHref,
  serializeEditorDoc,
  stripRichText,
  toggleChecklistLine,
} from "../lib/rich-text.ts";
import { parseLinkInstant } from "../lib/link-preview.ts";

test("parseInline handles bold, italic, underline, strike, highlight, code, and links", () => {
  const tokens = parseInline(
    "**bold** *italic* __under__ ~~strike~~ ==mark== `code` [Site](https://example.com) https://openai.com",
  );
  const types = tokens.map((t) => t.type);
  assert.ok(types.includes("bold"));
  assert.ok(types.includes("italic"));
  assert.ok(types.includes("underline"));
  assert.ok(types.includes("strike"));
  assert.ok(types.includes("highlight"));
  assert.ok(types.includes("code"));
  const links = tokens.filter((t) => t.type === "link");
  assert.equal(links.length, 2);
  assert.equal(links[0].href, "https://example.com/");
  assert.equal(links[1].href, "https://openai.com/");
});

test("safeHref blocks javascript and data protocols", () => {
  assert.equal(safeHref("javascript:alert(1)"), "");
  assert.equal(safeHref("data:text/html,<script>alert(1)</script>"), "");
  assert.equal(safeHref("https://chronos.app/test"), "https://chronos.app/test");
});

test("parseBlocks parses headings, checklists, bullets, numbered, quotes, dividers, and codeblocks", () => {
  const doc = [
    "## Plan",
    "- [ ] First",
    "- [x] Done",
    "- Bullet",
    "1. One",
    "> Wisdom",
    "---",
    "```js",
    "const x = 1;",
    "```",
  ].join("\n");
  const blocks = parseBlocks(doc);
  assert.deepEqual(
    blocks.map((b) => b.type),
    ["heading", "checklist", "bullet", "numbered", "quote", "divider", "codeblock"],
  );
  assert.equal(toggleChecklistLine(doc, 1).includes("- [x] First"), true);
  assert.equal(toggleChecklistLine(doc, 2).includes("- [ ] Done"), true);
});

test("stripRichText cleans formatting markers for card excerpts", () => {
  const clean = stripRichText("## **Hello** ==world== and [docs](https://example.com)");
  assert.equal(clean, "Hello world and docs");
});

test("extractLinks finds unique markdown and bare URLs", () => {
  const links = extractLinks(
    "Check [yt](https://youtu.be/dQw4w9WgXcQ) and https://youtu.be/dQw4w9WgXcQ plus https://example.com/pic.jpg",
  );
  assert.deepEqual(links, [
    "https://youtu.be/dQw4w9WgXcQ",
    "https://example.com/pic.jpg",
  ]);
});

test("parseLinkInstant classifies YouTube, Vimeo, Spotify, Apple Music, SoundCloud, images, video, audio, and generic links", () => {
  const yt = parseLinkInstant("https://youtu.be/dQw4w9WgXcQ");
  assert.equal(yt.kind, "video");
  assert.equal(yt.provider, "YouTube");
  assert.ok(yt.embedUrl.includes("youtube-nocookie.com/embed/dQw4w9WgXcQ"));

  const vimeo = parseLinkInstant("https://vimeo.com/123456789");
  assert.equal(vimeo.kind, "video");
  assert.equal(vimeo.provider, "Vimeo");

  const sp = parseLinkInstant("https://open.spotify.com/track/7H0ya83CMmgFcOhw0UB6ow");
  assert.equal(sp.kind, "music");
  assert.equal(sp.provider, "Spotify");
  assert.ok(sp.embedUrl.includes("open.spotify.com/embed/track/7H0ya83CMmgFcOhw0UB6ow"));

  const am = parseLinkInstant("https://music.apple.com/us/album/example/12345?i=67890");
  assert.equal(am.kind, "music");
  assert.equal(am.provider, "Apple Music");

  const sc = parseLinkInstant("https://soundcloud.com/artist/track");
  assert.equal(sc.kind, "music");
  assert.equal(sc.provider, "SoundCloud");

  const img = parseLinkInstant("https://example.com/photo.webp");
  assert.equal(img.kind, "photo");
  assert.equal(img.directMedia, "image");

  const vid = parseLinkInstant("https://example.com/clip.mp4");
  assert.equal(vid.kind, "video");
  assert.equal(vid.directMedia, "video");

  const aud = parseLinkInstant("https://example.com/song.mp3");
  assert.equal(aud.kind, "music");
  assert.equal(aud.directMedia, "audio");

  const web = parseLinkInstant("https://github.com/Vijay-verse/CHRONOS");
  assert.equal(web.kind, "link");
  assert.equal(web.domain, "github.com");

  assert.equal(parseLinkInstant("javascript:alert(1)"), null);
});

test("parseInlineMediaLine supports Chronos UUID refs and external image/GIF/video URLs safely", () => {
  const uid = "123e4567-e89b-12d3-a456-426614174000";
  assert.deepEqual(parseInlineMediaLine(`![Morning sky](chronos-photo:${uid})`), {
    kind: "image",
    alt: "Morning sky",
    src: `chronos-photo:${uid}`,
  });
  assert.deepEqual(parseInlineMediaLine(`![Dance](chronos-gif:${uid})`), {
    kind: "gif",
    alt: "Dance",
    src: `chronos-gif:${uid}`,
  });
  assert.deepEqual(parseInlineMediaLine(`![Demo](chronos-video:${uid})`), {
    kind: "video",
    alt: "Demo",
    src: `chronos-video:${uid}`,
  });
  assert.deepEqual(parseInlineMediaLine("![Funny](https://media.example.com/cat.gif?v=1)"), {
    kind: "gif",
    alt: "Funny",
    src: "https://media.example.com/cat.gif?v=1",
  });
  assert.deepEqual(parseInlineMediaLine("![](https://example.com/clip.mp4)"), {
    kind: "video",
    alt: "Video",
    src: "https://example.com/clip.mp4",
  });
  assert.deepEqual(parseInlineMediaLine("![Shot](https://example.com/photo.png)"), {
    kind: "image",
    alt: "Shot",
    src: "https://example.com/photo.png",
  });
  assert.equal(parseInlineMediaLine("![Bad](chronos-photo:not-a-uuid)"), null);
  assert.equal(parseInlineMediaLine("![Bad](javascript:alert(1))"), null);
  assert.equal(parseInlineMediaLine("regular text"), null);
});

test("classifyDirectMediaUrl detects direct media files and ignores regular web pages", () => {
  assert.equal(classifyDirectMediaUrl("https://example.com/anim.gif"), "gif");
  assert.equal(classifyDirectMediaUrl("https://example.com/pic.webp?size=lg"), "image");
  assert.equal(classifyDirectMediaUrl("https://example.com/movie.webm"), "video");
  assert.equal(classifyDirectMediaUrl("https://example.com/article"), null);
  assert.equal(classifyDirectMediaUrl("javascript:alert(1)"), null);
});

test("parseBlocks interleaves paragraphs and inline media, while extractLinks and stripRichText ignore media tokens", () => {
  const uid = "123e4567-e89b-12d3-a456-426614174000";
  const doc = [
    "Intro paragraph",
    `![Sketch](chronos-photo:${uid})`,
    "Middle text with https://example.com/page",
    "![Loop](https://cdn.example.com/loop.gif)",
    "Closing thought",
  ].join("\n");
  const blocks = parseBlocks(doc);
  assert.deepEqual(
    blocks.map((b) => b.type),
    ["paragraph", "media", "paragraph", "media", "paragraph"],
  );
  assert.equal(blocks[1].kind, "image");
  assert.equal(blocks[3].kind, "gif");
  assert.deepEqual(extractLinks(doc), ["https://example.com/page"]);
  assert.equal(
    stripRichText(doc),
    "Intro paragraph\nMiddle text with https://example.com/page\nClosing thought",
  );
});

test("parseEditorDoc and serializeEditorDoc round-trip visual blocks cleanly", () => {
  const uid = "c20fdcff-966c-48cc-9008-be6c2bd80f47";
  const doc = [
    "FORMAT:",
    "4:5 vertical poster",
    "",
    `![thumb-1920-518783](chronos-photo:${uid})`,
    "",
    "CORE IDEA:",
    "CHASE GREATNESS.",
  ].join("\n");

  const blocks = parseEditorDoc(doc);
  assert.deepEqual(
    blocks.map((b) => b.type),
    ["text", "media", "text"],
  );
  assert.equal(blocks[0].value, "FORMAT:\n4:5 vertical poster");
  assert.equal(blocks[1].kind, "image");
  assert.equal(blocks[1].src, `chronos-photo:${uid}`);
  assert.equal(blocks[2].value, "CORE IDEA:\nCHASE GREATNESS.");
  assert.equal(serializeEditorDoc(blocks), doc);

  // Leading media always leaves a trailing writable text block
  const leading = parseEditorDoc(`![Hero](chronos-gif:${uid})`);
  assert.deepEqual(
    leading.map((b) => b.type),
    ["media", "text"],
  );
  assert.equal(formatMediaToken("gif", "My [funny] gif", `chronos-gif:${uid}`), `![My funny gif](chronos-gif:${uid})`);

  // Code fences containing markdown image syntax stay as editable text
  const fenced = "```\n![raw](https://example.com/a.png)\n```";
  const fencedBlocks = parseEditorDoc(fenced);
  assert.equal(fencedBlocks.length, 1);
  assert.equal(fencedBlocks[0].type, "text");
});
