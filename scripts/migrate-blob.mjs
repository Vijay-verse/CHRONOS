// Run with Node 24 and --import ./tests/resolve.mjs. Never print paths,
// credentials, entry content, serialized accounts or object URLs.
import { list, get } from "@vercel/blob";
import { DatabaseSync } from "node:sqlite";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { snapshot, hydrate } from "../lib/snapshot.ts";
import { initialize } from "../lib/ledger.ts";
import * as remote from "../lib/supabase-store.ts";
const digest = (data) => createHash("sha256").update(data).digest("hex");
const mode = process.argv[2];
const copy = mode === "--copy";
const counts = { accounts: 0, entries: 0, versions: 0, files: 0, fileBytes: 0 };
let stage = "checking configuration";
function check(ok) {
  if (!ok) throw Error("Verification failed");
}
async function inventory() {
  const files = [];
  let cursor;
  do {
    const page = await list({ prefix: "chronos/v1/", cursor, limit: 500 });
    for (const { pathname, size, uploadedAt, etag } of page.blobs)
      files.push({ pathname, size, uploadedAt, etag });
    cursor = page.cursor;
  } while (cursor);
  return files.sort((a, b) => a.pathname.localeCompare(b.pathname));
}
async function load(paths) {
  const hash = createHash("sha256");
  for (const { pathname, size } of paths) {
    stage = "reading source bytes";
    const item = await get(pathname, { access: "private", useCache: false });
    check(item?.stream);
    const buf = Buffer.from(await new Response(item.stream).arrayBuffer());
    check(buf.length === size);
    hash.update(JSON.stringify([pathname, size, digest(buf)]));
    if (mode === "--fingerprint") continue;
    const match = /^chronos\/v1\/accounts\/([a-f0-9]{64})\.sqlite\.gz$/.exec(
      pathname,
    );
    if (match) {
      const key = match[1];
      stage = "checking legacy account";
      const db = new DatabaseSync(":memory:");
      let data;
      try {
        db.deserialize(gunzipSync(buf, { maxOutputLength: 48 * 1024 * 1024 }));
        check(
          db.prepare("pragma integrity_check").get().integrity_check === "ok",
        );
        check(db.prepare("pragma foreign_key_check").all().length === 0);
        data = snapshot(db);
        check(digest(data.state.account[0].username) === key);
      } finally {
        db.close();
      }
      stage = "reading target account";
      let saved = await remote.readAccount(key);
      if (!saved && copy) {
        stage = "creating account";
        await remote.writeAccount(key, data);
        saved = await remote.readAccount(key);
      }
      stage =
        "comparing complete account and entries (existing records are never overwritten)";
      check(
        saved &&
          isDeepStrictEqual(data, {
            state: saved.state,
            entries: saved.entries,
          }),
      );
      stage = "rebuilding search and validating account history";
      const restored = new DatabaseSync(":memory:");
      try {
        initialize(restored);
        hydrate(restored, saved);
        check(isDeepStrictEqual(data, snapshot(restored)));
        check(
          restored.prepare("select count(*) as n from terms").get().n ===
            Object.keys(saved.entries).length,
        );
      } finally {
        restored.close();
      }
      counts.accounts++;
      counts.entries += Object.keys(data.entries).length;
      counts.versions += data.state.versions.length;
    } else {
      stage = "checking private object";
      check(pathname.startsWith("chronos/v1/files/"));
      let dest = await remote.get(pathname);
      if (!dest && copy) {
        stage = "uploading private object";
        await remote.put(pathname, buf);
        dest = await remote.get(pathname);
      }
      stage = "verifying private file bytes";
      check(
        dest &&
          digest(buf) ===
            digest(Buffer.from(await new Response(dest.stream).arrayBuffer())),
      );
      counts.files++;
      counts.fileBytes += size;
    }
  }
  return hash.digest("hex");
}
try {
  check(["--fingerprint", "--copy", "--verify"].includes(mode));
  stage = "listing source";
  const start = await inventory();
  check(start.length > 0);
  const fingerprint = await load(start);
  stage = "checking for concurrent changes";
  check(isDeepStrictEqual(start, await inventory()));
  console.log(
    JSON.stringify({
      verified: mode === "--fingerprint" ? undefined : counts,
      fingerprint,
    }),
  );
} catch (e) {
  console.error(
    "Stopped while " + stage + ".",
    e.name,
    /^Storage [a-z]+ failed \(\d+\)$/.test(e.message) ? e.message : "",
  );
  process.exitCode = 1;
}
