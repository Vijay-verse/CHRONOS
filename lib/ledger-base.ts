import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { domains, relations, defaults, type Entity, type Prefs } from "./model";

export class RequestError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
const id = z.uuid();
const label = z.string().trim().min(1);
const domain = z.enum(domains);
const metadata = z
  .record(z.string().max(100), z.string().max(4000))
  .refine((obj) => JSON.stringify(obj).length <= 32000);
const record = z.object({
  id,
  title: label.max(240),
  content: z.string().max(64000),
  original: z.string().max(64000),
  kind: label.max(80),
  modules: z
    .array(domain)
    .max(8)
    .transform((xs) => Array.from(new Set(xs))),
  tags: z.array(label.max(120)).max(32),
  event_date: z.iso.date(),
  source: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(2000)]),
  details: metadata,
  ai_allowed: z.boolean(),
  archived: z.boolean(),
  revision: z.int().nonnegative(),
});
const edge = z.object({ from_id: id, to_id: id, relation: z.enum(relations) });
const preferences = z.object({
  name: z.string().max(80),
  chapter: z.string().max(160),
  theme: z.enum(["light", "dark"]),
  mirror_ai: z.boolean(),
  dashboard: z.array(domain).max(8),
});
const query = z.object({
  module: domain.optional(),
  search: z.string().max(1000).optional(),
  inbox: z.boolean().optional(),
  archived: z.boolean().optional(),
  from: z.union([z.literal(""), z.iso.date()]).optional(),
  to: z.union([z.literal(""), z.iso.date()]).optional(),
  tag: z.string().max(120).optional(),
  kind: z.string().max(80).optional(),
  asc: z.boolean().optional(),
  ai: z.boolean().optional(),
});
const offset = z.int().min(0).max(10000000);
export const mutations = new Set([
  "save",
  "remove",
  "addEdge",
  "editEdge",
  "removeEdge",
  "preferences",
  "restore",
  "oracleSources",
]);

export function initialize(db: DatabaseSync) {
  db.exec(`
  pragma foreign_keys=on;
  pragma secure_delete=on;
  create table account(id text primary key, username text unique not null, salt text not null, passhash text not null, recovery text not null, prefs text not null, ai_hour integer default 0, ai_calls integer default 0);
  create table sessions(digest text primary key, expires integer not null);
  create table entities(id text primary key, body text not null check(json_valid(body)), event_date text generated always as (body->>'event_date') stored, archived integer generated always as (body->>'archived') stored, revision integer generated always as (body->>'revision') stored);
  create index by_date on entities(archived,event_date desc,id);
  create virtual table terms using fts5(title,content,kind,details,tags,source);
  create trigger search_insert after insert on entities begin
     insert into terms(rowid,title,content,kind,details,tags,source) values (new.rowid,new.body->>'title',new.body->>'content',new.body->>'kind',new.body->>'details',new.body->>'tags',new.body->>'source');
  end;
  create trigger search_delete after delete on entities begin delete from terms where rowid=old.rowid; end;
  create trigger search_update after update on entities begin
     update terms set title=new.body->>'title',content=new.body->>'content',kind=new.body->>'kind',details=new.body->>'details',tags=new.body->>'tags',source=new.body->>'source' where rowid=new.rowid;
  end;
  create table versions(id integer primary key, entity_id text references entities(id) on delete cascade,revision integer not null,snapshot text not null,recorded_at text not null, unique(entity_id,revision));
  create table relationships(id text primary key,from_id text not null references entities(id) on delete cascade,to_id text not null references entities(id) on delete cascade, relation text not null,unique(from_id,to_id,relation),check(from_id<>to_id));
  create index inbound on relationships(to_id);
  create table vault_files(id text primary key,label text not null,folder text not null,bytes integer not null,created_at text not null);
  pragma user_version=1;
 `);
}
export function readPrefs(db: DatabaseSync): Prefs {
  const row = db.prepare("select prefs from account").get();
  return row ? JSON.parse(String(row.prefs)) : defaults;
}
function find(db: DatabaseSync, key: string): Entity | undefined {
  const r = db.prepare("select body from entities where id=?").get(key);
  return r ? JSON.parse(String(r.body)) : undefined;
}
function save(
  db: DatabaseSync,
  value: unknown,
  restore = false,
  retry = false,
) {
  const input = record.parse(value);
  const old = find(db, input.id);
  if (restore && old) return;
  // A connection can drop after the server commits but before the browser
  // receives the acknowledgement. Only accept an exact replay of that edit.
  if (
    retry &&
    old &&
    old.revision === input.revision + 1 &&
    isDeepStrictEqual(record.parse(old), {
      ...input,
      revision: old.revision,
      original: old.original,
    })
  )
    return old;
  if (!restore && input.revision !== (old?.revision || 0))
    throw new RequestError(
      "This record has changed. Reopen it before editing.",
      409,
    );
  const now = new Date().toISOString();
  const created = restore
    ? z.iso.datetime({ offset: true }).safeParse((value as Entity).created_at)
    : null;
  const e = {
    ...input,
    created_at: old?.created_at ?? (created?.success ? created.data : now),
    updated_at: now,
    revision: (old?.revision || 0) + 1,
    original: old?.original ?? input.original,
    ai_allowed: restore ? false : input.ai_allowed,
  };
  if (old) {
    db.prepare(
      "insert into versions(entity_id,revision,snapshot,recorded_at) values(?,?,?,?)",
    ).run(old.id, old.revision, JSON.stringify(old), now);
    db.prepare("update entities set body=? where id=?").run(
      JSON.stringify(e),
      e.id,
    );
  } else
    db.prepare("insert into entities(id,body) values(?,?)").run(
      e.id,
      JSON.stringify(e),
    );
  return e;
}
function search(db: DatabaseSync, p: Record<string, unknown>) {
  const f = query.parse(p.filter);
  const where = ["archived=?"];
  const args: (string | number)[] = [Number(!!f.archived)];
  if (f.module) {
    where.push(
      "exists(select 1 from json_each(body,'$.modules') where value=?)",
    );
    args.push(f.module);
  }
  if (f.inbox) where.push("json_array_length(body,'$.modules')=0");
  if (f.from) {
    where.push("event_date>=?");
    args.push(f.from);
  }
  if (f.to) {
    where.push("event_date<=?");
    args.push(f.to);
  }
  if (f.tag) {
    where.push(
      "exists(select 1 from json_each(body,'$.tags') where value=? collate nocase)",
    );
    args.push(f.tag);
  }
  if (f.kind) {
    where.push("body->>'kind'=?");
    args.push(f.kind);
  }
  if (f.ai) {
    where.push("body->>'ai_allowed'=1 AND archived=0");
    if (!readPrefs(db).mirror_ai)
      where.push(
        "not exists(select 1 from json_each(body,'$.modules') where value='Mirror')",
      );
  }
  if (f.search?.trim()) {
    const words = f.search
      .match(/[\p{L}\p{N}]+/gu)
      ?.filter((x) => x.toUpperCase() !== "OR")
      .slice(0, 20);
    if (!words?.length) return [];
    const term = words.map((w) => '"' + w + '"*').join(f.ai ? " OR " : " AND ");
    where.push("rowid in (select rowid from terms where terms match ?)");
    args.push(term);
  }
  const order = f.asc ? "asc" : "desc";
  const rows = db
    .prepare(
      "select body from entities where " +
        where.join(" and ") +
        " order by event_date " +
        order +
        ",id " +
        order +
        " limit ? offset ?",
    )
    .all(
      ...args,
      z.int().min(1).max(400).parse(p.limit),
      offset.parse(p.offset),
    );
  return rows.map((r) => JSON.parse(String(r.body)));
}
function addEdge(db: DatabaseSync, v: unknown, restore = false) {
  const e = edge.parse(v);
  if (e.from_id === e.to_id)
    throw new RequestError("Choose a different record.");
  const res = db
    .prepare(
      "insert into relationships values(?,?,?,?) on conflict(from_id,to_id,relation) do nothing",
    )
    .run(randomUUID(), e.from_id, e.to_id, e.relation);
  if (!res.changes && !restore)
    throw new RequestError("This connection already exists.", 409);
}
function report(db: DatabaseSync, p: Record<string, unknown>) {
  const start = z.iso.date().nullable().parse(p.start_day) ?? "0001-01-01",
    end = z.iso.date().parse(p.end_day);
  const base =
    " from entities where not archived and event_date between ? and ? ";
  const summary = db
    .prepare(
      "select count(*) total, coalesce(sum(max(0,cast(json_extract(body,'$.details.Minutes') as integer))),0) minutes, count(*) filter(where json_extract(body,'$.details.Status')='Complete' and exists(select 1 from json_each(body,'$.modules') where value='Compass')) complete" +
        base,
    )
    .get(start, end);
  return {
    ...summary,
    months: db
      .prepare(
        "select substr(event_date,1,7) month,count(*) records" +
          base +
          "group by month order by month",
      )
      .all(start, end),
    kinds: db
      .prepare(
        "select body->>'kind' kind,count(*) records" +
          base +
          "group by kind order by records desc",
      )
      .all(start, end),
  };
}
export function ledger(
  db: DatabaseSync,
  action: string,
  p: Record<string, unknown>,
): unknown {
  switch (action) {
    case "search":
      return search(db, p);
    case "save":
      return save(db, p.record, false, p.retry === true);
    case "remove": {
      const result = db
        .prepare("delete from entities where id=? and revision=?")
        .run(id.parse(p.id), z.int().positive().parse(p.revision));
      if (!result.changes)
        throw new RequestError(
          "Reopen the current revision before deleting.",
          409,
        );
      return true;
    }
    case "profile":
      return readPrefs(db);
    case "preferences":
      db.prepare("update account set prefs=?").run(
        JSON.stringify(preferences.parse(p.prefs)),
      );
      return true;
    case "overview": {
      const day = z.iso.date().parse(p.day);
      const items = db
        .prepare(
          `
        with schedule as (
          select body,event_date,
           case when coalesce(body->>'$.details.Status','') <> 'Complete' and exists(select 1 from json_each(body,'$.modules') where value='Compass')
           then nullif(body->>'$.details."Due date"','') end due,
           case when exists(select 1 from json_each(body,'$.modules') where value='Atlas')
              and length(body->>'$.details."Recall question"')>0 and length(body->>'$.details."Recall answer"')>0
           then coalesce(nullif(body->>'$.details."Next review"',''),:day) end review,
           case when exists(select 1 from json_each(body,'$.modules') where value='Horizon') and coalesce(body->>'$.details.Status','')<>'Revisited'
           then nullif(body->>'$.details."Revisit date"','') end revisit
          from entities where archived=0
        )
        select body from schedule where due<=date(:day,'+7 days') or review<=:day or revisit<=:day
        order by min(coalesce(due,'9999-12-31'),coalesce(review,'9999-12-31'),coalesce(revisit,'9999-12-31')),event_date desc limit 6
      `,
        )
        .all({ day });
      return {
        counts: ledger(db, "counts", {}),
        agenda: items.map((item) => JSON.parse(String(item.body))),
      };
    }
    case "counts":
      return db
        .prepare(
          "select m.value as module,count(*) total from entities e,json_each(e.body,'$.modules') m where not e.archived group by m.value",
        )
        .all();
    case "history":
      return db
        .prepare(
          "select revision,snapshot from versions where entity_id=? order by revision desc limit 100",
        )
        .all(id.parse(p.id))
        .map((r) => ({ ...r, snapshot: JSON.parse(String(r.snapshot)) }));
    case "edges": {
      const keys = JSON.stringify(z.array(id).max(10000).parse(p.ids));
      return db
        .prepare(
          "select * from relationships where from_id in (select value from json_each(?)) and to_id in (select value from json_each(?)) limit 1200",
        )
        .all(keys, keys);
    }
    case "addEdge":
      addEdge(db, p);
      return true;
    case "editEdge":
      db.prepare("update relationships set relation=? where id=?").run(
        z.enum(relations).parse(p.relation),
        id.parse(p.id),
      );
      return true;
    case "removeEdge":
      db.prepare("delete from relationships where id=?").run(id.parse(p.id));
      return true;
    case "report":
      return report(db, p);
    case "files":
      return db
        .prepare(
          "select * from vault_files order by created_at desc,id limit 50 offset ?",
        )
        .all(offset.parse(p.offset));
    case "export": {
      const table = z
        .enum(["entities", "relationships", "versions", "vault_files"])
        .parse(p.table);
      const list = db
        .prepare("select * from " + table + " order by id limit 40 offset ?")
        .all(offset.parse(p.offset));
      return list.map((r) =>
        table === "entities"
          ? JSON.parse(String(r.body))
          : table === "versions"
            ? { ...r, snapshot: JSON.parse(String(r.snapshot)) }
            : r,
      );
    }
    case "restore": {
      const backup = z
        .object({
          format: z.literal("chronos/1"),
          entities: z.array(z.unknown()).max(10000),
          relationships: z.array(edge).max(20000),
        })
        .parse(p.backup);
      db.exec("begin");
      try {
        for (const item of backup.entities) save(db, item, true);
        for (const item of backup.relationships) addEdge(db, item, true);
        db.exec("commit");
      } catch (e) {
        db.exec("rollback");
        throw e;
      }
      return true;
    }
    case "oracleSources": {
      const ids = z.array(id).min(1).max(8).parse(p.ids);
      const mirror = readPrefs(db).mirror_ai;
      const rows = ids.map((key) => {
        const e = find(db, key);
        if (
          !e ||
          !e.ai_allowed ||
          e.archived ||
          (!mirror && e.modules.includes("Mirror"))
        )
          throw new RequestError(
            "Review the source permissions and search again.",
            403,
          );
        return {
          id: e.id,
          title: e.title,
          event_date: e.event_date,
          content: e.content.slice(0, 2000),
        };
      });
      const hour = Math.floor(Date.now() / 3600000);
      const r = db
        .prepare(
          "update account set ai_calls=case when ai_hour=? then ai_calls+1 else 1 end,ai_hour=? where ai_hour!=? or ai_calls<10",
        )
        .run(hour, hour, hour);
      if (!r.changes)
        throw new RequestError(
          "The hourly generation limit has been reached.",
          429,
        );
      return rows;
    }
    default:
      throw new RequestError("Unknown operation.");
  }
}
