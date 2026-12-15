# Chronos · My universe

[Open Chronos](https://chronos-personal-universe.vercel.app)

Chronos keeps your memories, notes, special dates, favorites, songs and photos together. Sign in with your existing account or create one and save the recovery key. The public sample collection uses fictional entries and static illustrative photos. Your own collection starts empty unless you have previously saved entries in Chronos.

## The four views

- **Home** brings together the searchable cards, personal photos, notes, saved songs, favorites and dates. The default Eclipse theme pairs a dark collection with an original still illustration of a black silhouette against a violet eclipse. Change your palette from the header.
- **Timeline** pairs a silver-green sky and silhouetted figure with a chronological list of entries. Its banner uses a panoramic adaptation of the supplied photograph, stored in art/timeline.png and optimized for two screen sizes at build time. Search or filter to follow a particular thread across months.
- **Calendar** opens on the current month in a personal account. Select a date and press the plus button to record something on that day. The signed-out sample opens on a populated example month.
- **Insights** shows counts from your active records, grouped by type and month. Select a star to filter Home by type. A month opens in Calendar. Counts are calculated from the signed-in database. The public example uses a separate fictional dataset.

All four views share one collection and one sign-in. The private database and photo storage from the collection release are unchanged. The legacy workspace stays under Account. The original full-resolution artwork is in art/eclipse.png. The build prepares two optimized WebP sizes for different screens.

## Daily use

- Choose **Add new** and select a kind. A note can be just a sentence. Use Memory to attach up to eight photos, a date, place and tags. You can also attach pictures to a song or any other entry.
- Keep a song by entering its title, artist and a link to a streaming service. Open the saved link to listen on that service. Audio hosting and music subscriptions are separate.
- Use the heart to mark a favorite. Dates are saved events. They do not trigger scheduled reminders.
- Type in the search box or press / or Ctrl/Command + K. All words in a query are matched across saved text, original text, type, English month, date, artist, place, tags, source and details. Search uses the information you enter about photos. It does not analyze image content. Select All to search across categories. Archived entries are separate.
- Open any card to read it, browse pictures, download a photo or edit the entry. The edit form offers archiving, restoration and permanent deletion.
- Choose a palette under Themes. Your saved selection travels with your signed-in account. A visitor can preview styles without saving them.
- The account menu has Archived entries, Download collection, sign-out and a link to the [classic workspace](https://chronos-personal-universe.vercel.app/classic). The classic workspace keeps the previous Vault, account deletion, exports and specialized tools available.

## Storage, privacy and recovery

The live site uses the same account-scoped SQLite databases in private Vercel Blob storage as the earlier release. No data migration or re-registration is needed. The new collection reads existing entities, adds a saved palette to account preferences, and keeps photo IDs and labels with each entry. Revisions preserve previous text. Existing specialized fields remain available in the classic editor. Keep using the username you originally registered with. Display names and usernames are distinct.

Collection photos are ordinary private account data. Access requires an authenticated session and is scoped by the account ID resolved by the server. The server never accepts an arbitrary file path. Images are resized on-device, re-encoded as JPEG on the server and stored separately from the SQLite database. Expect a maximum long edge of 1,800 pixels. Keep original full-resolution files independently. Upload up to eight pictures per entry. Each source can be up to 32 MiB. Only compatible image formats can be read. The collection enforces a soft allowance of 500 photos and 150 MiB per account, subject to shared hosting quotas. No unlimited storage is included.

Collection photos are readable by the service operator. Use the classic passphrase-encrypted Vault for files requiring client-side encryption. Vault files stay separate from collection photos. The main view has no generative AI or third-party analytics. Visitors see public example images sourced at build time from Unsplash. The browser requests these images from the site itself.

Use **Account → Download collection** for a readable ZIP with chronos-backup.json and a photos directory. Treat this ZIP as sensitive plaintext. It includes archived entries, past revisions, links, preferences and a Vault manifest. Download encrypted Vault contents separately from the classic workspace. The photos are named by UUIDs listed in each record’s Pictures field. The classic importer merges missing entries and relationships. To move accounts, reattach photos manually. An interrupted upload, a deletion made through classic tools or a failed photo cleanup can leave detached private files until the account is deleted. A restored revision cannot bring back deleted photo bytes.

## Development and deployment

Use Node 24.22.3 or a later supported release with node:sqlite serialization support. Use the Vercel Next.js preset. Install packages with npm install. Copy .env.example to .env.local and supply BLOB_READ_WRITE_TOKEN for a private development store. Never use an administrator token in a public client variable. Leave both Supabase variables empty for this version. The Supabase migration examples apply only to the classic interface. The collection requires the hosted SQLite adapter. Use separate private stores for independent development and production installations.

Run npm run dev for local development. Run npm run build and npm start to verify the production bundle. The build downloads missing sample artwork from images.unsplash.com using the IDs in scripts/images.mjs. Release ZIPs include copies of the images. Hosting should use HTTPS and a stable domain. To deploy an independent copy, link your own Vercel project, attach the private store to its production environment and deploy with the default Next.js settings. Never replace a running project's private store without planning a data migration.

| Source | Role |
| --- | --- |
| app/page.tsx, app/album.css, app/universe.css | Collection, account UI, responsive layouts and palettes |
| components/AlbumArt.tsx, EntryCard.tsx, AlbumEditor.tsx, Views.tsx | Artwork, cards, editing and attachments |
| lib/collection.ts, lib/collection-backup.ts | Photo preparation, display and ZIP export |
| app/api/pictures/route.ts | Authenticated JPEG storage and retrieval |
| lib/ledger.ts, lib/ledger-base.ts | Search, filters, themes, database schema, reports, authorization checks and revision rules |
| lib/private-store.ts, app/api/universe/route.ts | Session handling and conditional private storage writes |
| app/classic | Previous workspace, now optional |
| docs/previous-release.md, docs/features.md | Earlier architecture, classic features, deployment limits and backup details |

## Tests and limits

Run npm test, npm run typecheck and npm run lint. After npm run build, set CHROMIUM_PATH to your Chromium executable for node tests/visual.mjs. The browser tests can also run with an installed @sparticuz/chromium package. CHRONOS_TEST_WRITES=1 node tests/album-live.mjs and CHRONOS_TEST_WRITES=1 node tests/collection-browser.mjs run disposable-account checks. Set CHRONOS_TEST_URL to an authorized deployment origin without a trailing slash or leave it unset to start the built Next.js server. The earlier browser checks are retained as reference for the old entry point.

The new interface is intended for personal volumes. Results load 24 at a time. Text searches currently scan an account’s entries. The database size limit remains 48 MiB before compression, including history and indexes. Photos consume additional Blob bandwidth and operations. Downloads are built in browser memory. Check provider limits in the Vercel dashboard. Changes are retrieved on navigation, refresh and returning to an active browser tab. The collection requires a network connection. The optional classic editor supports encrypted offline drafts.
