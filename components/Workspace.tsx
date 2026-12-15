"use client";
import { useState, useEffect, useCallback } from "react";
import { type Account, call, signOut } from "@/lib/account";
import {
  Search,
  Plus,
  PanelLeftClose,
  Menu,
  LogOut,
  Cloud,
  CloudOff,
  ChevronRight,
} from "lucide-react";
import { Brand } from "./Brand";
import { Glyph, icons, type Screen } from "./Icons";
import Modal from "./Modal";
import Editor from "./Editor";
import Dashboard, { RecordList } from "./Dashboard";
import Collection from "./Collection";
import Graph from "./Graph";
import Oracle from "./Oracle";
import Vault from "./Vault";
import Settings from "./Settings";
import Observatory from "./Observatory";
import {
  domains,
  today,
  catalog,
  blank,
  defaults,
  demoRecords,
  demoEdges,
  relations,
  type Entity,
  type Edge,
  type Domain,
  type Prefs,
} from "@/lib/model";
import {
  client,
  db,
  page,
  writeEntity,
  edgePage,
  message,
  type Filter,
} from "@/lib/cloud";
import { storeDraft, draftKeys, loadDraft, dropDraft } from "@/lib/drafts";
const navigation: [string, Screen[]][] = [
  ["WORKSPACE", ["Universe", "Inbox", "Timeline"]],
  [
    "LIFE DOMAINS",
    [
      "Genesis",
      "Atlas",
      "Archive",
      "Ascend",
      "Compass",
      "Horizon",
      "Mirror",
      "Legacy",
    ],
  ],
  ["EXPLORATION", ["Nexus", "Oracle", "Vault", "Observatory"]],
];
const captions: Partial<Record<Screen, string>> = {
  Universe: "Your personal universe",
  Inbox: "Thoughts awaiting a home in your universe.",
  Timeline: "Your life in recorded moments.",
  Nexus: "Explore the relationships between your records.",
  Oracle: "Find answers grounded in your recorded universe.",
  Vault: "Private, encrypted file storage.",
  Observatory: "A view of your recorded activity over time.",
  Settings: "Your profile, preferences, and data.",
};
function matches(e: Entity, f: Filter) {
  const q = f.search?.toLowerCase().trim();
  return (
    e.archived === !!f.archived &&
    (!f.module || e.modules.includes(f.module)) &&
    (!f.kind || e.kind === f.kind) &&
    (!f.inbox || e.modules.length === 0) &&
    (!q ||
      [e.title, e.content, e.kind, ...e.tags]
        .join(" ")
        .toLowerCase()
        .includes(q)) &&
    (!f.from || e.event_date >= f.from) &&
    (!f.to || e.event_date <= f.to) &&
    (!f.tag || e.tags.includes(f.tag))
  );
}
export default function Workspace({
  user,
  demo,
  initial,
  exit,
}: {
  user: Account | null;
  demo: boolean;
  initial?: Domain;
  exit: () => void;
}) {
  const [screen, setScreen] = useState<Screen>(initial || "Universe"),
    [collapsed, setCollapsed] = useState(false),
    [mobile, setMobile] = useState(false),
    [prefs, setPrefs] = useState<Prefs>({
      ...defaults,
      ...(demo ? { name: "Explorer", chapter: "A season of curiosity" } : {}),
    }),
    [sample, setSample] = useState<Entity[]>(() => (demo ? demoRecords() : [])),
    [sampleEdges, setSampleEdges] = useState<Edge[]>(() =>
      demo ? demoEdges(sample) : [],
    ),
    [sampleHistory, setSampleHistory] = useState<
      Record<string, { revision: number; snapshot: Entity }[]>
    >({}),
    [items, setItems] = useState<Entity[]>([]),
    [edges, setEdges] = useState<Edge[]>([]),
    [counts, setCounts] = useState<Partial<Record<Domain, number>>>({}),
    [agenda, setAgenda] = useState<Entity[]>([]),
    [filter, setFilter] = useState<Filter>({}),
    [loaded, setLoaded] = useState(40),
    [more, setMore] = useState(false),
    [loading, setLoading] = useState(true),
    [tick, setTick] = useState(0),
    [error, setError] = useState(""),
    [editor, setEditor] = useState<Entity | null>(null),
    [palette, setPalette] = useState(false),
    [q, setQ] = useState(""),
    [hits, setHits] = useState<Entity[]>([]),
    [online, setOnline] = useState(true),
    [edgeEdit, setEdgeEdit] = useState<Edge | null>(null),
    [deleteEdge, setDeleteEdge] = useState(false),
    [drafts, setDrafts] = useState<string[]>([]),
    [draftKey, setDraftKey] = useState(""),
    [draftPass, setDraftPass] = useState(""),
    [draftBeingEdited, setDraftBeingEdited] = useState(""),
    [draftError, setDraftError] = useState(""),
    [pending, setPending] = useState(false);

  const owner = user?.id;
  const go = useCallback(
    (s: Screen) => {
      setScreen(s);
      setFilter({});
      setLoaded(40);
      setMobile(false);
      setPalette(false);
      setError("");
      window.scrollTo(0, 0);
    },
    [setScreen, setFilter, setLoaded, setMobile, setPalette, setError],
  );
  const capture = useCallback(() => {
    setEditor(
      blank(
        domains.includes(screen as Domain) ? (screen as Domain) : undefined,
      ),
    );
    setDraftBeingEdited("");
    setMobile(false);
    setPalette(false);
  }, [screen, setEditor, setDraftBeingEdited, setMobile, setPalette]);
  const refresh = useCallback(() => setTick((x) => x + 1), [setTick]);
  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) refresh();
    };
    const focus = () => {
      if (
        !demo &&
        document.visibilityState === "visible" &&
        !document.querySelector("dialog[open]")
      )
        refresh();
    };
    document.addEventListener("visibilitychange", focus);
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", on);
      document.removeEventListener("visibilitychange", focus);
    };
  }, [demo, refresh]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette(true);
        setQ("");
      }
      if (
        e.key.toLowerCase() === "n" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(
          (e.target as HTMLElement).tagName,
        )
      ) {
        e.preventDefault();
        capture();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [capture]);
  useEffect(() => {
    if (demo) return;
    let live = true;
    if (!db) {
      call<Prefs>("profile")
        .then((v) => {
          if (live) setPrefs(v);
        })
        .catch((e) => {
          if (live) setError(message(e));
        });
      return () => {
        live = false;
      };
    }
    client()
      .from("preferences")
      .select("name,chapter,theme,mirror_ai,dashboard")
      .maybeSingle()
      .then(({ data, error }) => {
        if (live) {
          if (error) setError(error.message);
          else if (data)
            setPrefs({
              ...defaults,
              ...data,
              dashboard: data.dashboard.filter((m: Domain) =>
                domains.includes(m),
              ),
            });
        }
      });
    return () => {
      live = false;
    };
  }, [demo]);
  useEffect(() => {
    let live = true;
    if (demo) {
      const c: Partial<Record<Domain, number>> = {};
      sample
        .filter((e) => !e.archived)
        .forEach((e) => e.modules.forEach((m) => (c[m] = (c[m] || 0) + 1)));
      setCounts(c);
      return;
    }
    if (!db) {
      call<{ counts: { module: string; total: number }[]; agenda: Entity[] }>(
        "overview",
        { day: today() },
      )
        .then((v) => {
          if (live) {
            setAgenda(v.agenda);
            setCounts(
              Object.fromEntries(v.counts.map((x) => [x.module, x.total])),
            );
          }
        })
        .catch((e) => {
          if (live) setError(message(e));
        });
      return () => {
        live = false;
      };
    }
    client()
      .rpc("universe_counts")
      .then(({ data, error }) => {
        if (live) {
          if (error) setError(error.message);
          else
            setCounts(
              Object.fromEntries(
                (data || []).map((r: { module: string; total: number }) => [
                  r.module,
                  Number(r.total),
                ]),
              ),
            );
        }
      });
    return () => {
      live = false;
    };
  }, [demo, sample, tick]);
  const f: Filter = {
    ...filter,
    module: domains.includes(screen as Domain)
      ? (screen as Domain)
      : screen === "Timeline"
        ? filter.module
        : undefined,
    inbox: screen === "Inbox",
  };
  const filterKey = JSON.stringify(f);
  useEffect(() => {
    let live = true;
    if (["Settings", "Oracle", "Vault", "Observatory"].includes(screen)) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const t = setTimeout(
      async () => {
        try {
          const params: Filter = JSON.parse(filterKey);
          let rows: Entity[] = [];
          if (demo)
            rows = sample
              .filter((e) => matches(e, params))
              .sort(
                (a, b) =>
                  (params.asc ? 1 : -1) *
                  (a.event_date.localeCompare(b.event_date) ||
                    a.id.localeCompare(b.id)),
              )
              .slice(0, loaded + 1);
          else {
            for (let start = 0; start <= loaded; start += 200) {
              const chunk = await page(
                params,
                start,
                Math.min(200, loaded + 1 - start),
              );
              rows.push(...chunk);
              if (chunk.length < 200) break;
            }
          }
          if (!live) return;
          const list = rows.slice(0, loaded);
          const graph =
            screen === "Nexus"
              ? demo
                ? sampleEdges.filter(
                    (e) =>
                      list.some((r) => r.id === e.from_id) &&
                      list.some((r) => r.id === e.to_id),
                  )
                : await edgePage(list.map((e) => e.id))
              : [];
          if (live) {
            setItems(list);
            setMore(rows.length > loaded);
            setEdges(graph);
          }
        } catch (e) {
          if (live) {
            setError(message(e));
            setItems([]);
            setEdges([]);
          }
        } finally {
          if (live) setLoading(false);
        }
      },
      filter.search ? 180 : 0,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [
    demo,
    sample,
    sampleEdges,
    screen,
    filterKey,
    filter.search,
    tick,
    loaded,
  ]);
  useEffect(() => {
    if (!owner || screen !== "Inbox") return;
    let live = true;
    draftKeys(owner)
      .then((x) => {
        if (live) setDrafts(x);
      })
      .catch((x) => setError(message(x)));
    return () => {
      live = false;
    };
  }, [owner, screen, tick]);
  const lookup = useCallback(
    async (s: string) =>
      demo
        ? sample.filter((e) => matches(e, { search: s })).slice(0, 30)
        : page({ search: s }, 0, 30),
    [demo, sample],
  );
  useEffect(() => {
    if (!palette) return;
    let live = true;
    const t = setTimeout(
      () =>
        lookup(q)
          .then((x) => {
            if (live) setHits(x);
          })
          .catch((x) => {
            if (live) setError(message(x));
          }),
      180,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, palette, lookup]);
  const history = useCallback(
    async (e: Entity) => {
      if (demo) return sampleHistory[e.id] || [];
      if (!db)
        return call<{ revision: number; snapshot: Entity }[]>("history", {
          id: e.id,
        });
      const { data, error } = await client()
        .from("versions")
        .select("revision,snapshot")
        .eq("entity_id", e.id)
        .order("revision", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data;
    },
    [demo, sampleHistory],
  );
  const save = async (e: Entity) => {
    if (demo) {
      const previous = sample.find((x) => x.id === e.id);
      if (previous)
        setSampleHistory((v) => ({
          ...v,
          [e.id]: [
            { revision: previous.revision, snapshot: previous },
            ...(v[e.id] || []),
          ],
        }));
      const record = {
        ...e,
        original: previous?.original ?? e.content,
        revision: (previous?.revision || 0) + 1,
        updated_at: new Date().toISOString(),
      };
      setSample((v) => [record, ...v.filter((x) => x.id !== e.id)]);
    } else {
      await writeEntity(e);
      if (draftBeingEdited) {
        await dropDraft(draftBeingEdited);
        setDraftBeingEdited("");
      }
    }
    refresh();
  };
  async function remove(e: Entity) {
    if (demo) {
      setSample((v) => v.filter((x) => x.id !== e.id));
      setSampleEdges((v) =>
        v.filter((x) => x.from_id !== e.id && x.to_id !== e.id),
      );
    } else if (!db) {
      await call("remove", { id: e.id, revision: e.revision });
    } else {
      const { data, error } = await client()
        .from("entities")
        .delete()
        .eq("id", e.id)
        .eq("revision", e.revision)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw Error("The record changed. Reopen it and try again.");
    }
    refresh();
  }
  async function connect(a: string, b: string, r: string) {
    if (demo) {
      if (
        sampleEdges.some(
          (e) => e.from_id === a && e.to_id === b && e.relation === r,
        )
      )
        throw Error("This connection already exists.");
      setSampleEdges((v) => [
        ...v,
        { id: crypto.randomUUID(), from_id: a, to_id: b, relation: r },
      ]);
    } else if (!db) {
      await call("addEdge", { from_id: a, to_id: b, relation: r });
    } else {
      const { error } = await client()
        .from("relationships")
        .insert({ from_id: a, to_id: b, relation: r });
      if (error) throw error;
    }
    refresh();
  }
  async function editRelationship() {
    if (!edgeEdit) return;
    setPending(true);
    try {
      if (demo)
        setSampleEdges((v) =>
          deleteEdge
            ? v.filter((e) => e.id !== edgeEdit.id)
            : v.map((e) => (e.id === edgeEdit.id ? edgeEdit : e)),
        );
      else if (!db)
        await call(deleteEdge ? "removeEdge" : "editEdge", edgeEdit);
      else {
        const q = client().from("relationships");
        const { error } = await (
          deleteEdge ? q.delete() : q.update({ relation: edgeEdit.relation })
        ).eq("id", edgeEdit.id);
        if (error) throw error;
      }
      setEdgeEdit(null);
      refresh();
    } catch (e) {
      setError(message(e));
    } finally {
      setPending(false);
    }
  }
  async function apply(p: Prefs) {
    if (!demo && !db) await call("preferences", { prefs: p });
    else if (!demo) {
      const { error } = await client()
        .from("preferences")
        .upsert({ owner_id: owner, ...p });
      if (error) throw error;
    }
    setPrefs(p);
  }
  const isCollection =
    domains.includes(screen as Domain) ||
    screen === "Inbox" ||
    screen === "Timeline";
  const edit = (e: Entity) => {
    setDraftBeingEdited("");
    setEditor(e);
    setPalette(false);
  };
  return (
    <div
      className={
        "workspace " +
        (prefs.theme === "light" ? "light " : "") +
        (collapsed ? "collapsed " : "") +
        (mobile ? "nav-open" : "")
      }
    >
      {mobile && (
        <button
          aria-label="Close navigation"
          className="scrim"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className="sidebar">
        <button
          className="side-brand"
          aria-label="Go to Universe"
          onClick={() => go("Universe")}
        >
          <Brand />
        </button>
        <nav>
          {navigation.map(([group, links]) => (
            <div className="nav-group" key={group}>
              <small>{group}</small>
              {links.map((l) => (
                <button
                  key={l}
                  title={l}
                  aria-label={l}
                  aria-current={screen === l ? "page" : undefined}
                  onClick={() => go(l)}
                  className={screen === l ? "current" : ""}
                >
                  <Glyph name={l} />
                  <span>{l}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="side-bottom">
          <button title="Settings" onClick={() => go("Settings")}>
            <Glyph name="Settings" />
            <span>Settings</span>
          </button>
          <button
            title={demo ? "Exit demo" : "Sign out"}
            onClick={async () => {
              if (demo) exit();
              else if (!db) {
                try {
                  await signOut();
                } catch (e) {
                  setError(message(e));
                }
              } else {
                const r = await client().auth.signOut();
                if (r.error) setError(r.error.message);
              }
            }}
          >
            <LogOut size={17} />
            <span>{demo ? "Exit demo" : "Sign out"}</span>
          </button>
        </div>
      </aside>
      <div className="workspace-body">
        <header className="appbar">
          <button
            className="icon desktop-toggle"
            aria-label="Collapse or expand sidebar"
            onClick={() => setCollapsed(!collapsed)}
          >
            <PanelLeftClose size={18} />
          </button>
          <button
            className="icon phone-toggle"
            aria-label="Open navigation"
            onClick={() => setMobile(true)}
          >
            <Menu size={19} />
          </button>
          <span className="crumb">
            Workspace <ChevronRight size={12} /> <b>{screen}</b>
          </span>
          <div className="appbar-right">
            <button
              className="search-open"
              onClick={() => {
                setQ("");
                setPalette(true);
              }}
              aria-label="Open global search"
            >
              <Search size={16} />
              <span>Search</span>
              <kbd>⌘ K</kbd>
            </button>
            <button className="gold-button" onClick={capture}>
              <Plus size={16} />
              Capture
            </button>
          </div>
        </header>
        {demo ? (
          <div className="demo-banner">
            <span>Example universe</span> Demo changes last for this visit.
            <button onClick={exit}>Sign in</button>
          </div>
        ) : (
          <div className="sync-state">
            {online ? <Cloud size={13} /> : <CloudOff size={13} />}{" "}
            {online
              ? error
                ? "Sync needs attention"
                : loading
                  ? "Syncing…"
                  : "Online"
              : "Offline · encrypted drafts available"}
            {online && (
              <button onClick={refresh} className="text-btn">
                Refresh
              </button>
            )}
          </div>
        )}
        <main className="work-main">
          {error && (
            <div className="notice alert" role="alert">
              {error}
              <button
                onClick={() => {
                  setError("");
                  refresh();
                }}
              >
                Retry
              </button>
            </div>
          )}
          {screen === "Universe" ? (
            <Dashboard
              prefs={prefs}
              counts={counts}
              agenda={demo || db ? items : agenda}
              rows={items}
              go={go}
              edit={edit}
              add={capture}
            />
          ) : (
            <>
              <div className="workspace-title">
                <div>
                  <div className="eyebrow gold">
                    <i /> PERSONAL UNIVERSE
                  </div>
                  <h1>{screen}</h1>
                  <p>
                    {catalog[screen as Domain]?.caption || captions[screen]}
                  </p>
                </div>
                {isCollection && (
                  <span className="page-symbol">
                    <Glyph name={screen} size={34} />
                  </span>
                )}
              </div>
              {isCollection && (
                <Collection
                  key={screen}
                  screen={screen}
                  items={items}
                  edit={edit}
                  add={capture}
                  filter={filter}
                  change={(v) => {
                    setFilter(v);
                    setLoaded(40);
                  }}
                  save={save}
                />
              )}
              {screen === "Inbox" && !!drafts.length && (
                <section className="panel pad">
                  <h2>Encrypted device drafts</h2>
                  {drafts.map((k, i) => (
                    <button
                      className="ghost-button"
                      key={k}
                      onClick={() => {
                        setDraftKey(k);
                        setDraftPass("");
                        setDraftError("");
                      }}
                    >
                      Unlock draft {i + 1}
                    </button>
                  ))}
                </section>
              )}
              {screen === "Nexus" && (
                <>
                  <input
                    className="full"
                    aria-label="Find graph records"
                    placeholder="Filter the graph by record text"
                    value={filter.search || ""}
                    onChange={(e) =>
                      setFilter({ ...filter, search: e.target.value })
                    }
                  />
                  <Graph
                    rows={items}
                    edges={edges}
                    edit={edit}
                    change={(e) => {
                      setDeleteEdge(false);
                      setEdgeEdit(e);
                    }}
                    remove={(e) => {
                      setDeleteEdge(true);
                      setEdgeEdit(e);
                    }}
                  />
                </>
              )}
              {screen === "Oracle" && (
                <Oracle
                  demo={demo}
                  rows={sample}
                  mirror={prefs.mirror_ai}
                  edit={edit}
                />
              )}
              {screen === "Vault" && (
                <Vault owner={owner || "demo"} demo={demo} />
              )}
              {screen === "Observatory" && (
                <Observatory demo={demo} rows={sample} />
              )}
              {screen === "Settings" && (
                <Settings
                  prefs={prefs}
                  apply={apply}
                  demo={demo}
                  rows={sample}
                  edges={sampleEdges}
                  user={user}
                  refresh={refresh}
                  importDemo={(rows, edges) => {
                    setSample((old) => [
                      ...old,
                      ...rows.filter((e) => !old.some((r) => r.id === e.id)),
                    ]);
                    setSampleEdges((old) => [
                      ...old,
                      ...edges.filter(
                        (e) =>
                          !old.some(
                            (x) =>
                              x.from_id === e.from_id &&
                              x.to_id === e.to_id &&
                              x.relation === e.relation,
                          ),
                      ),
                    ]);
                  }}
                />
              )}
              {(isCollection || screen === "Nexus") && more && (
                <button
                  className="ghost-button"
                  disabled={loading}
                  onClick={() => setLoaded((x) => x + 40)}
                >
                  Load more records
                </button>
              )}
            </>
          )}
          {loading &&
            (screen === "Universe" || isCollection || screen === "Nexus") && (
              <small role="status">Loading records…</small>
            )}
        </main>
      </div>
      {editor && (
        <Editor
          key={editor.id}
          initial={editor}
          close={() => {
            setEditor(null);
            setDraftBeingEdited("");
          }}
          save={save}
          remove={remove}
          lookup={lookup}
          history={history}
          connect={connect}
          owner={owner}
          saveDraft={
            owner
              ? async (e, p) => {
                  await storeDraft(owner, e, p);
                  refresh();
                }
              : undefined
          }
        />
      )}
      {palette && (
        <Modal title="Search your universe" onClose={() => setPalette(false)}>
          <div className="form-stack">
            <input
              autoFocus
              aria-label="Global search"
              placeholder="Find a record or module…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <div className="chips">
              {(Object.keys(icons) as Screen[])
                .filter((s) => s.toLowerCase().includes(q.toLowerCase()))
                .map((s) => (
                  <button className="chip" key={s} onClick={() => go(s)}>
                    <Glyph name={s} size={13} />
                    {s}
                  </button>
                ))}
            </div>
            <RecordList rows={hits} edit={edit} />
            {!hits.length && <p className="muted">No matching records.</p>}
          </div>
        </Modal>
      )}
      {edgeEdit && (
        <Modal
          title={deleteEdge ? "Remove connection" : "Edit connection"}
          onClose={() => setEdgeEdit(null)}
        >
          <div className="form-stack">
            {deleteEdge ? (
              <p>Remove this relationship between the two records?</p>
            ) : (
              <label>
                Relationship
                <select
                  value={edgeEdit.relation}
                  onChange={(e) =>
                    setEdgeEdit({ ...edgeEdit, relation: e.target.value })
                  }
                >
                  {relations.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            )}
            <button
              className={deleteEdge ? "danger" : "gold-button"}
              disabled={pending}
              onClick={editRelationship}
            >
              {deleteEdge ? "Remove connection" : "Save connection"}
            </button>
          </div>
        </Modal>
      )}
      {draftKey && (
        <Modal title="Unlock encrypted draft" onClose={() => setDraftKey("")}>
          <form
            className="form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const record = await loadDraft(draftKey, draftPass);
                setDraftBeingEdited(draftKey);
                setEditor(record);
                setDraftKey("");
                setDraftPass("");
              } catch (x) {
                setDraftError(message(x));
              }
            }}
          >
            <label>
              Draft passphrase
              <input
                type="password"
                value={draftPass}
                onChange={(e) => setDraftPass(e.target.value)}
                required
              />
            </label>
            <button className="gold-button">Unlock and review</button>
            {draftError && <p role="alert">{draftError}</p>}
          </form>
        </Modal>
      )}
    </div>
  );
}
