import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const url = process.env.CHRONOS_TEST_URL;
if (!url)
  throw Error("Set CHRONOS_TEST_URL to the deployment or running application.");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      deviceScaleFactor: 1,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: /The Universe of You/i }).waitFor();
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    );
    await page
      .getByRole("button", { name: "Explore demo", exact: true })
      .last()
      .click();
    await page.getByRole("heading", { name: "Your constellation" }).waitFor();
    const nav = async (name) => {
      if (width < 700)
        await page.getByRole("button", { name: "Open navigation" }).click();
      await page
        .locator("aside")
        .getByRole("button", { name, exact: true })
        .click();
    };
    await page.getByRole("button", { name: "Capture", exact: true }).click();
    let dialog = page.getByRole("dialog");
    await dialog
      .getByLabel("Title", { exact: true })
      .fill("A shared learning record");
    await dialog
      .getByRole("textbox", { name: "Entry", exact: true })
      .fill("I studied systems and practiced for two hours.");
    await dialog.getByRole("button", { name: "Suggest modules" }).click();
    await dialog.getByRole("button", { name: "Atlas", exact: true }).click();
    await dialog.getByRole("button", { name: "Ascend", exact: true }).click();
    await dialog.getByRole("button", { name: /Minutes · 120/ }).click();
    await dialog.getByRole("button", { name: "Details", exact: true }).click();
    assert.equal(
      await dialog.getByLabel("Minutes", { exact: true }).inputValue(),
      "120",
    );
    await dialog.getByRole("button", { name: "Save capture" }).click();
    await dialog.waitFor({ state: "hidden" });
    await nav("Atlas");
    await page
      .getByRole("button", { name: /A shared learning record/ })
      .click();
    dialog = page.getByRole("dialog");
    await dialog
      .getByRole("textbox", { name: "Entry", exact: true })
      .fill("Revisited the original explanation.");
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await nav("Ascend");
    await page
      .getByRole("button", { name: /A shared learning record/ })
      .click();
    dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "History", exact: true }).click();
    await dialog
      .getByText("I studied systems and practiced for two hours.", {
        exact: true,
      })
      .first()
      .waitFor();
    await dialog
      .getByRole("button", { name: "Connections", exact: true })
      .click();
    await dialog
      .getByRole("combobox", { name: "Connect to", exact: true })
      .selectOption({ label: "Thinking in systems" });
    await dialog.getByRole("button", { name: "Add connection" }).click();
    await dialog.getByText(/Connection saved/).waitFor();
    await dialog.getByRole("button", { name: "Close dialog" }).click();
    await nav("Timeline");
    await page.getByRole("button", { name: "Today", exact: true }).click();
    await page.getByRole("button", { name: "Filters", exact: true }).click();
    await page
      .getByRole("combobox", { name: "Module", exact: true })
      .selectOption("Ascend");
    await page
      .getByRole("combobox", { name: "Record type", exact: true })
      .selectOption("Note");
    await page
      .getByRole("button", { name: /A shared learning record/ })
      .waitFor();
    await nav("Compass");
    await page.getByRole("button", { name: "Board", exact: true }).click();
    const status = page.getByLabel("Status for Build a field journal");
    await status.selectOption("Complete");
    await page
      .locator(".board section")
      .filter({ hasText: "Complete" })
      .last()
      .getByText("Build a field journal")
      .waitFor();
    await nav("Nexus");
    await page.getByRole("heading", { name: "Stored connections" }).waitFor();
    await page.getByRole("button", { name: "Zoom graph in" }).click();
    await nav("Oracle");
    await page.getByLabel("Question for Oracle").fill("observatory");
    await page.getByRole("button", { name: "Find sources" }).click();
    await page
      .getByRole("button", { name: /An evening at the observatory/ })
      .waitFor();
    await nav("Observatory");
    await page.getByRole("button", { name: "Lifetime" }).click();
    await page.getByRole("heading", { name: "Activity over time" }).waitFor();
    await nav("Vault");
    await page
      .getByLabel("Vault passphrase")
      .fill("testing vault in demo only");
    await page.getByRole("button", { name: "Open vault" }).click();
    await page.locator("input[type=file][required]").setInputFiles({
      name: "test.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("vault test"),
    });
    await page.getByRole("button", { name: "Encrypt and upload" }).click();
    await page.getByText("File encrypted and saved.").waitFor();
    await page.getByRole("button", { name: "Preview test.txt" }).click();
    await page.getByRole("dialog").getByText("vault test").waitFor();
    await page.getByRole("button", { name: "Close dialog" }).click();
    const encrypted = page.waitForEvent("download");
    await page.getByRole("button", { name: "Ciphertext" }).click();
    const path = await (await encrypted).path();
    const { readFile } = await import("node:fs/promises");
    const recovered = page.waitForEvent("download");
    await page.getByText("Recover a .chr backup").click();
    await page.getByLabel("Encrypted backup file").setInputFiles({
      name: "test.txt.chr",
      mimeType: "application/octet-stream",
      buffer: await readFile(path),
    });
    const restored = await recovered;
    assert.equal(restored.suggestedFilename(), "test.txt");
    assert.equal(await readFile(await restored.path(), "utf8"), "vault test");
    const get = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download test.txt" }).click();
    assert.equal((await get).suggestedFilename(), "test.txt");
    await page.getByRole("button", { name: "Lock vault" }).click();
    await nav("Settings");
    await page.getByLabel("Display name").fill("Night reader");
    await page.getByLabel("Appearance").selectOption("light");
    await page.getByRole("button", { name: "Save preferences" }).click();
    await page.getByText("Preferences saved.").waitFor();
    assert(
      await page
        .locator(".workspace")
        .evaluate((el) => el.classList.contains("light")),
    );
    const backup = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export records" }).click();
    assert.equal((await backup).suggestedFilename(), "chronos-backup.json");
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.deepEqual(errors, []);
    console.log(
      "Passed landing, layout, cross-module capture, history, graph, Oracle retrieval, reports, encrypted vault and export at " +
        width +
        " px.",
    );
    await page.close();
  }
} finally {
  await browser.close();
}
