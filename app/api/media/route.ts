import { get, put, list, del } from "@vercel/blob";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { accountAction, rateLimit } from "@/lib/private-store";
import { RequestError } from "@/lib/ledger";
export const runtime = "nodejs";
export const maxDuration = 60;
const partSize = 3 * 1024 * 1024;
const headers = {
  "Cache-Control": "private, no-store",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
};
const read = { access: "private", useCache: false } as const;
const write = {
  access: "private",
  addRandomSuffix: false,
  allowOverwrite: false,
  contentType: "application/octet-stream",
} as const;
const types = [
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/x-m4a",
  "audio/wav",
  "audio/x-wav",
  "audio/ogg",
  "audio/webm",
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/ogg",
] as const;
const schema = z.object({
  size: z
    .int()
    .min(16)
    .max(40 * 1024 * 1024),
  type: z.enum(types),
});
function validate(b: Buffer, type: string) {
  const head = b.subarray(0, 12).toString("latin1");
  if (/mpeg|mp3/.test(type))
    return head.startsWith("ID3") || (b[0] === 255 && (b[1] & 224) === 224);
  if (type.endsWith("webm"))
    return b.subarray(0, 4).toString("hex") === "1a45dfa3";
  if (type.endsWith("wav"))
    return head.startsWith("RIFF") && head.endsWith("WAVE");
  if (type.endsWith("ogg")) return head.startsWith("OggS");
  return head.slice(4, 8) === "ftyp";
}
function problem(e: unknown) {
  const [error, status] =
    e instanceof RequestError
      ? [e.message, e.status]
      : e instanceof z.ZodError
        ? ["Check the file type and size.", 400]
        : ["Media unavailable. Try again shortly.", 503];
  return Response.json({ error }, { status, headers });
}
async function auth(req: Request) {
  const u = (await accountAction("session", {}, null)) as { id: string } | null;
  if (!u) throw new RequestError("Please sign in again.", 401);
  if (
    req.method !== "GET" &&
    (req.headers.get("origin") !== new URL(req.url).origin ||
      req.headers.get("x-chronos-account") !== u.id)
  )
    throw new RequestError("Your account changed. Refresh this page.", 403);
  rateLimit("clip:" + u.id, 180);
  return {
    user: u.id,
    prefix: "chronos/v1/files/" + u.id + "/media/",
    q: new URL(req.url).searchParams,
  };
}
async function info(path: string) {
  const meta = await get(path + "meta", read);
  if (!meta?.stream) throw new RequestError("Media not found.", 404);
  return schema.parse(await new Response(meta.stream).json());
}
export async function POST(req: Request) {
  try {
    const { prefix, q } = await auth(req);
    const part = z.coerce.number().int().min(0).max(13).parse(q.get("part"));
    const id = part === 0 ? randomUUID() : z.uuid().parse(q.get("id"));
    const path = prefix + id + "/";
    const { size, type } = schema.parse({
      size: Number(q.get("size")),
      type: req.headers.get("content-type")?.split(";")[0],
    });
    const expected = Math.min(partSize, size - partSize * part);
    if (expected <= 0 || Number(req.headers.get("content-length")) > expected)
      throw new RequestError("Invalid media segment.");
    const data = Buffer.from(await req.arrayBuffer());
    if (data.length !== expected)
      throw new RequestError("The upload was interrupted.");
    if (part === 0) {
      if (!validate(data, type))
        throw new RequestError(
          "Choose a valid MP3, M4A, WAV, Ogg, MP4, MOV or WebM file.",
        );
      let used = 0,
        cursor: string | undefined;
      do {
        const result = await list({ prefix, limit: 1000, cursor });
        for (const x of result.blobs) used += x.size;
        cursor = result.cursor;
      } while (cursor);
      if (used + size > 256 * 1024 * 1024)
        throw new RequestError(
          "Your 256 MB media storage is full. Remove an old clip to make room.",
          413,
        );
      await put(path + "meta", JSON.stringify({ size, type }), write);
    } else {
      const meta = await info(path);
      if (meta.type !== type || meta.size !== size)
        throw new RequestError("Invalid media segment.");
    }
    try {
      await put(path + part, data, write);
    } catch (e) {
      if (part === 0) await del(path + "meta");
      throw e;
    }
    return Response.json({ id }, { headers });
  } catch (e) {
    return problem(e);
  }
}
export async function GET(req: Request) {
  try {
    const { prefix, q } = await auth(req);
    const path = prefix + z.uuid().parse(q.get("id")) + "/";
    const { size, type } = await info(path);
    const range = req.headers.get("range");
    const parts = range?.match(/^bytes=(\d*)-(\d*)$/);
    let start = 0,
      end = size - 1;
    if (range) {
      if (!parts || (!parts[1] && !parts[2]))
        return new Response(null, {
          status: 416,
          headers: { ...headers, "Content-Range": "bytes */" + size },
        });
      start = parts[1]
        ? Number(parts[1])
        : Math.max(0, size - Number(parts[2]));
      if (parts[1] && parts[2]) end = Math.min(end, Number(parts[2]));
      if (start > end)
        return new Response(null, {
          status: 416,
          headers: { ...headers, "Content-Range": "bytes */" + size },
        });
    }
    let n = Math.floor(start / partSize);
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        const offset = n * partSize;
        const chunk = await get(path + n, read);
        if (!chunk?.stream) throw new Error("File incomplete.");
        const data = new Uint8Array(
          await new Response(chunk.stream).arrayBuffer(),
        );
        controller.enqueue(
          data.subarray(Math.max(0, start - offset), end - offset + 1),
        );
        n++;
        if (n * partSize > end) controller.close();
      },
    });
    return new Response(stream, {
      status: range ? 206 : 200,
      headers: {
        ...headers,
        "Content-Type": type,
        "Content-Length": String(end - start + 1),
        "Accept-Ranges": "bytes",
        ...(range
          ? { "Content-Range": "bytes " + start + "-" + end + "/" + size }
          : {}),
      },
    });
  } catch (e) {
    return problem(e);
  }
}
export async function DELETE(req: Request) {
  try {
    const { prefix, q, user } = await auth(req),
      id = z.uuid().parse(q.get("id"));
    if (!(await accountAction("mediaUnused", { id }, user)))
      throw new RequestError("This clip is still in use.", 409);
    const result = await list({ prefix: prefix + id + "/", limit: 30 });
    if (result.blobs.length) await del(result.blobs.map((x) => x.url));
    return Response.json({ ok: true }, { headers });
  } catch (e) {
    return problem(e);
  }
}
