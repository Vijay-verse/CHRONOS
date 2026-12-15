import { seal, unseal } from "./crypto.mjs";
import type { Entity } from "./model";
function openStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("chronos-drafts-v1", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("drafts");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function io<T>(
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await openStore();
  return new Promise<T>((res, rej) => {
    const tx = db.transaction("drafts", mode),
      req = fn(tx.objectStore("drafts"));
    tx.oncomplete = () => {
      db.close();
      res(req.result);
    };
    tx.onerror = () => {
      db.close();
      rej(tx.error);
    };
    tx.onabort = () => {
      db.close();
      rej(tx.error);
    };
  });
}
export async function storeDraft(owner: string, e: Entity, pass: string) {
  const bytes = await seal(new TextEncoder().encode(JSON.stringify(e)), pass);
  await io("readwrite", (s) => s.put(bytes, owner + "/" + e.id));
}
export async function draftKeys(owner: string) {
  const keys = await io("readonly", (s) => s.getAllKeys());
  return keys.filter((k) => String(k).startsWith(owner + "/")).map(String);
}
export async function loadDraft(key: string, pass: string): Promise<Entity> {
  const bytes = await io("readonly", (s) => s.get(key));
  return JSON.parse(new TextDecoder().decode(await unseal(bytes, pass)));
}
export async function dropDraft(key: string) {
  await io("readwrite", (s) => s.delete(key));
}
