import type { Snapshot } from "./snapshot";

// Never use a NEXT_PUBLIC_ variable here. Only the gateway can access the
// tables and bucket. Server routes check the user's session and derive paths.
export class StoreConflict extends Error {}
async function request(op: string, data: unknown, path?: string) {
  const base = process.env.CHRONOS_SUPABASE_URL,
    key = process.env.CHRONOS_GATEWAY_KEY;
  if (!base || !key || new URL(base).protocol !== "https:")
    throw Error("Missing private storage configuration");
  const res = await fetch(
    new URL("/functions/v1/chronos-store?op=" + op, base),
    {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": path ? "application/octet-stream" : "application/json",
        ...(path ? { "x-chronos-path": path } : {}),
      },
      body: path ? (data as BodyInit | undefined) : JSON.stringify(data),
      signal: AbortSignal.timeout(24000),
    },
  );
  if (res.status === 409) throw new StoreConflict();
  if (!res.ok && !(op === "download" && res.status === 404))
    throw Error("Storage " + op + " failed (" + res.status + ")");
  return res;
}
export async function readAccount(
  key: string,
): Promise<(Snapshot & { revision: string }) | null> {
  return (await request("read", { key })).json();
}
export async function writeAccount(
  key: string,
  value: Snapshot,
  revision?: string,
): Promise<string> {
  const next = await (
    await request("write", { key, ...value, revision: revision ?? null })
  ).json();
  if (typeof next !== "string" || next.length !== 36)
    throw Error("Missing revision");
  return next;
}
export async function deleteAccount(key: string, revision: string) {
  if ((await (await request("drop", { key, revision })).json()) !== true)
    throw new StoreConflict();
}
export async function get(path: string) {
  const result = await request("download", undefined, path);
  if (result.status === 404) return null;
  if (!result.body) throw Error("Empty storage response");
  return { stream: result.body };
}
export async function put(path: string, bytes: Buffer | string) {
  await request("upload", bytes, path);
  return { url: path };
}
export async function del(paths: string | string[]) {
  await request("remove", { keys: Array.isArray(paths) ? paths : [paths] });
}
export async function list(options: {
  prefix: string;
  limit: number;
  cursor?: string;
}) {
  const items: { url: string; size: number }[] = await (
    await request("list", options)
  ).json();
  const hasMore = items.length > options.limit;
  const blobs = items.slice(0, options.limit);
  return { blobs, hasMore, cursor: hasMore ? blobs.at(-1)?.url : undefined };
}
