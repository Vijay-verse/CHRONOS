import { test } from "node:test";
import assert from "node:assert/strict";
import {
  extractLinks,
  parseBlocks,
  parseInline,
  safeHref,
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
