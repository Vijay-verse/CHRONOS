import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { randomUUID, randomBytes } from "node:crypto";
const url = process.env.CHRONOS_TEST_URL;
if (!url || process.env.CHRONOS_TEST_WRITES !== "1")
  throw Error("Set the URL and enable disposable account tests.");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
const username = "ui_" + randomUUID().replaceAll("-", "").slice(0, 18);
const password = randomBytes(24).toString("base64url");
async function start(width) {
  const page = await browser.newPage({ viewport: { width, height: 940 } });
  page.setDefaultTimeout(15000);
  await page.goto(url, { waitUntil: "networkidle" });
  return page;
}
const button = (page, name) => page.getByRole("button", { name, exact: true });
const fill = async (page) => {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Username").fill(username);
  await dialog.locator('input[name="password"]').fill(password);
};
const cleanup = async (page) => {
  await page.context().setOffline(false);
  if (await page.getByRole("dialog").isVisible())
    await page.reload({ waitUntil: "networkidle" });
  await button(page, "Settings").click();
  await button(page, "Delete my universe…").click();
  await page.getByLabel("Current password").fill(password);
  await page.getByLabel("Type DELETE MY UNIVERSE").fill("DELETE MY UNIVERSE");
  await button(page, "Permanently delete account").click();
  await button(page, "Enter your universe").waitFor();
};
let desktop;
try {
  desktop = await start(1440);
  await button(desktop, "Enter your universe").click();
  await fill(desktop);
  await button(desktop.getByRole("dialog"), "Create account").click();
  await button(desktop, "I’ve saved my key").click();
  await desktop.getByText("Your first entry starts here.").waitFor();
  await button(desktop, "Capture").click();
  const dialog = desktop.getByRole("dialog");
  await dialog.getByLabel("Title").fill("A saved observation");
  await dialog
    .getByRole("textbox", { name: "Entry", exact: true })
    .fill("One day of study");
  await button(dialog, "Atlas").click();
  await button(dialog, "Mirror").click();
  await button(dialog, "Save capture").click();
  await desktop.getByText("A saved observation").first().waitFor();
  await desktop.reload({ waitUntil: "networkidle" });
  await desktop.getByText("A saved observation").first().waitFor();
  const phone = await start(390);
  await button(phone, "Sign in").click();
  await fill(phone);
  await button(phone.getByRole("dialog"), "Sign in").click();
  await phone.getByText("A saved observation").first().waitFor();
  await button(phone, "Open navigation").click();
  await phone
    .locator("aside")
    .getByRole("button", { name: "Mirror", exact: true })
    .click();
  await phone.getByText("A saved observation").first().click();
  const mobileEditor = phone.getByRole("dialog");
  await mobileEditor
    .getByRole("textbox", { name: "Title", exact: true })
    .fill("An edit from the second session");
  await button(mobileEditor, "Save changes").click();
  await phone.getByText("An edit from the second session").first().waitFor();
  await desktop
    .locator("aside")
    .getByRole("button", { name: "Atlas", exact: true })
    .click();
  await desktop.getByText("An edit from the second session").first().waitFor();
  assert.equal(
    await phone.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await desktop.context().setOffline(true);
  await desktop.getByText(/Offline · encrypted drafts available/).waitFor();
  await button(desktop, "Capture").click();
  const draftTitle = "Encrypted astronomy observation";
  await dialog
    .getByRole("textbox", { name: "Title", exact: true })
    .fill(draftTitle);
  await button(dialog, "Offline draft").click();
  const draftPassword = randomBytes(24).toString("hex");
  await dialog.getByLabel("Draft passphrase").fill(draftPassword);
  await button(dialog, "Save encrypted draft").click();
  await dialog.waitFor({ state: "hidden" });
  const protectedDraft = await desktop.evaluate(async (phrase) => {
    const database = await new Promise((resolve, reject) => {
      const req = indexedDB.open("chronos-drafts-v1", 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const stored = await new Promise((resolve, reject) => {
      const req = database.transaction("drafts").objectStore("drafts").getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    database.close();
    const bytes = stored[0];
    return (
      bytes instanceof Uint8Array &&
      bytes.length > 48 &&
      !new TextDecoder().decode(bytes).includes(phrase)
    );
  }, draftTitle);
  assert.ok(protectedDraft);
  await desktop.context().setOffline(false);
  await desktop
    .locator("aside")
    .getByRole("button", { name: "Inbox", exact: true })
    .click();
  await button(desktop, "Unlock draft 1").click();
  await dialog.getByLabel("Draft passphrase").fill(draftPassword);
  await button(dialog, "Unlock and review").click();
  await button(dialog, "Save capture").click();
  await dialog.waitFor({ state: "hidden" });
  await button(desktop, "Unlock draft 1").waitFor({ state: "hidden" });
  await phone.reload({ waitUntil: "networkidle" });
  await phone.getByText(draftTitle, { exact: true }).first().waitFor();
  console.log(
    "Verified offline encrypted draft and manual sync to a second browser.",
  );
  console.log(
    "Verified browser signup, refresh persistence, two independent browser sessions and cross-module editing.",
  );
} finally {
  try {
    if (desktop && (await button(desktop, "Settings").isVisible()))
      await cleanup(desktop);
  } finally {
    await browser.close();
  }
}
