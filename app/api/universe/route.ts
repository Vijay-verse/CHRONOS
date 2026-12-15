import { z } from "zod";
import { accountAction, authenticate, rateLimit } from "@/lib/private-store";
import { RequestError } from "@/lib/ledger";

export const runtime = "nodejs";
export const maxDuration = 30;
function json(value: unknown, status = 200) {
  const headers = {
    "Cache-Control": "private, no-store",
    "Content-Type": "application/json; charset=utf-8",
  };
  const encoded = new TextEncoder().encode(JSON.stringify(value));
  if (encoded.byteLength < 3_500_000)
    return new Response(encoded, { status, headers });
  // Stream larger history, export and search pages in bounded response chunks.
  let start = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      const end = Math.min(encoded.length, start + 64 * 1024);
      controller.enqueue(encoded.subarray(start, end));
      start = end;
      if (start >= encoded.length) controller.close();
    },
  });
  return new Response(stream, { status, headers });
}
export async function POST(req: Request) {
  if (
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  )
    return json({ error: "Use the configured account provider." }, 404);
  if (!process.env.CHRONOS_SUPABASE_URL || !process.env.CHRONOS_GATEWAY_KEY)
    return json({ error: "Private storage is unavailable." }, 503);
  if (
    req.headers.get("origin") !== new URL(req.url).origin ||
    req.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return json({ error: "Invalid request origin." }, 403);
  try {
    if (Number(req.headers.get("content-length")) > 4400000)
      return json({ error: "Request exceeds the upload limit." }, 413);
    const reqBody = z.record(z.string(), z.unknown()).parse(await req.json());
    const action = z.string().max(24).parse(reqBody.action);
    const ip =
      req.headers.get("x-vercel-forwarded-for") ||
      req.headers.get("x-real-ip") ||
      "local";
    if (["signup", "login", "recover"].includes(action)) {
      rateLimit("signin:" + ip, 18);
      return json(await authenticate(action, reqBody));
    }
    rateLimit("actions:" + ip, 240);
    if (action === "oracleSources")
      return json({ error: "Use the Oracle endpoint." }, 400);
    const result = await accountAction(
      action,
      reqBody,
      req.headers.get("x-chronos-account"),
    );
    return result instanceof Response ? result : json(result);
  } catch (e) {
    if (e instanceof RequestError) return json({ error: e.message }, e.status);
    if (e instanceof z.ZodError || e instanceof SyntaxError)
      return json({ error: "Check the submitted fields and try again." }, 400);
    if (e instanceof Error && e.message.includes("constraint failed"))
      return json(
        { error: "This record is missing or the link already exists." },
        409,
      );
    console.error(
      "Chronos storage request failed",
      e instanceof Error ? e.name : "unknown",
    );
    return json(
      {
        error:
          "The storage service could not complete that operation. Please retry.",
      },
      503,
    );
  }
}
