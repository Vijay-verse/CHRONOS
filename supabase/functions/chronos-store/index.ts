// Only the Chronos server calls this endpoint. No browser or user JWT grants access.
const url = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const pinned =
  Deno.env.get("CHRONOS_GATEWAY_HASH") ?? "__CHRONOS_GATEWAY_HASH__";
const uuid = "[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}";
const root = "^chronos/v1/files/" + uuid + "/";
const file = new RegExp(
  root +
    "(?:(?:pictures/)?" +
    uuid +
    "|media/" +
    uuid +
    "/(?:meta|[0-9]|1[0-3]))$",
);
const prefix = new RegExp(root + "(?:pictures/|media/(?:" + uuid + "/)?)?$");
const bucket = "/storage/v1/object/chronos-media";
const failure = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });

async function allowed(req: Request) {
  const key = /^Bearer ([a-f0-9]{64})$/.exec(
    req.headers.get("Authorization") ?? "",
  )?.[1];
  if (!key || !/^[a-f0-9]{64}$/.test(pinned)) return false;
  const hash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)),
  );
  let diff = 0;
  for (let i = 0; i < 32; i++)
    diff |= hash[i] ^ parseInt(pinned.slice(2 * i, 2 * i + 2), 16);
  return diff === 0;
}

async function forward(
  path: string,
  method: string,
  body?: BodyInit,
  type = "application/json",
) {
  const res = await fetch(url + path, {
    method,
    body,
    redirect: "error",
    headers: {
      apikey: serviceKey,
      Authorization: "Bearer " + serviceKey,
      "Content-Type": type,
      "x-upsert": "false",
    },
  });
  if (!res.ok) {
    const code = await res.json().catch(() => ({}));
    if (
      method === "GET" &&
      (res.status === 404 ||
        Number(code.statusCode) === 404 ||
        code.error === "not_found")
    )
      return failure(404);
    return failure(res.status === 409 || code.code === "PT409" ? 409 : 502);
  }
  if (path.startsWith("/storage/") && method !== "GET") {
    await res.body?.cancel();
    return failure(204);
  }
  return new Response(res.body, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type":
        method === "GET" ? "application/octet-stream" : "application/json",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST" || !(await allowed(req))) return failure(401);
    const op = new URL(req.url).searchParams.get("op");
    if (op === "upload" || op === "download") {
      const path = req.headers.get("x-chronos-path") ?? "";
      if (!file.test(path)) return failure(400);
      if (op === "download")
        return await forward(
          "/storage/v1/object/authenticated/chronos-media/" + path,
          "GET",
        );
      const bytes = await req.arrayBuffer();
      if (bytes.byteLength > 3 * 1024 * 1024) return failure(413);
      return await forward(
        bucket + "/" + path,
        "POST",
        bytes,
        path.includes("/pictures/") ? "image/jpeg" : "application/octet-stream",
      );
    }
    const data = await req.json();
    if (op === "remove") {
      const keys = data.keys;
      if (
        !Array.isArray(keys) ||
        !keys.length ||
        keys.length > 100 ||
        !keys.every((x) => typeof x === "string" && file.test(x))
      )
        return failure(400);
      return await forward(
        bucket,
        "DELETE",
        JSON.stringify({ prefixes: keys }),
      );
    }
    const rpc = (name: string, params: Record<string, unknown>) =>
      forward("/rest/v1/rpc/chronos_" + name, "POST", JSON.stringify(params));
    if (op === "list") {
      if (
        !prefix.test(data.prefix) ||
        !Number.isInteger(data.limit) ||
        data.limit < 1 ||
        data.limit > 1000
      )
        return failure(400);
      return await rpc("list_media", {
        p_prefix: data.prefix,
        p_cursor: data.cursor ?? "",
        p_limit: data.limit,
      });
    }
    if (typeof data.key !== "string" || !/^[a-f0-9]{64}$/.test(data.key))
      return failure(400);
    const args = { p_key: data.key, p_expected: data.revision ?? null };
    if (op === "read") return await rpc("read_account", { p_key: data.key });
    if (op === "write")
      return await rpc("write_account", {
        ...args,
        p_state: data.state,
        p_entries: data.entries,
      });
    if (op === "drop") return await rpc("delete_account", args);
    return failure(400);
  } catch {
    return failure(502);
  }
});
