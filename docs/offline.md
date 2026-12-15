# Saving offline

Sign in while connected and let Chronos finish loading once. In the main workspace you can then create and edit notes, journal entries, memories, favorites, goals, dates and quotes. Attach photos, music or a video as usual. A notice shows how many changes are still on your device.

Keep Chronos open or return to it after reconnecting. It checks the account, uploads pending attachments, then saves the entries to Supabase. A successful save clears that edit from the queue. You can also select **Sync now**. An expired session requires signing back in to the original account.

The same tab can reload while offline for up to 12 hours after a verified sign-in. You can see pending entries, including pending attachments. Previously synced entries may require a connection after a reload. Signing in, permanent deletion, changing account settings or appearance, the classic workspace and Vault operations require a connection.

## Keeping your work safe

The browser encrypts the offline queue in IndexedDB using a non-exportable device key. Someone with access to the same browser profile may still be able to read it. Signing out hides pending edits from the next account. Return to the original account in the same browser to resume. Clearing site data, browser storage eviction or ending a private session can remove unsynced changes.

If a different device edited the same entry, choose **Save as new copies** to preserve both versions. **Download pending edits** exports plaintext JSON or a ZIP containing the edits and any attachments still queued. Keep downloads private. Leave enough free storage on the device for queued files. The app cannot sync while the browser is closed.

## Tests

Use Node 24 and run `npm ci` and `npm run build`. Set CHROMIUM_PATH to a Chromium executable.

- `node --test tests/offline-idb.mjs` checks encryption, account isolation and conflicts.
- `node tests/offline-browser.mjs` exercises a simulated account on port 3106.
- `CHRONOS_TEST_WRITES=1 node tests/offline-supabase.mjs` uses a temporary account and a local production build on port 3107 backed by the configured Supabase project. It reloads offline, reconnects, checks the resulting row and downloads both attachments before deleting the account.
