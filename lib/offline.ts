// Offline work is scoped to the last authenticated account in the current tab.
// Only entry content and attachments go into the encrypted outbox.
import { zipSync } from "fflate";
import type { Account } from "./account";
import type { Entity } from "./model";

export type Attachment = { id: string; blob: Blob };
type EncryptedFile = {
  id: string;
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
  type: string;
};
type Row = {
  files?: EncryptedFile[];
  owner: string;
  token: string;
  id: string;
  updated: number;
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
  failed?: boolean;
};
type Pending = { record: Entity; row: Row };
type Status = {
  offline: boolean;
  pending: number;
  blocked: number;
  syncing: boolean;
  error?: string;
};
const sessionKey = "chronos-active-tab-v1";
let active = "",
  dbPromise: Promise<IDBDatabase> | undefined;
let status: Status = { offline: false, pending: 0, blocked: 0, syncing: false };
let sessionConfirmed = false;
const recent = new Map<string, Entity[]>();
let lastProfile: unknown = {};
const previews = new Map<string, string>();
export const localPreview = (id: string) => previews.get(id);
function clearPreviews(keep: Set<string>) {
  for (const [id, url] of previews)
    if (!keep.has(id)) {
      URL.revokeObjectURL(url);
      previews.delete(id);
    }
}
function fileIds(record: Entity) {
  return [
    ...(record.details?.Pictures || "").split(","),
    record.details?.Media || "",
  ].filter((id) => id.startsWith("pending-"));
}
async function sealFile(
  owner: string,
  { id, blob }: Attachment,
): Promise<EncryptedFile> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: context(owner, id) },
    await keyFor(owner),
    await blob.arrayBuffer(),
  );
  return { id, iv, data, type: blob.type };
}
async function unsealFile(owner: string, file: EncryptedFile) {
  const data = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: file.iv, additionalData: context(owner, file.id) },
    await keyFor(owner),
    file.data,
  );
  return new Blob([data], { type: file.type });
}
async function showFiles(owner: string, list: EncryptedFile[]) {
  for (const file of list) {
    if (previews.has(file.id)) continue;
    const blob = await unsealFile(owner, file);
    if (active !== owner) return;
    if (!previews.has(file.id))
      previews.set(file.id, URL.createObjectURL(blob));
  }
}

function announce(patch: Partial<Status>) {
  status = { ...status, ...patch };
  window.dispatchEvent(new CustomEvent("chronos-queue", { detail: status }));
}
export const getStatus = () => status;

function db(): Promise<IDBDatabase> {
  if (!dbPromise)
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("chronos-pending-v1", 1);
      open.onupgradeneeded = () => {
        open.result
          .createObjectStore("entries", { keyPath: ["owner", "id"] })
          .createIndex("owner", "owner");
        open.result.createObjectStore("keys");
      };
      open.onerror = () => reject(open.error);
      open.onsuccess = () => resolve(open.result);
    }).catch((e) => {
      dbPromise = undefined;
      throw e;
    });
  return dbPromise;
}
async function transaction<T>(
  name: string,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore, done: (v: T) => void) => void,
) {
  const handle = await db();
  return new Promise<T>((resolve, reject) => {
    const tx = handle.transaction(name, mode);
    let value: T;
    tx.oncomplete = () => resolve(value);
    tx.onabort = () =>
      reject(tx.error || Error("The browser could not save the offline edit."));
    run(tx.objectStore(name), (v) => {
      value = v;
    });
  });
}
async function keyFor(owner: string) {
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  return transaction<CryptoKey>("keys", "readwrite", (s, done) => {
    const get = s.get(owner);
    get.onsuccess = () => {
      if (!get.result) s.add(key, owner);
      done(get.result || key);
    };
  });
}
const context = (owner: string, id: string) =>
  new TextEncoder().encode(JSON.stringify([owner, id]));
async function entries(owner: string): Promise<Pending[]> {
  const rows = await transaction<Row[]>("entries", "readonly", (s, done) => {
    const get = s.index("owner").getAll(owner);
    get.onsuccess = () => done(get.result);
  });
  if (!rows.length) return [];
  const key = await keyFor(owner);
  return Promise.all(
    rows
      .sort((a, b) => a.updated - b.updated)
      .map(async (row) => {
        const bytes = await crypto.subtle.decrypt(
          {
            name: "AES-GCM",
            iv: row.iv,
            additionalData: context(owner, row.id),
          },
          key,
          row.data,
        );
        return {
          row,
          record: JSON.parse(new TextDecoder().decode(bytes)) as Entity,
        };
      }),
  );
}
async function updateRow(row: Row, action: "delete" | "block") {
  await transaction<void>("entries", "readwrite", (s) => {
    const get = s.get([row.owner, row.id]);
    get.onsuccess = () => {
      if (get.result?.token !== row.token) return;
      if (action === "delete") s.delete([row.owner, row.id]);
      else s.put({ ...row, failed: true });
    };
  });
}
export function prepare(record: Entity, old?: Entity) {
  return old ? { ...record, revision: old.revision } : record;
}
async function storeEntry(
  owner: string,
  record: Entity,
  prior?: Pending,
  added: Attachment[] = [],
  inherited: EncryptedFile[] = [],
): Promise<Pending> {
  if (!owner || active !== owner || !record?.id)
    throw Error("Sign in before saving an offline edit.");
  const value = prepare(record, prior?.record);
  const wanted = fileIds(value);
  const files = [...(prior?.row.files ?? inherited)].filter((f) =>
    wanted.includes(f.id),
  );
  for (const next of added)
    if (wanted.includes(next.id)) files.push(await sealFile(owner, next));
  if (wanted.some((id) => !files.some((f) => f.id === id)))
    throw Error(
      "This attachment just synced. Reopen your entry before saving.",
    );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: context(owner, value.id) },
    await keyFor(owner),
    new TextEncoder().encode(JSON.stringify(value)),
  );
  const updated = Date.now();
  const row: Row = {
    owner,
    id: value.id,
    data,
    files,
    iv,
    token: crypto.randomUUID(),
    updated,
  };
  const saved = await transaction<boolean>(
    "entries",
    "readwrite",
    (s, done) => {
      const get = s.get([owner, value.id]);
      get.onsuccess = () => {
        if (get.result?.token !== prior?.row.token) {
          done(false);
          return;
        }
        s.put(row);
        done(true);
      };
    },
  );
  if (!saved)
    throw Error(
      "Another tab just edited this entry. Refresh before continuing.",
    );
  return { record: value, row };
}
function display(item: Pending) {
  const date = new Date(item.row.updated).toISOString();
  return {
    ...item.record,
    created_at: item.record.created_at || date,
    updated_at: date,
  };
}
async function refreshStatus(owner: string) {
  const queue = await entries(owner);
  if (active === owner)
    announce({
      pending: queue.length,
      blocked: queue.filter((x) => x.row.failed).length,
    });
}
export function restoreTab(): Account | null {
  try {
    const data = JSON.parse(sessionStorage.getItem(sessionKey) || "null");
    return data?.id && data.until > Date.now()
      ? { id: data.id, username: data.username }
      : null;
  } catch {
    return null;
  }
}
function remember(user: Account | null) {
  try {
    if (user)
      sessionStorage.setItem(
        sessionKey,
        JSON.stringify({
          id: user.id,
          username: user.username,
          until: Date.now() + 12 * 3600000,
        }),
      );
    else sessionStorage.removeItem(sessionKey);
  } catch {
    /* A private tab may disable session storage. */
  }
}
export function setQueueOwner(user: Account | null, verified = true) {
  if (typeof window === "undefined") return;
  if (active !== (user?.id || "")) {
    recent.clear();
    lastProfile = {};
    clearPreviews(new Set());
    announce({ pending: 0, blocked: 0, error: undefined, syncing: false });
  }
  active = user?.id || "";
  sessionConfirmed = verified && !!active;
  if (verified || !user) remember(user);
  if (active) {
    refreshStatus(active).catch(storageError);
    if (sessionConfirmed) void sync();
  }
}
function storageError() {
  if (active)
    announce({ error: "The offline queue is unavailable on this device." });
}
async function request(owner: string, action: string, payload: object) {
  const control = new AbortController();
  const timer = setTimeout(() => control.abort(), 30000);
  try {
    return await fetch("/api/universe", {
      method: "POST",
      cache: "no-store",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        "X-Chronos-Account": owner,
      },
      body: JSON.stringify({ ...payload, action }),
      signal: control.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}
export function mergePending(
  rows: Entity[],
  pending: Entity[],
  first: boolean,
) {
  const map = new Map(pending.map((r) => [r.id, r]));
  const result = rows.map((r) => map.get(r.id) || r);
  const seen = new Set(rows.map((r) => r.id));
  return first
    ? [...pending.filter((r) => !seen.has(r.id)).reverse(), ...result]
    : result;
}
export function actionResult(code: number) {
  if (code === 401 || code === 403) return "auth";
  if (code === 429 || code >= 500) return "retry";
  if (code >= 200 && code < 300) return "done";
  return "blocked";
}
let serial: Promise<unknown> = Promise.resolve();
function exclusive<T>(owner: string, fn: () => Promise<T>): Promise<T> {
  const lock = async (): Promise<T> =>
    navigator.locks
      ? await navigator.locks.request("chronos-sync-" + owner, fn)
      : await fn();
  const work = serial.then(lock, lock);
  serial = work.catch(() => {});
  return work;
}
// Store the real server ID after each successful file. A retry then sends only
// the remaining files and the entry, never local placeholders.
async function deliverFiles(owner: string, pending: Pending) {
  let item = pending;
  for (const file of pending.row.files || []) {
    if (owner !== active || !sessionConfirmed) throw Error("Account changed");
    const blob = await unsealFile(owner, file);
    const details = { ...item.record.details };
    const clip = details.Media === file.id;
    let remote = "";
    const step = 3 * 1024 * 1024;
    try {
      for (let n = 0; n * step < blob.size; n++) {
        const url = clip
          ? "/api/media?" +
            new URLSearchParams({
              id: remote,
              part: String(n),
              size: String(blob.size),
            })
          : "/api/pictures";
        const result = await fetch(url, {
          method: "POST",
          cache: "no-store",
          credentials: "same-origin",
          headers: { "X-Chronos-Account": owner, "Content-Type": blob.type },
          body: blob.slice(n * step, (n + 1) * step),
          signal: AbortSignal.timeout(65000),
        });
        if (!result.ok) throw new UploadError(result.status);
        const id = (await result.json()).id;
        if (!/^[a-f0-9-]{36}$/.test(id) || (remote && id !== remote))
          throw Error("Missing file acknowledgement");
        remote = id;
      }
      if (!remote) throw new UploadError(400);
      if (clip) details.Media = remote;
      else
        details.Pictures = details.Pictures.split(",")
          .map((id) => (id === file.id ? remote : id))
          .join(",");
      item = await storeEntry(owner, { ...item.record, details }, item);
    } catch (e) {
      if (remote && owner === active)
        await fetch((clip ? "/api/media" : "/api/pictures") + "?id=" + remote, {
          method: "DELETE",
          headers: { "X-Chronos-Account": owner },
          signal: AbortSignal.timeout(10000),
        }).catch(() => {});
      throw e;
    }
  }
  return item;
}
class UploadError extends Error {
  status: number;
  constructor(status: number) {
    super("Attachment upload failed");
    this.status = status;
  }
}
export async function sync() {
  const owner = active;
  if (!owner || !navigator.onLine || status.syncing) return;
  try {
    await exclusive(owner, async () => {
      if (active !== owner) return;
      const pending = await entries(owner);
      if (!pending.length && !status.offline && sessionConfirmed) {
        if (status.pending) {
          await refreshStatus(owner);
          window.dispatchEvent(new Event("chronos-synced"));
        }
        return;
      }
      announce({ syncing: true });
      const auth = await request(owner, "session", {});
      if (active !== owner) return;
      if (actionResult(auth.status) === "retry") {
        announce({ offline: true });
        return;
      }
      if (!auth.ok || (await auth.json())?.id !== owner) {
        sessionConfirmed = false;
        announce({
          error: "Sign in to the original account to sync these edits.",
        });
        return;
      }
      if (active !== owner) return;
      sessionConfirmed = true;
      announce({ offline: false, error: undefined });

      let needsReload = !pending.length;
      for (let item of pending) {
        if (active !== owner || !sessionConfirmed) break;
        if (item.row.failed) continue;
        try {
          item = await deliverFiles(owner, item);
        } catch (e) {
          if (
            e instanceof UploadError &&
            actionResult(e.status) === "blocked"
          ) {
            announce({
              error:
                "An attachment could not upload. Check its size and format or edit the entry.",
            });
            continue;
          }
          throw e;
        }
        if (active !== owner || !sessionConfirmed) break;
        const r = await request(owner, "save", {
          record: item.record,
          retry: true,
        });
        const result = actionResult(r.status);
        if (result === "auth") {
          announce({ error: "Sign in again to sync your changes." });
          break;
        }
        if (result === "retry") {
          announce({ offline: true });
          break;
        }
        if (result === "blocked") {
          await updateRow(item.row, "block");
          continue;
        }
        const response = await r.json();
        if (response?.id !== item.record.id)
          throw Error("Missing save acknowledgment");
        await updateRow(item.row, "delete");
        needsReload = true;
      }
      await refreshStatus(owner);
      if (active === owner && needsReload) {
        window.dispatchEvent(new Event("chronos-synced"));
      }
    });
  } catch {
    if (active === owner) announce({ offline: true });
  } finally {
    if (active === owner) announce({ syncing: false });
  }
}
export async function downloadPending() {
  const owner = active;
  if (!owner) return;
  const items = await entries(owner);
  const records = items.map((x) => x.record);
  if (active !== owner || !records.length) return;
  const a = document.createElement("a");
  const files = items.flatMap((x) => x.row.files || []);
  if (files.length) {
    const payload: Record<string, Uint8Array> = {
      "edits.json": new TextEncoder().encode(JSON.stringify(records, null, 2)),
    };
    for (const file of files)
      payload[file.id] = new Uint8Array(
        await (await unsealFile(owner, file)).arrayBuffer(),
      );
    if (active !== owner) return;
    a.href = URL.createObjectURL(
      new Blob([new Uint8Array(zipSync(payload, { level: 0 }))], {
        type: "application/zip",
      }),
    );
    a.download = "chronos-unsynced-edits.zip";
  } else {
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(records, null, 2)], {
        type: "application/json",
      }),
    );
    a.download = "chronos-unsynced-edits.json";
  }
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export async function resolveCopies() {
  const owner = active;
  if (!owner) return;
  await exclusive(owner, async () => {
    for (const { row, record } of await entries(owner)) {
      if (!row.failed || owner !== active) continue;
      await storeEntry(
        owner,
        {
          ...record,
          id: crypto.randomUUID(),
          revision: 0,
          title: record.title.slice(0, 215) + " (offline copy)",
        },
        undefined,
        [],
        row.files,
      );
      await updateRow(row, "delete");
    }
    await refreshStatus(owner);
  });
  await sync();
}
export function subscribe(listener: (s: Status) => void) {
  const onStatus = (e: Event) => listener((e as CustomEvent<Status>).detail);
  const online = () => {
    if (active) void sync();
    else announce({ offline: false });
  };
  const offline = () => announce({ offline: true });
  const wake = () => {
    if (!document.hidden) online();
  };
  window.addEventListener("chronos-queue", onStatus);
  window.addEventListener("online", online);
  window.addEventListener("offline", offline);
  document.addEventListener("visibilitychange", wake);
  const interval = setInterval(() => {
    if (
      active &&
      (status.pending > status.blocked || status.offline) &&
      !document.hidden
    )
      void sync();
  }, 25000);
  if (!navigator.onLine) offline();
  listener(status);
  return () => {
    window.removeEventListener("chronos-queue", onStatus);
    window.removeEventListener("online", online);
    window.removeEventListener("offline", offline);
    document.removeEventListener("visibilitychange", wake);
    clearInterval(interval);
  };
}

async function available(
  owner: string,
  action: string,
  payload: object,
): Promise<Response | null> {
  if (!navigator.onLine) {
    announce({ offline: true });
    return null;
  }
  try {
    const r = await request(owner, action, payload);
    if ([502, 503, 504].includes(r.status)) {
      announce({ offline: true });
      return null;
    }
    announce({ offline: false });
    return r;
  } catch {
    announce({ offline: true });
    return null;
  }
}
export async function offlineRequest(
  owner: string,
  action: string,
  payload: object,
): Promise<Response> {
  const deferMerge = action === "searchPage";
  if (deferMerge) action = "search";
  if (action === "session") {
    const r = await available(owner, action, payload);
    if (!r) {
      const user = restoreTab();
      if (!user) throw Error("Reconnect to sign in on this device.");
      return Response.json(user);
    }
    return r;
  }
  if (
    !owner ||
    owner !== active ||
    location.pathname === "/classic" ||
    !["save", "search", "profile"].includes(action)
  )
    return request(owner, action, payload);
  if (action === "save") {
    return exclusive(owner, async () => {
      if (active !== owner)
        throw Error("Your account changed. Please refresh.");
      const { record, attachments = [] } = payload as {
        record: Entity;
        attachments?: Attachment[];
      };
      const previous = (await entries(owner).catch(() => [])).find(
        (x) => x.record.id === record?.id,
      );
      if (
        !previous &&
        sessionConfirmed &&
        !attachments.length &&
        !fileIds(record).length
      ) {
        const response = await available(owner, action, { record });
        if (response) return response;
      }
      if (!record?.id) throw Error("This edit needs a connection.");
      const local = await storeEntry(owner, record, previous, attachments);
      await showFiles(owner, local.row.files || []);
      await refreshStatus(owner);
      if (navigator.onLine) setTimeout(() => void sync(), 1000);
      return Response.json(display(local));
    });
  }
  const response = await available(owner, action, payload);
  if (response && !response.ok) return response;
  if (active !== owner) throw Error("Your account changed. Please refresh.");
  if (action === "profile") {
    if (response) lastProfile = await response.json();
    return Response.json(lastProfile);
  }
  const key = JSON.stringify(payload);
  if (response) {
    const result = await response.json();
    if (!Array.isArray(result)) return Response.json(result);
    recent.set(key, result);
  }
  const rows = recent.get(key) || [];
  if (deferMerge) return Response.json(rows);
  const first = !Number((payload as { offset?: number }).offset);
  const pending = await entries(owner).catch(() => []);
  if (active !== owner) throw Error("Your account changed. Please refresh.");
  return Response.json(mergePending(rows, pending.map(display), first));
}

// Merge after paging. Local additions never advance the server offset.
export async function withPending(rows: Entity[], owner: string) {
  const pending = await entries(owner).catch(() => []);
  if (active !== owner) return [];
  const files = pending.flatMap((p) => p.row.files || []);
  await showFiles(owner, files);
  if (active !== owner) return [];
  clearPreviews(new Set(files.map((f) => f.id)));
  return mergePending(rows, pending.map(display), true);
}
