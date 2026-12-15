# Saving text offline

Open Chronos and sign in while connected. Let the page load completely before disconnecting. You can then save text entries from the main workspace. A notice shows how many changes are on this device. If you reload the same tab while disconnected, it can show pending entries for up to 12 hours after you were signed in. There is no offline sign-in.

Keep the page open or return to Chronos after reconnecting. The queue checks the signed-in account and sends changes to the usual server endpoint. It removes each item only after the server acknowledges that record. Repeated edits keep the original version number. On a conflict, download the pending edits or choose **Save as new copies** to avoid overwriting the other version. A download is a plain JSON file. Store it somewhere private.

The browser holds queued entries in IndexedDB, encrypted using a non-exportable device key. This doesn't protect against someone with access to the same browser profile. Signing out hides pending edits from the next account. Use the original account on the same device to resume. Clearing site data, browser eviction or ending a private session can remove edits that haven't reached the server.

The offline queue covers text entries such as notes, journal entries, goals and quotes. Media uploads, account changes, downloads, deletions and the classic interface still require a connection. The service worker caches the public app shell and static files. It does not cache private API responses.

## Tests

Use Node 24. Run `npm test` for the queue's merge and revision rules. To run the integration checks, build the app, install `fake-indexeddb@6.2.4` and `@sparticuz/chromium@141.0.0` as temporary test dependencies and run `node --test tests/offline-idb.mjs` and `node tests/offline-browser.mjs`. Set `CHROMIUM_PATH` to use an installed Chromium browser. The browser test uses a simulated account and a server on port 3106.
