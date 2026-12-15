import {
  get,
  put,
  del,
  list,
  head,
  BlobNotFoundError,
  BlobPreconditionFailedError,
} from "@vercel/blob";
import { DatabaseSync } from "node:sqlite";
import { gzipSync, gunzipSync } from "node:zlib";
import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { defaults } from "./model";
import { initialize, ledger, mutations, RequestError } from "./ledger";

const cookieName = "__Host-chronos";
const sessionLifetime = 7 * 24 * 3600;
const cookieOptions = {
  secure: true,
  httpOnly: true,
  path: "/",
  sameSite: "lax" as const,
};
const random = () => randomBytes(32).toString("base64url");
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const path = (key: string) => "chronos/v1/accounts/" + key + ".sqlite.gz";
const filePrefix = (owner: string) => "chronos/v1/files/" + owner + "/";
const privateRead = { access: "private" as const, useCache: false };
const privateWrite = {
  access: "private" as const,
  addRandomSuffix: false,
  contentType: "application/octet-stream",
  cacheControlMaxAge: 60,
};
const username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9_-]{2,39}$/);
const password = z.string().min(12).max(256);
const invalid = () =>
  new RequestError("Check your username and credentials.", 401);
const expired = () =>
  new RequestError("Your session has ended. Sign in again.", 401);
const limits = new Map<string, { until: number; hits: number }>();
export function rateLimit(key: string, max: number) {
  const time = Date.now();
  let entry = limits.get(key);
  if (!entry || entry.until < time) {
    entry = { until: time + 60000, hits: 0 };
    limits.set(key, entry);
  }
  if (++entry.hits > max)
    throw new RequestError("Please wait one minute and try again.", 429);
  if (limits.size > 5000) {
    for (const [k, v] of limits) {
      if (v.until < time) limits.delete(k);
    }
    if (limits.size > 5000) limits.delete(limits.keys().next().value!);
  }
}
function derive(pass: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      pass,
      salt,
      64,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, key) => (error ? reject(error) : resolve(key)),
    ),
  );
}
async function openDatabase(key: string, writing = false) {
  // Obtain the storage API version before reading uncached bytes. A racing writer
  // invalidates this version, so the following commit cannot replace its changes.
  let version: string | undefined;
  if (writing) {
    try {
      version = (await head(path(key))).etag;
    } catch (err) {
      if (err instanceof BlobNotFoundError) return null;
      throw err;
    }
    if (!version)
      throw new RequestError(
        "Unable to confirm the database version. Retry shortly.",
        503,
      );
  }
  const file = await get(path(key), privateRead);
  if (!file?.stream) return null;
  const raw = gunzipSync(
    Buffer.from(await new Response(file.stream).arrayBuffer()),
    { maxOutputLength: 48 * 1024 * 1024 },
  );
  const db = new DatabaseSync(":memory:");
  try {
    db.deserialize(raw);
    db.exec("pragma foreign_keys=on;pragma secure_delete=on");
    return { db, etag: version ?? file.blob.etag };
  } catch (error) {
    db.close();
    throw error;
  }
}
async function commit(db: DatabaseSync, key: string, etag?: string) {
  const bytes = db.serialize();
  if (bytes.byteLength > 48 * 1024 * 1024)
    throw new RequestError(
      "The account database has reached its storage limit. Export a backup before reducing its size.",
      413,
    );
  try {
    return await put(path(key), gzipSync(bytes), {
      ...privateWrite,
      ...(etag
        ? { ifMatch: etag, allowOverwrite: true }
        : { allowOverwrite: false }),
    });
  } catch (err) {
    if (
      err instanceof BlobPreconditionFailedError ||
      (err instanceof Error && err.message.includes("already exists"))
    )
      throw new RequestError(
        "Another change was saved. Reload and retry.",
        409,
      );
    throw err;
  }
}
function session(db: DatabaseSync) {
  const token = random();
  db.prepare("delete from sessions where expires<=?").run(Date.now());
  db.prepare("insert into sessions values(?,?)").run(
    hash(token),
    Date.now() + sessionLifetime * 1000,
  );
  return token;
}
export async function authenticate(action: string, p: Record<string, unknown>) {
  const name = username.parse(p.username),
    pass = password.parse(p.password),
    key = hash(name);
  rateLimit("identity:" + key, 8);
  const saved = await openDatabase(key, true);
  if (!saved && action !== "signup") {
    await derive(pass, random());
    throw invalid();
  }
  const db = saved?.db ?? new DatabaseSync(":memory:");
  try {
    let recovery: string | undefined;
    if (action === "signup") {
      if (saved)
        throw new RequestError(
          "That username is taken. Choose another or sign in.",
          409,
        );
      initialize(db);
      recovery = random();
      const salt = random(),
        digest = await derive(pass, salt);
      db.prepare(
        "insert into account(id,username,salt,passhash,recovery,prefs) values(?,?,?,?,?,?)",
      ).run(
        randomUUID(),
        name,
        salt,
        digest.toString("hex"),
        hash(recovery),
        JSON.stringify({ ...defaults, name }),
      );
    } else {
      const account = db.prepare("select * from account").get()!;
      if (action === "login") {
        const digest = await derive(pass, String(account.salt));
        if (
          !timingSafeEqual(digest, Buffer.from(String(account.passhash), "hex"))
        )
          throw invalid();
      } else if (action === "recover") {
        const code = z.string().trim().min(20).max(100).parse(p.recovery);
        if (
          !timingSafeEqual(
            Buffer.from(hash(code)),
            Buffer.from(String(account.recovery)),
          )
        )
          throw invalid();
        const salt = random(),
          digest = await derive(pass, salt);
        recovery = random();
        db.prepare("update account set salt=?,passhash=?,recovery=?").run(
          salt,
          digest.toString("hex"),
          hash(recovery),
        );
        db.exec("delete from sessions");
      } else throw invalid();
    }
    const token = session(db);
    const user = db.prepare("select id,username from account").get();
    await commit(db, key, saved?.etag);
    (await cookies()).set(cookieName, key + "." + token, {
      ...cookieOptions,
      maxAge: sessionLifetime,
    });
    return { user, recovery };
  } finally {
    db.close();
  }
}
async function clearSession() {
  (await cookies()).set(cookieName, "", { ...cookieOptions, maxAge: 0 });
}
export async function accountAction(
  action: string,
  p: Record<string, unknown>,
  expectedOwner: string | null,
) {
  const cookie = (await cookies()).get(cookieName)?.value ?? "";
  const match = /^([0-9a-f]{64})\.([\w-]{43})$/.exec(cookie);
  if (!match) {
    if (action === "session" || action === "logout") return null;
    throw expired();
  }
  const [, key, token] = match;
  const saved = await openDatabase(
    key,
    mutations.has(action) ||
      ["logout", "deleteAccount", "upload", "deleteFile"].includes(action),
  );
  if (!saved) {
    if (action === "session" || action === "logout") {
      await clearSession();
      return null;
    }
    throw expired();
  }
  const { db, etag } = saved;
  try {
    const digest = hash(token);
    const user = db
      .prepare(
        "select id,username from account where exists(select 1 from sessions where digest=? and expires>?)",
      )
      .get(digest, Date.now());
    if (!user) {
      if (action === "session" || action === "logout") {
        await clearSession();
        return null;
      }
      throw expired();
    }
    if (action === "session") return user;
    const owner = String(user.id);
    if (expectedOwner !== owner)
      throw new RequestError(
        "Your account changed in another tab. Refresh this page.",
        409,
      );
    if (action === "logout") {
      db.prepare("delete from sessions where digest=?").run(digest);
      await commit(db, key, etag);
      await clearSession();
      return true;
    }
    if (action === "deleteAccount") {
      if (p.confirmation !== "DELETE MY UNIVERSE")
        throw new RequestError("Account deletion requires confirmation.");
      const credential = db.prepare("select salt,passhash from account").get()!;
      if (
        !timingSafeEqual(
          await derive(password.parse(p.password), String(credential.salt)),
          Buffer.from(String(credential.passhash), "hex"),
        )
      )
        throw invalid();
      // Marking the database first blocks concurrent edits until deletion is complete.
      db.exec("create table if not exists closing (requested integer)");
      const closing = await commit(db, key, etag);
      while (true) {
        const files = await list({ prefix: filePrefix(owner), limit: 100 });
        if (!files.blobs.length) break;
        await del(files.blobs.map((b) => b.url));
        if (!files.hasMore) break;
      }
      await del(path(key), { ifMatch: closing.etag });
      await clearSession();
      return true;
    }
    if (db.prepare("select name from sqlite_master where name='closing'").get())
      throw new RequestError(
        "Deletion was interrupted. Finish deleting your account in Settings.",
        409,
      );
    if (action === "upload") {
      const file = z
        .object({
          label: z.string().trim().min(1).max(160),
          folder: z.string().max(120),
          payload: z.string().max(4193000),
        })
        .parse(p);
      const bytes = Buffer.from(file.payload, "base64");
      if (
        bytes.length < 49 ||
        bytes.length > 3 * 1024 * 1024 ||
        bytes.subarray(0, 4).toString("hex") !== "43485201"
      )
        throw new RequestError("Choose an encrypted file smaller than 3 MiB.");
      const usage = db
        .prepare("select coalesce(sum(bytes),0) total from vault_files")
        .get()!;
      if (Number(usage.total) + bytes.length > 100 * 1024 * 1024)
        throw new RequestError("The 100 MiB vault allowance is full.", 413);
      const id = randomUUID();
      const result = await put(filePrefix(owner) + id, bytes, privateWrite);
      try {
        db.prepare("insert into vault_files values(?,?,?,?,?)").run(
          id,
          file.label,
          file.folder,
          bytes.length,
          new Date().toISOString(),
        );
        await commit(db, key, etag);
      } catch (err) {
        if (err instanceof RequestError) await del(result.url);
        throw err;
      }
      return true;
    }
    if (action === "download" || action === "deleteFile") {
      const id = z.uuid().parse(p.id);
      if (!db.prepare("select 1 from vault_files where id=?").get(id))
        throw new RequestError("File unavailable.", 404);
      const location = filePrefix(owner) + id;
      if (action === "download") {
        const obj = await get(location, privateRead);
        if (!obj?.stream) throw new RequestError("File unavailable.", 404);
        return new Response(obj.stream, {
          headers: {
            "Content-Type": "application/octet-stream",
            "Cache-Control": "private, no-store",
          },
        });
      }
      await del(location);
      db.prepare("delete from vault_files where id=?").run(id);
      await commit(db, key, etag);
      return true;
    }
    const result = ledger(db, action, p);
    if (mutations.has(action)) await commit(db, key, etag);
    return result;
  } finally {
    db.close();
  }
}
