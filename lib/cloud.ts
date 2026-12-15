import { createClient } from "@supabase/supabase-js";
import type { Entity, Edge, Domain } from "./model";
import { call } from "./account";
import { clean } from "./model";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const db = url && key ? createClient(url, key) : null;
export const fields =
  "id,title,content,original,kind,modules,tags,event_date,source,details,ai_allowed,archived,revision,created_at,updated_at";
export function client() {
  if (!db) throw Error("Account services are awaiting database configuration.");
  return db;
}
export type Filter = {
  module?: Domain;
  search?: string;
  inbox?: boolean;
  archived?: boolean;
  from?: string;
  to?: string;
  tag?: string;
  kind?: string;
  asc?: boolean;
  ai?: boolean;
  mirror?: boolean;
};
export async function page(
  f: Filter = {},
  offset = 0,
  limit = 40,
): Promise<Entity[]> {
  if (!db) return call<Entity[]>("search", { filter: f, offset, limit });
  let q = client().from("entities").select(fields).eq("archived", !!f.archived);
  if (f.module) q = q.contains("modules", [f.module]);
  if (f.inbox) q = q.eq("modules", "{}");
  if (f.search?.trim())
    q = q.textSearch("search_vector", f.search.trim(), {
      type: "websearch",
      config: "simple",
    });
  if (f.from) q = q.gte("event_date", f.from);
  if (f.to) q = q.lte("event_date", f.to);
  if (f.tag) q = q.contains("tags", [f.tag]);
  if (f.kind) q = q.eq("kind", f.kind);
  if (f.ai) {
    q = q.eq("ai_allowed", true);
    if (!f.mirror) q = q.not("modules", "cs", "{Mirror}");
  }
  const { data, error } = await q
    .order("event_date", { ascending: !!f.asc })
    .order("id", { ascending: !!f.asc })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return data as Entity[];
}
export async function writeEntity(e: Entity) {
  const payload = clean(e);
  if (!db)
    return call<Entity>("save", {
      record: { ...payload, revision: e.revision },
    });
  const s = client();
  const result = await (
    e.revision
      ? s
          .from("entities")
          .update(payload)
          .eq("id", e.id)
          .eq("revision", e.revision)
      : s.from("entities").insert(payload)
  )
    .select(fields)
    .maybeSingle();
  if (result.error) throw result.error;
  if (!result.data)
    throw Error(
      "This record changed on another device. Reopen the current version before editing.",
    );
  return result.data as Entity;
}
export async function edgePage(ids: string[]): Promise<Edge[]> {
  if (!ids.length) return [];
  if (!db) return call<Edge[]>("edges", { ids });
  const { data, error } = await client()
    .from("relationships")
    .select("id,from_id,to_id,relation")
    .in("from_id", ids)
    .in("to_id", ids)
    .limit(1200);
  if (error) throw error;
  return data as Edge[];
}
export function message(e: unknown) {
  if (typeof e === "object" && e && "message" in e) return String(e.message);
  return "The request could not be completed. Try again.";
}
