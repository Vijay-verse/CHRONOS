import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import sharp from "sharp";
if (process.env.CHRONOS_TEST_WRITES !== "1")
  throw Error("Enable disposable accounts explicitly.");
const origin = "http://localhost:3107";
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-p", "3107"],
  { stdio: "ignore" },
);
const credentials = {
  username: "queue_" + randomBytes(9).toString("hex"),
  password: randomBytes(18).toString("hex"),
};
let owner = "",
  cookie = "",
  browser;
async function call(action, values = {}) {
  const res = await fetch(origin + "/api/universe", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      origin,
      cookie,
      "X-Chronos-Account": owner,
    },
    body: JSON.stringify({ action, ...values }),
  });
  assert.equal(res.status, 200, action + " " + res.status);
  if (res.headers.has("set-cookie"))
    cookie = res.headers.get("set-cookie").split(";")[0];
  return res.json();
}
try {
  for (let i = 0; i < 50; i++) {
    if (
      await fetch(origin)
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await sleep(200);
  }
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  owner = (await call("signup", credentials)).user.id;
  await context.addCookies([
    {
      name: cookie.split("=")[0],
      value: cookie.split("=")[1],
      domain: "localhost",
      path: "/",
      secure: true,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  let saves = 0;
  page.on("request", (req) => {
    if (
      req.url().endsWith("/api/universe") &&
      req.postDataJSON()?.action === "save"
    )
      saves++;
  });
  await page.goto(origin + "/#notes");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page
    .getByText("My account", { exact: true })
    .first()
    .waitFor({ state: "attached" });
  await sleep(1400);
  await context.setOffline(true);
  await page.locator(".bar-right .action").first().click();
  if (!(await page.locator("dialog textarea").count())) {
    const option = page.getByRole("button", { name: "Note", exact: true });
    if (await option.count()) await option.first().click();
  }
  const dialog = page.locator("dialog").last();
  await dialog
    .locator('input:not([type]),input[type="text"]')
    .first()
    .fill("Offline travel log");
  await dialog.locator("textarea").first().fill("Written with no connection.");
  const jpg = await sharp("public/album/lake.webp")
    .resize(180)
    .jpeg()
    .toBuffer();
  await dialog
    .getByLabel("Attach photos")
    .setInputFiles({ name: "lake.jpg", mimeType: "image/jpeg", buffer: jpg });
  await dialog.locator("img").first().waitFor();
  const audio = Buffer.alloc(4000);
  audio.write("RIFF");
  audio.write("WAVE", 8);
  await dialog
    .getByLabel("Attach music")
    .setInputFiles({ name: "demo.wav", mimeType: "audio/wav", buffer: audio });
  await dialog.getByRole("button", { name: /^Save/ }).last().click();
  await page
    .getByText(/1 edit saved on this device/)
    .first()
    .waitFor();
  assert.equal(saves, 0);
  await page.reload();
  await page.getByText("Offline travel log", { exact: true }).first().waitFor();
  await page.waitForFunction(() =>
    [...document.images].some(
      (i) => i.src.startsWith("blob:") && i.naturalWidth > 0,
    ),
  );
  console.log("Offline note, image and audio persisted across reload");
  await context.setOffline(false);
  await page
    .locator('aside[aria-label="Sync status"]')
    .waitFor({ state: "hidden", timeout: 100000 });
  await page.getByText("Offline travel log", { exact: true }).first().waitFor();
  assert.equal(saves, 1);
  const rows = await call("search", {
    filter: { archived: false },
    limit: 120,
    offset: 0,
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, "Offline travel log");
  assert.equal(rows[0].revision, 1);
  for (const [service, id] of [
    ["pictures", rows[0].details.Pictures],
    ["media", rows[0].details.Media],
  ]) {
    assert.match(id, /^[a-f0-9-]{36}$/);
    const file = await fetch(origin + "/api/" + service + "?id=" + id, {
      headers: { cookie },
    });
    assert.equal(file.status, 200);
    const data = Buffer.from(await file.arrayBuffer());
    if (service === "media") assert.ok(data.equals(audio));
    else assert.equal((await sharp(data).metadata()).width, 180);
  }
  console.log(
    "One confirmed save, verified in Supabase with both attachments.",
  );
} finally {
  await browser?.close();
  try {
    if (owner) {
      await call("deleteAccount", {
        password: credentials.password,
        confirmation: "DELETE MY UNIVERSE",
      });
      console.log("Test account removed.");
    }
  } finally {
    server.kill("SIGTERM");
  }
}
