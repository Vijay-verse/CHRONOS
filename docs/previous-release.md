# CHRONOS · The Universe of You

CHRONOS is a Next.js application for keeping knowledge, memories, plans, reflections and creations in one searchable collection. One entry can appear in several modules and link to other entries. The original capture stays in its history.

[Open the production site](https://chronos-personal-universe.vercel.app) · [View feature status and known limits](docs/features.md)

## Start using the site

1. Choose **Enter your universe**. Choose a username and a unique password of at least 12 characters. Usernames accept 3–40 letters, numbers, hyphens or underscores and start with a letter or number. Case is ignored.
2. Keep the username and recovery key in a password manager. The site displays the key once. **Forgot your password?** requires that key, signs out existing sessions and replaces it with a new key. There is no email fallback on this deployment.
3. Press **N** or choose **Capture**. Add a title and entry. Choose modules or leave the entry in Inbox. Suggestions run in your browser and change fields only when you choose them. Open Details to edit dates, type, fields and Oracle permission.
4. Use **Ctrl/Command + K** to search. Open a saved entry and choose Connections to add a typed link. Open Nexus to view or edit it. Changes appear on other devices when they refresh, regain focus or revisit a view. Simultaneous edits can require reloading and reapplying changes.
5. In Settings, personalize the dashboard and make regular backups. **Explore demo** uses fictional data for the current visit. It is separate from saved accounts.

## Runtime and development

The release uses Next.js App Router, React, TypeScript and CSS. Use Node **24.22.3** or a current compatible 24.x patch with the built-in SQLite serialization API, JSON functions and FTS5. Use the checked-in npm lockfile.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open the localhost URL printed by Next.js. For account tests use a dedicated development store and HTTPS or a secure localhost context. For HTTPS development use `npm run dev -- --experimental-https`. Without an account backend the demo remains available and account operations report a storage error. Keep test credentials and real user data separate. Never commit .env.local.

## Deploy and maintain the hosted backend

The production project is **chronos-personal-universe** on Vercel. The private Blob store is **chronos-private**. The site runs on Vercel Functions using a separate SQLite database for each account, persisted as a private compressed object. Private file bytes live in separate objects. All module data for an account shares one schema. This is a small personal deployment.

For an independent installation, create a Vercel project from this directory with the Next.js preset, Node 24.x and the default output directory. Connect a **private** Vercel Blob store to the production environment. Check that the connection supplies the server-only BLOB_READ_WRITE_TOKEN. Use different private stores for development and untrusted previews. Leave both public Supabase variables blank. Deploy with the dashboard or an authenticated Vercel CLI.

```sh
vercel link
vercel deploy --prod
```

The build command is `npm run build`. To inspect a production build locally, run `npm run build` and then `npm start`. Redeploy when changing environment variables. Use the project dashboard to check deployment logs, storage usage and domains. Verify the production alias, a new account, reload, a second browser session, export and deletion using disposable data before collecting private information. A code rollback does not restore data. Preserve the original private store binding across redeployments.

## Code map

| Location | Responsibility |
| --- | --- |
| app/page.tsx, app/layout.tsx, app/globals.css | Landing page, session entry, web app shell and responsive themes |
| components | Workspace, editor, search, module views, graph, settings, encrypted files and reports |
| lib/model.ts, lib/capture.ts | Entity types, module field catalog, classification rules, link suggestions and optional sample data |
| app/api/universe/route.ts, lib/account.ts | Same-origin JSON action API and authenticated browser client |
| lib/private-store.ts | Private object access, conditional commits, credentials, sessions, account deletion and file quotas |
| lib/ledger.ts | SQLite schema version 1, FTS triggers, transactions, reporting, revision checks and typed links |
| lib/cloud.ts, supabase/migrations | Optional Supabase adapter, PostgreSQL DDL, triggers, policies and restore functions |
| lib/crypto.mjs, lib/drafts.ts | Client encryption for Vault and explicitly saved device drafts |
| app/api/oracle/route.ts | Optional consent-checked model requests and citation validation |
| public | Installation manifest, service worker, artwork and app icons |
| tests | Repeatable database, encryption, capture, browser, storage and account checks |

## Schema, consistency and access

The initial migration is `initialize` in lib/ledger.ts. It runs once during account creation and records SQLite user_version 1. The account table holds sign-in verifiers, preferences and an hourly generation counter. Sessions store digests and expirations. Entities store validated JSON with indexed date, archived state and revision. The terms index covers title, content, type, metadata, tags and source. The module array assigns an entry to its views. Empty membership means Inbox. Versions preserve previous snapshots. Relationships have two foreign keys and unique directed type triples. Deleting a record cascades to history and links. Vault metadata references server-generated private paths.

For future upgrades, back up the store first. Test against a separate copy, check PRAGMA user_version when opening a database, run ordered transactional migrations, then commit conditionally and verify the result before switching traffic. Each write reads the current storage version, opens uncached bytes and conditionally replaces the compressed object. Competing updates return a conflict. Each request loads this account’s database into server memory and closes it afterward. Search and list results are paginated for the browser. Large histories and frequent writes increase latency and transfer. Move to a managed database before high-volume use.

The live API checks request origin and JSON content type. An opaque host-only Secure, HttpOnly, SameSite=Lax cookie holds a session credential valid for seven days. Each authenticated operation verifies the hashed token and the expected account UUID before accessing records. Passwords use a salted scrypt verifier. Single-use recovery keys are 32 random bytes with only their digest stored. The server chooses the storage prefix. Clients cannot specify a database or arbitrary file path. Auth requests have in-memory per-instance limits. Content is rendered as text and database inputs use validation and bound values. No third-party behavioral analytics are included. Hosting logs can contain request metadata.

The service operator has access to ordinary records and file metadata. Ordinary records are not end-to-end encrypted. Limit membership in the Vercel team, rotate leaked tokens promptly, keep production credentials out of previews and enable MFA on the hosting account. Independent security review, abuse monitoring, durable distributed rate limiting and a tested disaster recovery plan remain important before broad public use.

## Private files and offline drafts

Vault uses browser Web Crypto, PBKDF2-SHA256 with 600,000 iterations, a random 128-bit salt, and AES-256-GCM with a fresh 96-bit nonce. A CHR version 1 prefix, salt and nonce precede the authenticated ciphertext. Each file needs its original passphrase. The app never uploads that passphrase. Opening Vault sets a working passphrase. Successful decryption verifies it separately for each file. The view locks after five idle minutes or on exit. Keep the passphrase separate from your account password and recovery key. A lost Vault passphrase cannot be reset.

File names, display labels, folder labels, sizes and timestamps may be visible to the operator. The hosted upload limit is just under 3 MiB per file and 100 MiB of ciphertext per account. Preview supports PNG, JPEG, WebP and UTF-8 text up to 256 KiB. Download other formats directly. The uploaded bytes are encrypted before they leave the browser. A display label also becomes the suggested filename when downloading.

Only public shell assets are cached by the service worker. From an already-open signed-in workspace, use **Offline draft** in the editor to save an encrypted copy in IndexedDB. When online again, open Inbox on that device, unlock the draft, review it and save. The draft is removed after a successful save. Sign-out can leave encrypted drafts behind. Clearing site data before sync loses those drafts. The app does not persist ordinary account records in browser local storage.

## Export, restore and deletion

Settings exports JSON, Markdown or CSV. JSON format `chronos/1` includes exported_at, preferences, entities, relationships, versions and vault_manifest. Treat it as sensitive plaintext. Store an encrypted copy of the export separately. Markdown and CSV are for reading and analysis.

To restore, select the JSON file in Settings and choose **Import backup**. The transaction inserts missing entity IDs and relationship triples. Existing records stay unchanged. Imported records have Oracle permission disabled. The importer uses the current entities and relationships. Preferences, revision chains and file metadata remain available in the archived JSON. The hosted restore payload is limited to 4 MB of current records and links, 10,000 entities and 20,000 links per request. For larger imports, split into valid chronos/1 JSON objects containing entities and an empty relationships array first. Then import the relationships with an empty entities array. Verify totals and open several entries and links before relying on the new copy.

Back up Vault files independently. **Download** saves the decrypted bytes. **Ciphertext** saves a .chr backup. To recover, open Vault with the original passphrase and choose **Recover a .chr backup**. This decrypts the selected backup locally for download. Upload the recovered file again if you want a cloud copy. A source code archive contains no account database or Vault backup.

For full disaster recovery, an authorized operator should pause writes, copy the private chronos/v1 prefix to separate encrypted storage, preserve paths and protect the copies like authentication secrets. Verify checksums and restore to an isolated private test store. Invalidate restored sessions before reopening access and check login, record counts, relationships and file decryption. Define retention and account deletion rules for independent backups. Automated off-site backups are outside this release. The live deletion flow requires a current password and typed confirmation and removes that account’s database and Vault prefix. It cannot erase user-held downloads or provider-retained historical copies.

## Optional Supabase deployment

The source includes an alternative PostgreSQL, Auth and private Storage adapter. Apply all files in supabase/migrations in name order to a fresh Supabase project using the SQL editor or `supabase db push`. Configure email/password sign-in, confirmation, delivery via SMTP, site origin and exact callback URLs. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to the project URL and publishable or anonymous key. Never put an admin key in a browser variable. The CSP permits standard supabase.co domains. Add the required origin for custom hosts. Verify auth delivery, SQL policies and private object access against that deployment.

Both variables together select Supabase and disable the hosted account endpoint. Switching backends does not migrate existing identities, credentials or data. Trial the alternate deployment separately, export data first, create new accounts, restore records and upload files before switching domains. The PostgreSQL migrations include row-level policies on owner IDs, owner-scoped foreign keys, full-text indexes, report functions and atomic restore.

## Oracle and optional generation

Source search is active without a model. Records start private. Approve individual records in Details and separately enable Mirror access in Settings if desired. Vault is excluded. The hosted version has no external model configured. To enable generation, supply AI_BASE_URL ending in /v1, AI_MODEL and, if required, AI_API_KEY as server variables for a reachable OpenAI-compatible HTTPS endpoint. A reachable Ollama-compatible server can also be used. Redeploy after configuration.

The user must approve sending the question and selected sources. The server rechecks access and sends a maximum of eight records with title, date and up to 2,000 characters each. Calls are capped at ten per account per UTC hour. Provider charges and retention policies apply. Generation times out after 20 seconds. Responses must contain valid numbered references. Check each interpretation against its source because syntax validation cannot prove accuracy. Source search remains available if generation fails.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

The suite covers the actual SQLite schema and serialization, example capture analysis, client encryption and PostgreSQL migrations with PGlite auth and storage fixtures. Isolated migration tests do not verify a live third-party Supabase tenant. Use Chromium with Playwright for end-to-end checks. Set CHROMIUM_PATH if Chromium is outside /usr/bin/chromium. Use a deployment you administer.

```sh
export CHRONOS_TEST_URL=https://your-deployment.example
node tests/browser.mjs
CHRONOS_TEST_WRITES=1 node tests/hosted.mjs
CHRONOS_TEST_WRITES=1 node tests/account-browser.mjs
```

The browser test uses the demo at 1440 and 390 pixels. The two write-enabled suites create random disposable accounts on the Vercel-backed installation, exercise persistence, account boundaries, recovery, records, relations, encrypted files and manual draft sync, then attempt cleanup. The optional `node tests/blob-health.mjs` needs a dedicated private test store token. It writes a temporary object and verifies conditional updates and stale-write rejection.

## Capacity and costs

Hobby eligibility and current provider quotas determine costs. No external model or email service is required for this release. Vercel lists Hobby allowances including 1 GB-month of Blob storage, 10 GB of transfer, 10,000 simple operations and 2,000 advanced operations. These are shared allowances. Monitor project usage. Free allocations can change or be exhausted.

A sign-in or ordinary mutation reads a database and writes a compressed replacement. At 20 changes per day, that is about 600 database writes in 30 days before other operations. A 2 MB compressed account read 100 times daily could transfer about 6 GB in 30 days. The per-account SQLite size ceiling is 48 MiB uncompressed including indexes and history. A deployment with several active users can exhaust free usage before reaching that ceiling. Paid hosting, SMTP, models or extra usage can cost money if enabled.

[Vercel Blob usage](https://vercel.com/docs/vercel-blob/usage-and-pricing) · [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Supabase billing](https://supabase.com/docs/guides/platform/billing-on-supabase) · [Detailed release checklist](docs/features.md)
