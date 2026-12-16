# Chronos · My universe

[Open Chronos](https://chronos-personal-universe.vercel.app)

Chronos is a private journal, notebook, memory album and collection of favorite things. Sign in with your Chronos username and password. Keep your recovery key somewhere safe. Signed-out examples and the 150 built-in readings are shared. Your personal entries, custom quotes, favorites and preferences are private.

## Daily use

- **Dashboard** shows the collection. Press / or Ctrl/Command + K to search. Use the sidebar for Journal, Notes, Favorite things, Goals, Quotes, Timeline, Calendar, Insights and Archive.
- Choose **Add** to save an entry. You can attach up to eight resized pictures and one audio or video file. Save a streaming link to play music from another service.
- Use **Customize** to choose themes, typography, contrast, panel finish, a cover and a global layout. The **Tabs** panel lets you give Dashboard, Journal, Notes, Favorite things, Goals, Quotes, Timeline, Calendar, Insights and Archive their own title, description, accent, layout, spacing, column count, media visibility and metadata visibility. Sign in to keep your preferences across devices.
- You can save entries with attachments while disconnected. [Read about offline saves and recovery](docs/offline.md).
- The [classic workspace](https://chronos-personal-universe.vercel.app/classic) includes account management, exports and the passphrase-encrypted Vault. Keep independent backups of original media. Photos are resized to a maximum long edge of 1,800 pixels. Exports may contain sensitive plaintext.

## Private storage

The Vercel server authenticates existing Chronos accounts with scrypt password hashes and a secure HTTP-only cookie. Supabase Postgres stores an account's authentication state, preferences, sessions, history, relationships and Vault manifest in `chronos_accounts`. Each current entry is a JSONB record in `chronos_entries`. Writes check the account revision and commit in one transaction. The server rebuilds a temporary in-memory SQLite index for search and existing ledger operations. No local database file is required.

Supabase Storage holds photos, audio and video segments, and encrypted Vault files in the private `chronos-media` bucket. The server derives the file prefix from the authenticated user. The Edge Function accepts only server-authenticated operations. Browser roles have no direct access to these tables, RPCs or files. Ordinary entries and media are readable by an authorized service operator. Vault contents are encrypted on the client.

The app is designed for personal collections. It loads each account snapshot for a request. Account data has a 48 MiB in-memory size guard. Network limits, shared plan quotas and timeouts can apply earlier. Photos have a 500-file and 150 MiB allowance, clips have a 40 MiB per-file and 256 MiB aggregate allowance, and the Vault has a 100 MiB allowance. Interrupted uploads or removing attachments while offline may leave detached private objects until account deletion.

## Development and deployment

Use Node 24.22.3 or a supported newer version. Run `npm ci`, copy `.env.example` to `.env.local` and use a separate development project. Run `npm run dev` or build with `npm run build` and start with `npm start`. Use the Next.js preset on Vercel with a stable HTTPS domain.

1. Apply the two versioned SQL migrations under `supabase/migrations`. The older experimental schema under `supabase/legacy` is only for compatibility tests.
2. Generate a random 32-byte key encoded as 64 lowercase hex characters. Set `CHRONOS_GATEWAY_KEY` and the project origin `CHRONOS_SUPABASE_URL` as private server environment variables. Keep production keys out of previews and source control. Leave the former public Supabase provider variables unset.
3. Set the Supabase function secret `CHRONOS_GATEWAY_HASH` to the SHA-256 digest of the exact 64-character string, encoded in lowercase hexadecimal without a trailing newline. Deploy `chronos-store` using the supplied function configuration. It verifies the dedicated server token itself. The function fails closed if no digest is configured. The managed deployment may pin this same digest at packaging time. Set the secret before a fresh deployment from source.
4. Test sign-in, storage isolation and offline sync before promotion. The server never needs a service role key outside Supabase.

### Import from the previous Vercel Blob store

For a one-time cutover only, provide the source BLOB_READ_WRITE_TOKEN to a trusted migration process alongside the destination server variables. Pause edits or check for changes during cutover. Run `node --import ./tests/resolve.mjs scripts/migrate-blob.mjs --copy` and repeat with `--verify`. The command compares every account field, entry, revision and file, and rebuilds the search index. It refuses to overwrite differing target data. Use `--fingerprint` to check that the source stayed unchanged during promotion. Preserve the old source until the new deployment has been verified. Do not re-import an older snapshot into an active deployment. The app does not use Blob for new saves.

### Tests

Run `npm test`, `npm run typecheck`, `npm run lint` and `node --test tests/offline-idb.mjs`. See [browser checks](docs/offline.md#tests). The integration tests create temporary accounts and require explicit opt-in. Keep real secrets out of logs.
