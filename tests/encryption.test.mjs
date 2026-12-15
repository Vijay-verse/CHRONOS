import { test } from "node:test";
import assert from "node:assert/strict";
import { seal, unseal } from "../lib/crypto.mjs";
test("vault and offline drafts use unique authenticated encryption", async () => {
  const plain = new TextEncoder().encode("Private test data"),
    pass = "a fairly long passphrase";
  const a = await seal(plain, pass),
    b = await seal(plain, pass);
  assert.notDeepEqual(a, b);
  assert.deepEqual(new Uint8Array(await unseal(a, pass)), plain);
  await assert.rejects(unseal(a, "a different passphrase"));
  a[a.length - 1] ^= 1;
  await assert.rejects(unseal(a, pass));
  await assert.rejects(seal(plain, "short"));
});
