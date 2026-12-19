import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { parseLinkInstant, type LinkMeta } from "@/lib/link-preview";
import { rateLimit } from "@/lib/private-store";
import { RequestError } from "@/lib/ledger";

export const runtime = "nodejs";
export const maxDuration = 10;

const MAX_BYTES = 512 * 1024;
const TIMEOUT_MS = 4500;
const MAX_REDIRECTS = 3;

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255))
    return true;
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && parts[2] === 2) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function isPrivateIP(raw: string): boolean {
  const ip = raw.toLowerCase().trim();
  const ver = isIP(ip);
  if (ver === 4) return isPrivateIPv4(ip);
  if (ver === 6) {
    if (ip === "::" || ip === "::1") return true;
    // IPv4-mapped IPv6 (e.g., ::ffff:127.0.0.1)
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
    if (mapped) return isPrivateIPv4(mapped[1]);
    if (ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("fe8") || ip.startsWith("fe9") || ip.startsWith("fea") || ip.startsWith("feb") || ip.startsWith("ff"))
      return true;
    return false;
  }
  return true;
}

async function assertSafeUrl(raw: string): Promise<URL> {
  if (!raw || raw.length > 2000) throw new Error("Invalid URL");
  const u = new URL(raw);
  if (u.protocol !== "http:" && u.protocol !== "https:")
    throw new Error("Unsupported protocol");
  if (u.username || u.password) throw new Error("Credentials not allowed");
  const host = u.hostname.toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new Error("Blocked host");
  }
  if (isIP(host)) {
    if (isPrivateIP(host)) throw new Error("Blocked IP");
    return u;
  }
  const addrs = await lookup(host, { all: true, verbatim: true });
  if (!addrs.length || addrs.some((a) => isPrivateIP(a.address))) {
    throw new Error("Blocked address");
  }
  return u;
}

async function safeFetch(startUrl: string, accept: string): Promise<{ res: Response; finalUrl: string }> {
  let current = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const safe = await assertSafeUrl(current);
    const res = await fetch(safe.href, {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        "User-Agent": "ChronosLinkPreview/1.0 (+https://chronos-personal-universe.vercel.app)",
        Accept: accept,
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      await res.body?.cancel().catch(() => {});
      if (!loc || hop === MAX_REDIRECTS) throw new Error("Too many redirects");
      current = new URL(loc, safe.href).href;
      continue;
    }
    return { res, finalUrl: safe.href };
  }
  throw new Error("Redirect limit");
}

async function readLimitedText(res: Response): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) {
        chunks.push(value.subarray(0, value.byteLength - (total - MAX_BYTES)));
        await reader.cancel().catch(() => {});
        break;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(Math.min(total, MAX_BYTES));
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(merged);
}

function decodeEntities(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d{1,5});/g, (_, n) => {
      const code = Number(n);
      return code >= 32 && code <= 1114111 ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]{1,5});/gi, (_, h) => {
      const code = parseInt(h, 16);
      return code >= 32 && code <= 1114111 ? String.fromCodePoint(code) : "";
    })
    .replace(/\s+/g, " ")
    .trim();
}

function pickMeta(html: string, names: string[]): string {
  const metas = html.match(/<meta\b[^>]{1,600}>/gi) || [];
  for (const target of names) {
    const t = target.toLowerCase();
    for (const tag of metas) {
      const prop =
        /\b(?:property|name)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
      const key = (prop?.[1] || prop?.[2] || prop?.[3] || "").toLowerCase();
      if (key !== t) continue;
      const content =
        /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
      const val = content?.[1] ?? content?.[2] ?? "";
      if (val.trim()) return decodeEntities(val);
    }
  }
  return "";
}

function resolveImage(raw: string, base: string): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw, base);
    if (u.protocol === "https:" || u.protocol === "http:") return u.href;
  } catch {
    return undefined;
  }
  return undefined;
}

async function fetchOEmbed(base: LinkMeta): Promise<Partial<LinkMeta> | null> {
  const endpoint =
    base.provider === "YouTube" || base.provider === "YouTube Music"
      ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(base.url)}`
      : base.provider === "Vimeo"
        ? `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(base.url)}`
        : base.provider === "SoundCloud"
          ? `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(base.url)}`
          : null;
  if (!endpoint) return null;
  try {
    const res = await fetch(endpoint, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
    const out: Partial<LinkMeta> = {};
    if (typeof data.title === "string") out.title = data.title.slice(0, 180);
    if (typeof data.author_name === "string")
      out.description = data.author_name.slice(0, 180);
    if (typeof data.thumbnail_url === "string")
      out.image = resolveImage(data.thumbnail_url, endpoint);
    // Extract safe SoundCloud player URL if provided
    if (base.provider === "SoundCloud" && typeof data.html === "string") {
      const m = /src="(https:\/\/w\.soundcloud\.com\/player\/[^"]+)"/.exec(
        data.html,
      );
      if (m) {
        out.embedUrl = m[1];
        out.embedHeight = 166;
      }
    }
    return out;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const headers = {
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
  };
  try {
    const ip =
      req.headers.get("x-vercel-forwarded-for") ||
      req.headers.get("x-real-ip") ||
      "local";
    rateLimit("preview:" + ip, 90);

    const raw = new URL(req.url).searchParams.get("url") || "";
    const base = parseLinkInstant(raw);
    if (!base) return Response.json({ error: "Invalid link" }, { status: 400, headers });

    // Direct media links don't need server HTML scraping
    if (base.directMedia) return Response.json(base, { headers });

    // Try fast official oEmbed for video/audio providers first
    if (
      base.provider === "YouTube" ||
      base.provider === "YouTube Music" ||
      base.provider === "Vimeo" ||
      base.provider === "SoundCloud"
    ) {
      const oe = await fetchOEmbed(base);
      if (oe) {
        return Response.json(
          {
            ...base,
            title: oe.title || base.title,
            description: oe.description || base.description,
            image: oe.image || base.image,
            embedUrl: oe.embedUrl || base.embedUrl,
            embedHeight: oe.embedHeight || base.embedHeight,
          },
          { headers },
        );
      }
    }

    // Fetch webpage metadata safely
    try {
      const { res, finalUrl } = await safeFetch(
        base.url,
        "text/html,application/xhtml+xml,image/*;q=0.8",
      );
      const ct = (res.headers.get("content-type") || "").toLowerCase();
      if (ct.startsWith("image/")) {
        await res.body?.cancel().catch(() => {});
        return Response.json(
          { ...base, kind: "photo", directMedia: "image", image: finalUrl },
          { headers },
        );
      }
      if (ct.startsWith("video/")) {
        await res.body?.cancel().catch(() => {});
        return Response.json(
          { ...base, kind: "video", directMedia: "video", url: finalUrl },
          { headers },
        );
      }
      if (ct.startsWith("audio/")) {
        await res.body?.cancel().catch(() => {});
        return Response.json(
          { ...base, kind: "music", directMedia: "audio", url: finalUrl },
          { headers },
        );
      }
      if (!ct.includes("html")) {
        await res.body?.cancel().catch(() => {});
        return Response.json(base, { headers });
      }
      const html = await readLimitedText(res);
      const titleMatch = /<title[^>]*>([\s\S]{1,300}?)<\/title>/i.exec(html);
      const ogTitle =
        pickMeta(html, ["og:title", "twitter:title"]) ||
        (titleMatch ? decodeEntities(titleMatch[1].replace(/<[^>]+>/g, "")) : "");
      const ogDesc = pickMeta(html, [
        "og:description",
        "twitter:description",
        "description",
      ]);
      const ogImg = resolveImage(
        pickMeta(html, ["og:image:secure_url", "og:image", "twitter:image"]),
        finalUrl,
      );
      const ogSite = pickMeta(html, ["og:site_name"]);
      const ogType = pickMeta(html, ["og:type"]).toLowerCase();

      const resolvedKind =
        base.kind !== "link"
          ? base.kind
          : ogType.includes("video")
            ? "video"
            : ogType.includes("music") || ogType.includes("audio")
              ? "music"
              : ogType.includes("article")
                ? "article"
                : "link";

      const meta: LinkMeta = {
        ...base,
        kind: resolvedKind,
        title: ogTitle.slice(0, 180) || base.title || base.domain,
        description: ogDesc.slice(0, 260) || base.description,
        image: ogImg || base.image,
        siteName: ogSite.slice(0, 60) || base.siteName || base.domain,
      };
      return Response.json(meta, { headers });
    } catch {
      return Response.json(base, { headers });
    }
  } catch (e) {
    if (e instanceof RequestError)
      return Response.json({ error: e.message }, { status: e.status, headers });
    return Response.json({ error: "Preview unavailable" }, { status: 500, headers });
  }
}
