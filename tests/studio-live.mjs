import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import sharp from "sharp";
if (process.env.CHRONOS_TEST_WRITES !== "1")
  throw Error("Enable isolated tests explicitly.");
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-p", "3102"],
  { stdio: ["ignore", "ignore", "inherit"] },
);
const origin = "http://localhost:3102";
const settings = {
  palette: "ocean",
  accent: "#f95772",
  heading: "Classic",
  size: 105,
  density: "Compact",
  corners: 12,
  columns: 3,
  layout: "List",
  sort: "Newest",
  cover: "Mist",
  photo: "",
  intensity: 70,
  focus: 70,
  title: "My space",
  subtitle: "Test",
  stars: false,
  motion: true,
  collapsed: true,
  quote: true,
  tools: true,
  preview: false,
  landing: "Journal",
};
function testUser() {
  const credentials = {
    username: "side_" + randomBytes(10).toString("hex"),
    password: randomBytes(20).toString("hex"),
  };
  let owner = "",
    cookie = "";
  function req(
    path,
    method = "GET",
    body,
    type = "application/json",
    extra = {},
  ) {
    return fetch(origin + path, {
      method,
      headers: {
        origin,
        "Content-Type": type,
        cookie,
        "X-Chronos-Account": owner,
        ...extra,
      },
      body,
    });
  }
  async function call(action, params = {}) {
    const res = await req(
      "/api/universe",
      "POST",
      JSON.stringify({ action, ...params }),
    );
    const data = await res.json();
    if (!res.ok) throw Error(action + " " + res.status + " " + data?.error);
    if (res.headers.has("set-cookie"))
      cookie = res.headers.get("set-cookie").split(";")[0];
    if (data?.user) owner = data.user.id;
    return data;
  }
  return {
    req,
    call,
    signup: () => call("signup", credentials),
    login: () => call("login", credentials),
    dispose: async () => {
      if (owner) {
        if (!cookie || cookie.endsWith("=")) await call("login", credentials);
        await call("deleteAccount", {
          password: credentials.password,
          confirmation: "DELETE MY UNIVERSE",
        });
      }
    },
  };
}
const a = testUser(),
  b = testUser();
try {
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch(origin)).ok) break;
    } catch {}
    await delay(250);
  }
  await a.signup();
  await b.signup();
  console.log("STUDIO disposable accounts ready");
  await a.call("appearance", { settings });
  await a.call("logout");
  await a.login();
  assert.deepEqual((await a.call("profile")).appearance, settings);
  assert.equal((await b.call("profile")).appearance, undefined);
  console.log("STUDIO personalized settings survived sign in");
  const pic = await sharp("public/album/lake.webp")
    .resize({ width: 160 })
    .jpeg()
    .toBuffer();
  const photo = await a.req("/api/pictures", "POST", pic, "image/jpeg");
  assert.ok(photo.ok, "photo upload " + photo.status);
  const photoId = (await photo.json()).id;
  const step = 3 * 1024 * 1024,
    file = Buffer.alloc(step + 5000, 1);
  file.write("RIFF");
  file.write("WAVE", 8);
  let id = "";
  for (let part = 0; part < 2; part++) {
    const res = await a.req(
      "/api/media?id=" + id + "&part=" + part + "&size=" + file.length,
      "POST",
      file.subarray(part * step, (part + 1) * step),
      "audio/wav",
    );
    if (!res.ok)
      throw Error("clip upload " + res.status + " " + (await res.json()).error);
    id = (await res.json()).id;
  }
  const url = "/api/media?id=" + id;
  const range = await a.req(url, "GET", undefined, undefined, {
    range: "bytes=" + (step - 4) + "-" + (step + 4),
  });
  assert.equal(range.status, 206);
  assert.equal((await range.arrayBuffer()).byteLength, 9);
  assert.equal((await b.req(url)).status, 404);
  assert.equal(
    (await (await a.req(url)).arrayBuffer()).byteLength,
    file.length,
  );
  const clip = Buffer.alloc(512);
  clip.write("ftyp", 4);
  const video = await a.req(
    "/api/media?part=0&size=512",
    "POST",
    clip,
    "video/mp4",
  );
  assert.equal(video.status, 200);
  const videoId = (await video.json()).id;
  const vid = await a.req("/api/media?id=" + videoId);
  assert.equal(vid.headers.get("Content-Type"), "video/mp4");
  await vid.arrayBuffer();
  console.log("STUDIO photo, audio, video, seeking and isolation verified");
  for (const kind of ["Journal", "Quote", "Goal", "Note"]) {
    const input = {
      id: randomUUID(),
      kind,
      title: kind,
      content: "QA studio",
      original: "QA studio",
      source: "",
      tags: [],
      details:
        kind === "Quote"
          ? {
              Media: id,
              MediaType: "Music",
              Pictures: photoId,
              Motivation: "yes",
            }
          : { Progress: "60" },
      archived: false,
      ai_allowed: false,
      modules: [],
      revision: 0,
      event_date: "2026-12-05",
    };
    const saved = await a.call("save", { record: input });
    assert.equal(saved.kind, kind);
  }
  const rows = await a.call("search", {
    filter: { archived: false },
    limit: 120,
    offset: 0,
  });
  assert.equal(rows.length, 4);
  assert.equal(
    (
      await b.call("search", {
        filter: { archived: false },
        limit: 120,
        offset: 0,
      })
    ).length,
    0,
  );
  assert.equal((await a.req(url, "DELETE")).status, 409);
  const quote = rows.find((x) => x.kind === "Quote");
  await a.call("remove", { id: quote.id, revision: quote.revision });
  assert.equal((await a.req(url, "DELETE")).status, 200);
  console.log("STUDIO items, search and media cleanup verified");
} finally {
  try {
    await Promise.all([a.dispose(), b.dispose()]);
    console.log("STUDIO test accounts removed");
  } finally {
    server.kill("SIGTERM");
  }
}
