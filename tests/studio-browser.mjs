import { execFileSync } from "node:child_process";
import { unzipSync } from "fflate";
import { mkdirSync } from "node:fs";
mkdirSync("../qa", { recursive: true });
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const base = process.env.CHRONOS_TEST_URL || "http://localhost:3044/";
try {
  for (const w of [1366, 390]) {
    const p = await browser.newPage({
      viewport: { width: w, height: w === 390 ? 844 : 900 },
    });
    const errors = [],
      data = new Map(),
      clips = new Map(),
      posts = [];
    let settings;
    p.setDefaultTimeout(6500);
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route("**/api/universe", async (route) => {
      const b = route.request().postDataJSON();
      posts.push(b.action);
      let json = null;
      if (b.action === "session")
        json = { id: "test-account", username: "kai" };
      else if (b.action === "profile") json = { appearance: settings };
      else if (b.action === "appearance") {
        settings = b.settings;
        json = true;
      } else if (b.action === "save") {
        const e = {
          ...b.record,
          revision: b.record.revision + 1,
          created_at: new Date().toISOString(),
        };
        data.set(e.id, e);
        json = e;
      } else if (b.action === "search")
        json = [...data.values()].filter(
          (x) => x.archived === b.filter.archived,
        );
      else if (b.action === "export") {
        json = b.table === "entities" ? [...data.values()] : [];
      } else if (b.action === "remove") {
        data.delete(b.id);
        json = true;
      } else throw Error(b.action);
      await route.fulfill({ json });
    });
    const wav = Buffer.alloc(8044, 128);
    wav.write("RIFF");
    wav.writeUInt32LE(8036, 4);
    wav.write("WAVEfmt ", 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(8000, 24);
    wav.writeUInt32LE(8000, 28);
    wav.writeUInt16LE(1, 32);
    wav.writeUInt16LE(8, 34);
    wav.write("data", 36);
    wav.writeUInt32LE(8000, 40);
    const image = readFileSync("public/album/sky.webp");
    await p.route(/\/api\/(media|pictures)/, async (route) => {
      const req = route.request(),
        url = new URL(req.url()),
        id = url.searchParams.get("id") || randomUUID();
      if (req.method() === "POST") {
        clips.set(id, {
          body: req.postDataBuffer(),
          contentType: req.headers()["content-type"],
        });
        return route.fulfill({ json: { id } });
      }
      if (req.method() === "DELETE") {
        clips.delete(id);
        return route.fulfill({ json: true });
      }
      return route.fulfill(clips.get(id) || { status: 404 });
    });
    const btn = (name) => p.getByRole("button", { name, exact: true }).first(),
      click = async (n) => btn(n).click();
    const go = async (name) => {
      if (w < 920) await click("Open sidebar");
      await click(name);
    };
    const shot = async (name) => {
      await p.screenshot({ path: "../qa/" + name + w + ".png" });
    };
    await p.goto(base);
    await p.locator(".open-space").waitFor();
    try {
      await go("Quotes & motivation");
      await p.locator(".bar .fill").click();
      await p.getByLabel("Title", { exact: true }).fill("Nightfall");
      await p.getByLabel("Quote", { exact: true }).fill("Begin again.");
      await p.getByLabel("Author").fill("Kai");
      await p
        .getByLabel("Attach photos")
        .setInputFiles({
          name: "sky.webp",
          mimeType: "image/webp",
          buffer: image,
        });
      await btn("Remove photo 1").waitFor();
      await p
        .getByLabel("Attach music")
        .setInputFiles({
          name: "test.wav",
          mimeType: "audio/wav",
          buffer: wav,
        });
      await shot("editor");
      await click("Save entry");
      await click("Open Nightfall");
      await p.waitForFunction(
        () => document.querySelector(".reading audio")?.readyState >= 1,
      );
      await shot("reader");
      await click("Close dialog");
      await click("Music");
      await p.locator(".tile").waitFor();
      assert.equal(data.size, 1);
      assert.equal(clips.size, 2);
      const video = execFileSync("ffmpeg", [
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=c=purple:s=128x128:r=12:d=1",
        "-c:v",
        "libvpx",
        "-f",
        "webm",
        "pipe:1",
      ]);
      await click("Videos");
      await p.locator(".bar .fill").click();
      await p.getByLabel("Title", { exact: true }).fill("Moving image");
      await p
        .getByLabel("Attach video")
        .setInputFiles({
          name: "color.webm",
          mimeType: "video/webm",
          buffer: video,
        });
      await click("Save entry");
      await click("Open Moving image");
      await p.waitForFunction(
        () => document.querySelector(".reading video")?.readyState >= 1,
      );
      await click("Close dialog");
      await click("Videos");
      await btn("Open Moving image").waitFor();
      await go("Goals");
      await p.locator(".bar .fill").click();
      await p.getByLabel("Title", { exact: true }).fill("Read two books");
      await click("Add step");
      await p.getByLabel("Step 1", { exact: true }).fill("Book 1");
      await click("Add step");
      await p.getByLabel("Step 2", { exact: true }).fill("Book 2");
      await p.getByLabel("Complete step 1").check();
      await click("Save entry");
      await click("Open Read two books");
      await p.getByText(/50% complete/).waitFor();
      await click("Edit entry");
      await p.getByLabel("Complete step 2").check();
      await click("Save entry");
      await click("Completed");
      await btn("Open Read two books").waitFor();
      await go("Journal");
      await p.locator(".bar .fill").click();
      await p.getByLabel("Content").fill("I loved the view");
      await p.getByLabel("Mood").selectOption("Peaceful");
      await click("Save entry");
      await btn("Open I loved the view").waitFor();
      await go("Notes");
      await p.locator(".bar .fill").click();
      await p.getByLabel("Title", { exact: true }).fill("Letter");
      await click("Favorite");
      await click("Show in motivation");
      await click("Save entry");
      await btn("Open Letter").waitFor();
      await go("Favorite things");
      await click("Open Letter");
      await click("Edit entry");
      await p
        .locator("dialog")
        .getByRole("button", { name: "Archive", exact: true })
        .click();
      await p.locator("dialog").waitFor({ state: "detached" });
      await go("Archive");
      await click("Open Letter");
      await click("Edit entry");
      await click("Restore");
      await p.locator("dialog").waitFor({ state: "detached" });
      await go("Dashboard");
      await p.getByLabel("Search collection").fill("begin Kai");
      await btn("Open Nightfall").waitFor();
      assert.equal(await p.locator(".tile").count(), 1);
      await click("Clear search");
      await click("Customize appearance");
      await click("Lagoon");
      await click("Cover");
      await p.getByLabel("Dashboard title").fill("Dream atlas");
      await click("Mist");
      await click("Layout");
      await p.getByLabel("Open Chronos on").selectOption("Journal");
      await p.getByLabel("Default view").selectOption("List");
      await click("Save changes");
      await p.locator("h1").getByText("atlas").waitFor();
      await p.goto(base + "?again");
      await btn("Open I loved the view").waitFor();
      assert.equal(settings.title, "Dream atlas");
      assert.equal(settings.palette, "ocean");
      await shot("signed");
      await go("Account");
      await p.getByLabel("Include music and video files").check();
      const [download] = await Promise.all([
        p.waitForEvent("download"),
        click("Download collection"),
      ]);
      const entries = Object.keys(
        unzipSync(readFileSync(await download.path())),
      );
      assert.ok(entries.some((x) => x.endsWith(".wav")));
      assert.ok(entries.some((x) => x.endsWith(".webm")));
      assert.ok(entries.some((x) => x.endsWith(".jpg")));
      assert.deepEqual(errors, []);
      console.log(
        "STUDIO BROWSER PASS",
        w,
        data.size,
        clips.size,
        posts.length,
      );
    } catch (e) {
      console.log("ERROR", String(e).slice(0, 520), errors);
      await shot("fail");
      throw e;
    }
    await p.close();
  }
} finally {
  await browser.close();
}
