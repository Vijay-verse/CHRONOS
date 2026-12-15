import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
test("PostgreSQL policies, revisions, isolation, restore, reports and deletion", async (t) => {
  const db = new PGlite();
  try {
    await db.exec(
      `create role authenticated;create role anon;create role service_role bypassrls;create schema auth;create schema storage;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.uid',true),'')::uuid$$;grant usage on schema auth,storage to authenticated,anon;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid() primary key,bucket_id text,name text,metadata jsonb);alter table storage.objects enable row level security;grant select,insert,delete on storage.objects to authenticated;`,
    );
    for (const folder of ["supabase/legacy", "supabase/migrations"]) {
      for (const f of (await readdir(folder)).sort())
        await db.exec(await readFile(folder + "/" + f, "utf8"));
    }
    await t.test(
      "server-only account isolation and stale-write protection",
      async () => {
        await db.exec(
          await readFile(
            "supabase/tests/chronos_account_isolation.sql",
            "utf8",
          ),
        );
        await db.exec("set role anon");
        await assert.rejects(
          db.query("select public.chronos_read_account('abc')"),
          /permission denied/,
        );
        await db.exec("set role authenticated");
        await assert.rejects(
          db.query("select * from public.chronos_entries"),
          /permission denied/,
        );
        await assert.rejects(
          db.query("select * from public.chronos_accounts"),
          /permission denied/,
        );
        await db.exec("reset role");
      },
    );
    const a = crypto.randomUUID(),
      b = crypto.randomUUID(),
      e = crypto.randomUUID(),
      f = crypto.randomUUID(),
      other = crypto.randomUUID();
    await db.query("insert into auth.users values ($1),($2)", [a, b]);
    await db.exec("set role authenticated");
    const user = (u) => db.query("select set_config('app.uid',$1,false)", [u]);
    await user(a);
    await t.test(
      "capture, shared module display and original preservation",
      async () => {
        await db.query(
          "insert into entities(id,title,content,original,modules,details) values($1,'A book','First text','First text',array['Atlas','Mirror'],'{\"Minutes\":\"30\"}'),($2,'A goal','Run','Run',array['Compass'],'{}')",
          [e, f],
        );
        assert.equal(
          (
            await db.query(
              "select count(*)::int as n from entities where modules @> array['Atlas']",
            )
          ).rows[0].n,
          1,
        );
        await db.query(
          "update entities set content='Second text',original='Changed' where id=$1",
          [e],
        );
        const r = (
          await db.query("select original,revision from entities where id=$1", [
            e,
          ])
        ).rows[0];
        assert.deepEqual(r, { original: "First text", revision: 2 });
        assert.equal(
          (await db.query("select revision from versions")).rows[0].revision,
          1,
        );
        await db.query(
          "insert into relationships(from_id,to_id,relation) values($1,$2,'Supports')",
          [e, f],
        );
        const report = (await db.query("select activity_report() as r")).rows[0]
          .r;
        assert.equal(report.total, 2);
        assert.equal(report.minutes, 30);
      },
    );
    await t.test(
      "database denies cross-account reads, writes, relationships and file paths",
      async () => {
        await user(b);
        assert.equal((await db.query("select * from entities")).rows.length, 0);
        assert.equal((await db.query("select * from versions")).rows.length, 0);
        assert.equal(
          (await db.query("select * from relationships")).rows.length,
          0,
        );
        assert.equal(
          (
            await db.query(
              "update entities set title='invalid' where id=$1 returning id",
              [e],
            )
          ).rows.length,
          0,
        );
        await assert.rejects(
          db.query(
            "insert into entities(owner_id,title) values($1,'wrong owner')",
            [a],
          ),
        );
        await db.query("insert into entities(id,title) values($1,'Mine')", [
          other,
        ]);
        await assert.rejects(
          db.query(
            "insert into relationships(from_id,to_id,relation) values($1,$2,'Supports')",
            [other, e],
          ),
        );
        await assert.rejects(
          db.query(
            "insert into storage.objects(bucket_id,name) values('chronos-vault',$1)",
            [a + "/private"],
          ),
        );
        await user(a);
        await db.query(
          "insert into storage.objects(bucket_id,name) values('chronos-vault',$1)",
          [a + "/private"],
        );
        await user(b);
        assert.equal(
          (await db.query("select * from storage.objects")).rows.length,
          0,
        );
        await user(a);
      },
    );
    await t.test("rate limit is per account", async () => {
      for (let i = 0; i < 10; i++)
        assert.equal(
          (await db.query("select reserve_ai_call() as ok")).rows[0].ok,
          true,
        );
      assert.equal(
        (await db.query("select reserve_ai_call() as ok")).rows[0].ok,
        false,
      );
    });
    await t.test(
      "restore is atomic, retryable and imported AI access is off",
      async () => {
        const record = {
          id: crypto.randomUUID(),
          title: "Restored",
          content: "text",
          original: "original",
          kind: "Note",
          modules: ["Atlas"],
          tags: [],
          event_date: "2026-12-01",
          source: "",
          details: {},
          archived: false,
          ai_allowed: true,
        };
        const backup = {
          format: "chronos/1",
          entities: [record],
          relationships: [],
        };
        const restore = (x) =>
          db.query("select restore_universe($1::jsonb) as n", [
            JSON.stringify(x),
          ]);
        assert.equal((await restore(backup)).rows[0].n, 1);
        assert.equal((await restore(backup)).rows[0].n, 0);
        assert.equal(
          (
            await db.query("select ai_allowed from entities where id=$1", [
              record.id,
            ])
          ).rows[0].ai_allowed,
          false,
        );
        const id = crypto.randomUUID();
        await assert.rejects(
          restore({
            ...backup,
            entities: [{ ...record, id }],
            relationships: [
              { from_id: id, to_id: other, relation: "Supports" },
            ],
          }),
        );
        assert.equal(
          (await db.query("select id from entities where id=$1", [id])).rows
            .length,
          0,
        );
      },
    );
    await t.test(
      "deletion requires confirmation, cleared vault, and only deletes current owner",
      async () => {
        await assert.rejects(db.query("select delete_my_account('wrong')"));
        await assert.rejects(
          db.query("select delete_my_account('DELETE MY UNIVERSE')"),
        );
        await db.exec("delete from storage.objects");
        await db.query("select delete_my_account('DELETE MY UNIVERSE')");
        assert.equal((await db.query("select * from entities")).rows.length, 0);
        await user(b);
        assert.equal((await db.query("select * from entities")).rows.length, 1);
      },
    );
    await t.test("anonymous access is denied", async () => {
      await db.exec("reset role;set role anon");
      await assert.rejects(db.query("select * from entities"));
      await assert.rejects(
        db.query("select delete_my_account('DELETE MY UNIVERSE')"),
      );
    });
  } finally {
    await db.close();
  }
});
