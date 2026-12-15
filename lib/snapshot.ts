import type { DatabaseSync, SQLInputValue } from "node:sqlite";

// Only these application columns cross the boundary. FTS, generated columns,
// indexes and triggers are built by initialize() in request-scoped memory.
const columns = {
  account: [
    "id",
    "username",
    "salt",
    "passhash",
    "recovery",
    "prefs",
    "ai_hour",
    "ai_calls",
  ],
  sessions: ["digest", "expires"],
  versions: ["id", "entity_id", "revision", "snapshot", "recorded_at"],
  relationships: ["id", "from_id", "to_id", "relation"],
  vault_files: ["id", "label", "folder", "bytes", "created_at"],
};
type Table = keyof typeof columns;
type Row = Record<string, SQLInputValue>;
type State = Record<Table, Row[]> & { closing: boolean };
export type Snapshot = {
  state: State;
  entries: Record<string, Record<string, unknown>>;
};
const tables = Object.keys(columns) as Table[];

export function snapshot(db: DatabaseSync): Snapshot {
  const state = {} as State;
  for (const table of tables) {
    const fields = columns[table];
    state[table] = db
      .prepare(
        "select " +
          fields.join(",") +
          " from " +
          table +
          " order by " +
          fields[0],
      )
      .all()
      .map((row) => ({ ...row }));
  }
  if (state.account.length !== 1) throw Error("Unexpected account count");
  state.closing = !!db
    .prepare("select 1 from sqlite_master where name='closing'")
    .get();
  const entries = Object.fromEntries(
    db
      .prepare("select id,body from entities")
      .all()
      .map((row) => [String(row.id), JSON.parse(String(row.body))]),
  );
  return { state, entries };
}

export function hydrate(db: DatabaseSync, { state, entries }: Snapshot) {
  if (state.account.length !== 1) throw Error("Invalid account state");
  db.exec("begin");
  try {
    const entity = db.prepare("insert into entities(id,body) values (?,?)");
    for (const [id, record] of Object.entries(entries)) {
      if (record.id !== id) throw Error("Mismatched entry ID");
      entity.run(id, JSON.stringify(record));
    }
    for (const table of tables) {
      const fields = columns[table];
      const insert = db.prepare(
        "insert into " +
          table +
          "(" +
          fields.join(",") +
          ") values (" +
          fields.map(() => "?").join(",") +
          ")",
      );
      for (const row of state[table])
        insert.run(...fields.map((field) => row[field]));
    }
    if (state.closing) db.exec("create table closing(requested integer)");
    db.exec("commit");
  } catch (error) {
    db.exec("rollback");
    throw error;
  }
}
