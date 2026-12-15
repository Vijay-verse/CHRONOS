import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
const target = process.env.CHRONOS_TEST_URL;
if (!target || process.env.CHRONOS_TEST_WRITES !== "1")
  throw Error(
    "Set CHRONOS_TEST_URL and CHRONOS_TEST_WRITES=1 to test isolated accounts.",
  );
const origin = new URL(target).origin;
const secret = () => randomBytes(24).toString("base64url");
function identity() {
  const username = "check_" + randomUUID().replaceAll("-", "").slice(0, 22);
  let password = secret(),
    cookie = "",
    account = "",
    recovery = "";
  async function send(action, params = {}, expected = 200) {
    console.log("Testing", action);
    const res = await fetch(origin + "/api/universe", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: origin,
        "X-Chronos-Account": account,
        cookie,
      },
      body: JSON.stringify({ ...params, action }),
    });
    if (res.status !== expected) {
      const info = await res.json().catch(() => ({}));
      throw Error(
        action +
          " returned " +
          res.status +
          " instead of " +
          expected +
          ". " +
          (info.error || ""),
      );
    }
    if (action === "download" && res.ok)
      return Buffer.from(await res.arrayBuffer());
    const data = await res.json();
    if (res.headers.has("set-cookie")) {
      const c = res.headers.get("set-cookie");
      assert.match(c, /HttpOnly/i);
      assert.match(c, /Secure/i);
      cookie = c.split(";")[0];
    }
    if (data?.user) {
      account = data.user.id;
      recovery = data.recovery || recovery;
    }
    return data;
  }
  return {
    send,
    async create() {
      await send("signup", { username, password });
      assert.ok(recovery);
      assert.ok(account);
    },
    async relog() {
      await send("logout");
      await send("search", { filter: {}, offset: 0, limit: 20 }, 401);
      await send("login", { username, password });
    },
    async reset() {
      const previous = recovery;
      const next = secret();
      await send("recover", { username, recovery, password: next });
      password = next;
      assert.notEqual(previous, recovery);
      await send(
        "recover",
        { username, recovery: previous, password: secret() },
        401,
      );
    },
    async dispose() {
      if (account) {
        if (!cookie.split("=")[1]) await send("login", { username, password });
        await send("deleteAccount", {
          password,
          confirmation: "DELETE MY UNIVERSE",
        });
        assert.equal(await send("session"), null);
        account = "";
      }
    },
  };
}
const a = identity(),
  b = identity();
const row = {
  id: randomUUID(),
  title: "Field notes",
  kind: "Memory",
  content: "A private journal entry",
  original: "A private journal entry",
  event_date: "2026-01-02",
  modules: ["Atlas", "Archive"],
  tags: ["fieldwork"],
  source: "",
  details: { Minutes: "25" },
  archived: false,
  revision: 0,
  ai_allowed: false,
};
const query = (filter = {}) => ({ filter, offset: 0, limit: 20 });
try {
  const badOrigin = await fetch(origin + "/api/universe", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://unrelated.invalid",
    },
    body: JSON.stringify({ action: "session" }),
  });
  assert.equal(badOrigin.status, 403);
  await a.create();
  await b.create();
  console.log("Created two isolated cloud accounts");
  assert.deepEqual(await a.send("search", query()), []);
  const captured = await a.send("save", { record: row });
  await a.relog();
  const loaded = await a.send(
    "search",
    query({ module: "Atlas", search: "field" }),
  );
  assert.equal(loaded[0].id, row.id);
  assert.deepEqual(await b.send("search", query()), []);
  assert.deepEqual(await b.send("history", { id: row.id }), []);
  await b.send("remove", { id: row.id, revision: 1 }, 409);
  const updated = await a.send("save", {
    record: {
      ...captured,
      title: "Updated field notes",
      original: "Overwrite attempt",
    },
  });
  assert.equal(updated.original, row.original);
  assert.equal(updated.revision, 2);
  await a.send("save", { record: captured }, 409);
  assert.equal((await a.send("history", { id: row.id })).length, 1);
  assert.equal(
    (await a.send("report", { start_day: null, end_day: "2026-12-30" }))
      .minutes,
    25,
  );
  assert.equal(
    (await a.send("search", query({ module: "Archive" })))[0].title,
    updated.title,
  );
  assert.deepEqual(await a.send("search", query({ ai: true })), []);
  console.log(
    "Verified cloud persistence, isolation, history, stale-write handling, privacy and reporting",
  );
  const other = await a.send("save", {
    record: {
      ...row,
      id: randomUUID(),
      title: "Related thought",
      ai_allowed: true,
    },
  });
  const approved = await a.send(
    "search",
    query({ ai: true, search: "related OR private" }),
  );
  assert.deepEqual(
    approved.map((x) => x.id),
    [other.id],
  );
  assert.equal(
    (await a.send("search", query({ module: "Atlas", kind: "Book" }))).length,
    0,
  );
  const due = await a.send("save", {
    record: {
      ...row,
      id: randomUUID(),
      title: "Complete report",
      kind: "Task",
      modules: ["Compass"],
      details: { "Due date": "2026-06-07" },
    },
  });
  assert.equal(
    (await a.send("overview", { day: "2026-06-01" })).agenda[0].id,
    due.id,
  );
  assert.equal(
    (await a.send("overview", { day: "2026-04-01" })).agenda.length,
    0,
  );
  await a.send("remove", { id: due.id, revision: due.revision });
  await a.send("addEdge", {
    from_id: other.id,
    to_id: row.id,
    relation: "Supports",
  });
  const edges = await a.send("edges", { ids: [other.id, row.id] });
  assert.equal(edges.length, 1);
  const backup = {
    format: "chronos/1",
    entities: await a.send("export", { table: "entities", offset: 0 }),
    relationships: edges,
  };
  await a.send("remove", { id: row.id, revision: updated.revision });
  assert.deepEqual(await a.send("edges", { ids: [other.id, row.id] }), []);
  await a.send("restore", { backup });
  assert.equal((await a.send("edges", { ids: [other.id, row.id] })).length, 1);
  const { seal, unseal } = await import("../lib/crypto.mjs");
  const pass = secret(),
    plaintext = Buffer.from("A short private file");
  const ciphertext = Buffer.from(await seal(plaintext, pass));
  await a.send("upload", {
    label: "file.txt",
    folder: "Test",
    payload: ciphertext.toString("base64"),
  });
  const files = await a.send("files", { offset: 0 });
  assert.equal(files.length, 1);
  await b.send("download", { id: files[0].id }, 404);
  assert.deepEqual(
    Buffer.from(
      await unseal(await a.send("download", { id: files[0].id }), pass),
    ),
    plaintext,
  );
  await a.send("deleteFile", { id: files[0].id });
  assert.deepEqual(await a.send("files", { offset: 0 }), []);
  console.log(
    "Verified stored relationships, cascading deletion, restore and private file round trip",
  );
  await a.reset();
  await a.relog();
  assert.equal((await a.send("search", query())).length, 2);
  console.log("Verified recovery key rotation and password reset");
} finally {
  const results = await Promise.allSettled([a.dispose(), b.dispose()]);
  for (const result of results)
    if (result.status === "rejected") {
      console.error("Cleanup", result.reason.message);
      process.exitCode = 1;
    }
  if (!process.exitCode) console.log("Temporary test accounts removed");
}
