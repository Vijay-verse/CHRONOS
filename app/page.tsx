"use client";
import { useEffect, useEffectEvent, useState, useRef } from "react";
import { type Entity, clean, today } from "@/lib/model";
import { withPending } from "@/lib/offline";
import { call, setAccount, signOut, type Account } from "@/lib/account";
import {
  examples,
  defaultLook,
  fonts,
  palettes,
  kind,
  loved,
  shots,
  create,
  hash,
  pageFromHash,
  pages,
  covers,
  photo,
  normalizeLook,
  type DashboardLook,
  type NotificationPrefs,
  type TabLook,
  searchMatch,
  motivated,
  format,
  progress,
  type Look,
  type Page,
  type Kind,
} from "@/lib/studio";
import {
  LayoutDashboard,
  BookOpen,
  StickyNote,
  Heart,
  Target,
  Quote,
  History,
  CalendarDays,
  ChartNoAxesColumn,
  Archive,
  PanelLeft,
  Plus,
  Palette,
  Menu,
  Search,
  LayoutGrid,
  Rows3,
  ChevronRight,
  ChevronLeft,
  ArrowDownWideNarrow,
  LogOut,
  Download,
  Sparkles,
  X,
  UserRound,
  ArrowUpRight,
  Music2,
  Video,
  Images,
  ChevronsUpDown,
  Sun,
  Bell,
} from "lucide-react";
import AccountForm, { Recovery } from "@/components/AccountForm";
import Modal from "@/components/Modal";
import { Mark } from "@/components/AlbumArt";
import { Tile, Reader, CalendarView } from "@/components/StudioCards";
import { StudioEditor } from "@/components/StudioEditor";
import Personalize from "@/components/Personalize";
import StudioDashboard from "@/components/StudioDashboard";
import NotificationsCenter from "@/components/NotificationsCenter";
import { FloatingPlayerProvider } from "@/components/FloatingPlayer";
import {
  type DueAlert,
  deliverBrowserNotification,
  evaluateDueAlerts,
  loadFiredMap,
  loadSnoozeMap,
  localDateKey,
  saveFiredMap,
  saveSnoozeMap,
} from "@/lib/notifications";
import "@fontsource/dm-sans/latin-700.css";
import "@fontsource/fraunces/latin-500.css";
import "@fontsource/fraunces/latin-500-italic.css";
import "@fontsource/caveat/latin-500.css";
import "./album.css";
import "./universe.css";
import "./studio.css";
import "./dashboard.css";
import "./editor.css";
import "./notes.css";
import "./notifications.css";
import "./player.css";
import "./reading.css";
import BookReader, { Shelf } from "@/components/BookReader";
import {
  book,
  asEntry,
  includesLine,
  matchesLine,
  type Line,
} from "@/lib/reading";

type Auth = "login" | "signup" | "forgot" | "reset";
const navigation = [
  LayoutDashboard,
  BookOpen,
  StickyNote,
  Heart,
  Target,
  Quote,
  History,
  CalendarDays,
  ChartNoAxesColumn,
  Archive,
];
const headings: Record<Page, string> = {
  Dashboard: "My universe",
  Journal: "Journal",
  Notes: "Notes",
  "Favorite things": "Favorite things",
  Goals: "Goals",
  Quotes: "Motivation",
  Timeline: "Timeline",
  Calendar: "Calendar",
  Insights: "Insights",
  Archive: "Archive",
};
const sub: Record<Page, string> = {
  Dashboard: "",
  Journal: "Daily reflections, memories and the moments in between.",
  Notes: "Ideas, lists and thoughts to come back to.",
  "Favorite things": "The people, places, songs and little things you love.",
  Goals: "Choose a direction and track each step.",
  Quotes: "Your collection of words, images, videos and music.",
  Timeline: "Your notes, memories, and milestones by date.",
  Calendar: "Your days, important dates and goal deadlines.",
  Insights: "A closer look at your collection.",
  Archive: "Open an entry to restore or permanently delete it.",
};
const initialKind: Partial<Record<Page, Kind>> = {
  Journal: "Journal",
  "Favorite things": "Favorite",
  Goals: "Goal",
  Quotes: "Quote",
  Calendar: "Date",
};
const filters: Record<string, (r: Entity) => boolean> = {
  All: () => true,
  Notes: (r) => kind(r) === "Note",
  Memories: (r) => kind(r) === "Memory",
  Dates: (r) => kind(r) === "Date",
  Favorites: loved,
  Songs: (r) => kind(r) === "Song" || format(r) === "Music",
  Photos: (r) => !!shots(r).length,
  Goals: (r) => kind(r) === "Goal",
  Motivation: motivated,
  Reflections: (r) => kind(r) === "Journal",
  Quotes: (r) => kind(r) === "Quote" && !!r.content,
  Images: (r) => !!shots(r).length,
  Videos: (r) => format(r) === "Video",
  Music: (r) => format(r) === "Music",
  Active: (r) => progress(r) !== 100,
  Completed: (r) => progress(r) === 100,
  Links: (r) => !!r.source,
  Things: (r) => kind(r) === "Favorite",
};
const sections: Record<string, string[]> = {
  Dashboard: [
    "All",
    "Memories",
    "Notes",
    "Photos",
    "Songs",
    "Dates",
    "Favorites",
  ],
  Journal: ["All", "Reflections", "Memories", "Photos"],
  Notes: ["All", "Favorites", "Links", "Images"],
  "Favorite things": ["All", "Things", "Songs", "Photos", "Links"],
  Goals: ["All", "Active", "Completed"],
  Quotes: ["All", "Quotes", "Images", "Videos", "Music"],
  Timeline: [
    "All",
    "Memories",
    "Notes",
    "Dates",
    "Favorites",
    "Songs",
    "Photos",
    "Goals",
  ],
  Archive: ["All"],
};
const shortcuts: Record<string, Kind> = {
  Notes: "Note",
  Memories: "Memory",
  Photos: "Photo",
  Songs: "Song",
  Dates: "Date",
  Favorites: "Favorite",
  Goals: "Goal",
  Music: "Song",
  Things: "Favorite",
  Motivation: "Quote",
  Quotes: "Quote",
};
async function getAll(archived: boolean, owner: string) {
  const items: Entity[] = [];
  for (;;) {
    const rows = await call<Entity[]>("searchPage", {
      filter: { archived },
      offset: items.length,
      limit: 120,
    });
    items.push(...rows);
    if (rows.length < 120) return withPending(items, owner);
  }
}
function Sidebar({
  current,
  go,
  custom,
  account,
  user,
  close,
  tools,
}: {
  current: Page;
  go: (p: Page) => void;
  custom: () => void;
  account: () => void;
  user: Account | null;
  close?: () => void;
  tools: boolean;
}) {
  const links = (group: readonly Page[]) =>
    group.map((p) => {
      const Icon = navigation[pages.indexOf(p)];
      return (
        <button
          key={p}
          title={p === "Quotes" ? "Quotes & motivation" : p}
          aria-label={p === "Quotes" ? "Quotes & motivation" : p}
          aria-current={current === p ? "page" : undefined}
          onClick={() => go(p)}
        >
          <Icon size={19} />
          <span>{p}</span>
          {p === "Quotes" && (
            <span className="mot-star">
              <Sparkles size={13} />
            </span>
          )}
        </button>
      );
    });
  return (
    <div className="nav-inside">
      <div className="side-logo">
        <button aria-label="Chronos dashboard" onClick={() => go("Dashboard")}>
          <Mark />
          <span>Chronos</span>
        </button>
        {close && (
          <button aria-label="Close sidebar" onClick={close}>
            <X size={19} />
          </button>
        )}
      </div>
      <nav aria-label="Main">
        <h3>Workspace</h3>
        {links(pages.slice(0, 6))}
        {tools && (
          <>
            <h3>Explore</h3>
            {links(pages.slice(6))}
          </>
        )}
      </nav>
      <div className="side-foot">
        <button title="Customize" aria-label="Customize" onClick={custom}>
          <Palette size={19} />
          <span>Customize</span>
        </button>
        <button
          title={user?.username || "Sign in"}
          aria-label={user ? "Account" : "Sign in"}
          className="person"
          onClick={account}
        >
          <i>
            {user?.username?.slice(0, 1).toUpperCase() || (
              <UserRound size={17} />
            )}
          </i>
          <span>
            {user?.username || "Sign in"}
            <small>{user ? "My account" : "Sync your collection"}</small>
          </span>
          <ChevronsUpDown size={15} />
        </button>
      </div>
    </div>
  );
}
export default function Studio() {
  const [user, session] = useState<Account | null>(null),
    [ready, setReady] = useState(false),
    [items, load] = useState<Entity[]>([]),
    [loading, wait] = useState(false),
    [tick, refresh] = useState(0);
  const [modal, dialog] = useState(""),
    [auth, sign] = useState<Auth | null>(null),
    [key, recovery] = useState(""),
    [draft, edit] = useState<Entity | null>(null),
    [reader, read] = useState<Entity | null>(null);
  const [look, style] = useState<Look>(defaultLook),
    [preview, tryLook] = useState<Look | null>(null),
    [page, view] = useState<Page>("Dashboard"),
    [filter, choose] = useState("All"),
    [query, search] = useState(""),
    [searchOpen, setSearchOpen] = useState(false),
    [limit, show] = useState(24),
    [date, select] = useState("2025-06-18"),
    [index, slide] = useState(0);
  const [error, problem] = useState(""),
    [toast, tell] = useState(""),
    [busy, lock] = useState(false),
    [downloading, report] = useState(""),
    [backupClips, setBackupClips] = useState(false),
    [backupError, setBackupError] = useState("");
  const field = useRef<HTMLInputElement>(null),
    pending = useRef<Entity | null>(null),
    init = useRef(true),
    savePreview = useRef<Look | null>(null);
  const config = normalizeLook(preview || look),
    guest = !user,
    home = page === "Dashboard",
    timeline = page === "Timeline",
    archive = page === "Archive",
    motivation = page === "Quotes",
    calendar = page === "Calendar",
    insight = page === "Insights",
    dashboardHome = home && !query.trim();
  const queuedHeart = useRef<Line | null>(null);
  const [selected, selectLine] = useState(1);
  const [dueAlerts, setDueAlerts] = useState<DueAlert[]>([]);
  const [firedMap, setFiredMap] = useState<Record<string, string>>({});
  const [snoozeMap, setSnoozeMap] = useState<Record<string, number>>({});
  const pushedKeys = useRef<Set<string>>(new Set());
  const tabConfig = config.tabs[page] || config.tabs.Dashboard;
  const isList = tabConfig.layout === "List" || timeline;
  const pageTitle = tabConfig.title.trim() || headings[page];
  const pageSubtitle = tabConfig.subtitle.trim() || sub[page];
  function go(p: Page, f = "All") {
    view(p);
    choose(f);
    show(24);
    search("");
    setSearchOpen(false);
    read(null);
    edit(null);
    dialog("");
    window.scrollTo(0, 0);
    if (location.hash !== "#" + hash(p))
      history.pushState(null, "", "#" + hash(p));
  }
  function reset() {
    queuedHeart.current = null;
    selectLine(1);
    setAccount(null);
    session(null);
    load([]);
    style(defaultLook);
    tryLook(null);
    read(null);
    edit(null);
    dialog("");
    sign(null);
    recovery("");
    select("2025-06-18");
    pending.current = null;
    savePreview.current = null;
    wait(false);
    problem("");
    setReady(true);
  }
  useEffect(() => {
    let active = true;
    function route() {
      if (document.querySelector("dialog[open]")) return;
      view(pageFromHash() || "Dashboard");
      choose("All");
      search("");
      show(24);
      window.scrollTo(0, 0);
    }
    route();
    function expire() {
      reset();
      tell("Your session ended. Please sign in again.");
    }
    function keyDown(e: KeyboardEvent) {
      if (
        document.querySelector("dialog[open]") ||
        /input|textarea|select/i.test((e.target as HTMLElement).tagName)
      )
        return;
      if (
        e.key === "/" ||
        (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey))
      ) {
        e.preventDefault();
        if (!field.current) setSearchOpen(true);
        requestAnimationFrame(() => field.current?.focus());
      } else if (e.key === "Escape") {
        setSearchOpen(false);
      }
    }
    call<Account | null>("session")
      .then((u) => {
        if (active) {
          setAccount(u);
          session(u);
          if (u) {
            select(today());
            wait(true);
          }
        }
      })
      .catch((e) => {
        if (active) problem(e.message);
      })
      .finally(() => {
        if (active) setReady(true);
      });
    window.addEventListener("chronos-expired", expire);
    window.addEventListener("hashchange", route);
    window.addEventListener("keydown", keyDown);
    return () => {
      active = false;
      window.removeEventListener("hashchange", route);
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("chronos-expired", expire);
    };
  }, []);
  useEffect(() => {
    if (!user) return;
    let active = true;
    wait(true);
    load([]);
    getAll(archive, user.id)
      .then((rows) => {
        if (active) {
          load(rows);
          problem("");
        }
      })
      .catch((e) => {
        if (active) problem(e.message);
      })
      .finally(() => {
        if (active) wait(false);
      });
    const reload = () => {
      if (
        document.visibilityState === "visible" &&
        !document.querySelector("dialog[open]")
      )
        refresh((x) => x + 1);
    };
    window.addEventListener("chronos-synced", reload);
    document.addEventListener("visibilitychange", reload);
    return () => {
      active = false;
      window.removeEventListener("chronos-synced", reload);
      document.removeEventListener("visibilitychange", reload);
    };
  }, [user, archive, tick]);
  useEffect(() => {
    if (!user) return;
    let active = true;
    call<{ appearance?: Look; palette?: Look["palette"] }>("profile")
      .then(async (p) => {
        if (!active) return;
        const wanted = savePreview.current;
        savePreview.current = null;
        const v = normalizeLook(
          wanted ||
            p.appearance || { ...defaultLook, palette: p.palette || "eclipse" },
        );
        style(v);
        if (init.current && !pageFromHash() && !pending.current)
          view(v.landing);
        init.current = false;
        if (wanted) await call("appearance", { settings: wanted });
      })
      .catch((e) => {
        if (active) problem(e.message);
      });
    return () => {
      active = false;
    };
  }, [user]);
  useEffect(() => {
    if (toast) {
      const id = setTimeout(() => tell(""), 3600);
      return () => clearTimeout(id);
    }
  }, [toast]);
  const all = (user ? items : examples).filter((x) => x.archived === archive);
  const scope = (motivation && guest ? [] : all).filter((r) =>
    page === "Journal"
      ? ["Journal", "Memory"].includes(kind(r))
      : page === "Notes"
        ? kind(r) === "Note"
        : page === "Favorite things"
          ? loved(r) || kind(r) === "Song"
          : page === "Goals"
            ? kind(r) === "Goal"
            : motivation
              ? motivated(r)
              : true,
  );
  const filtered = scope.filter((r) => searchMatch(r, query));
  const results = filtered.filter(filters[filter] || filters.All);
  if (timeline || config.sort === "Event date")
    results.sort((a, b) => b.event_date.localeCompare(a.event_date));
  else if (config.sort === "A–Z")
    results.sort((a, b) => a.title.localeCompare(b.title));
  else if (config.sort === "Oldest")
    guest
      ? results.reverse()
      : results.sort((a, b) => a.created_at.localeCompare(b.created_at));
  else if (user)
    results.sort((a, b) => b.created_at.localeCompare(a.created_at));
  const visible = results.slice(0, limit);
  const quotes = all.filter(
    (r) => motivated(r) && kind(r) === "Quote" && r.content,
  );
  const personal = guest ? [] : quotes.filter((e) => !e.details.Reading);
  const count = personal.length + book.rows.length;
  const day = ready ? Math.floor(Date.parse(today()) / 86400000) : 0;
  const offset = personal.length
    ? day % 2
      ? Math.floor(day / 2) % personal.length
      : personal.length + (Math.floor(day / 2) % book.rows.length)
    : day % book.rows.length;
  const pos = (offset + index) % count;
  const activeQuote = personal[pos];
  const highlighted = book.rows[pos - personal.length];
  const lovedLines =
    motivation && !guest
      ? all.filter((e) => loved(e) && kind(e) === "Quote")
      : [];
  const savedReadings = new Set(
    book.rows
      .filter((r) => lovedLines.some((e) => includesLine(e, r)))
      .map((r) => r.n),
  );
  function goLine(n: number) {
    const previous = query;
    go("Quotes");
    selectLine(n || 1);
    if (!n) search(previous);
  }
  const matchingLibrary =
    query.trim() &&
    (home || motivation) &&
    book.rows.some((r) => matchesLine(r, query));
  async function favorite(r: Entity) {
    if (!user) {
      sign("signup");
      return;
    }
    if (busy) return;
    lock(true);
    const on = loved(r);
    try {
      const record = {
        ...clean({
          ...r,
          kind: r.kind === "Favorite" ? "Note" : r.kind,
          details: { ...r.details, Loved: on ? "" : "yes" },
        }),
        revision: r.revision,
      };
      const saved = await call<Entity>("save", { record });
      load((xs) => xs.map((x) => (x.id === r.id ? saved : x)));
      if (reader) read(saved);
      tell(on ? "Removed from favorites" : "Added to favorites");
    } catch (e) {
      problem((e as Error).message);
      read(null);
    } finally {
      lock(false);
    }
  }
  async function saveReading(r: Line) {
    if (!user) {
      queuedHeart.current = r;
      sign("login");
      return;
    }
    if (busy || loading) return;
    const existing = all.find((e) => includesLine(e, r));
    if (existing) {
      await favorite(existing);
      return;
    }
    lock(true);
    try {
      const saved = await call<Entity>("save", { record: asEntry(r) });
      load((rows) => [saved, ...rows]);
      tell("Saved to Favorite things");
    } catch (e) {
      problem((e as Error).message);
    } finally {
      lock(false);
    }
  }
  const saveWhenReady = useEffectEvent(() => {
    const r = queuedHeart.current;
    if (!r) return;
    queuedHeart.current = null;
    if (!all.some((e) => loved(e) && includesLine(e, r))) void saveReading(r);
  });
  useEffect(() => {
    if (user && !loading && !error && !key && !auth && !busy) saveWhenReady();
  }, [user, loading, error, key, auth, busy]);
  function add(k?: Kind) {
    const t = k || shortcuts[filter] || initialKind[page] || "Note";
    const e = create(t, calendar && user ? date : today(), motivation);
    if (page === "Favorite things") e.details.Loved = "yes";
    if (!user) {
      pending.current = e;
      sign("signup");
    } else edit(e);
  }
  function openAccount() {
    setBackupError("");
    if (user) dialog("account");
    else {
      dialog("");
      sign("login");
    }
  }
  function joined(u: Account, code?: string) {
    setAccount(u);
    session(u);
    wait(true);
    sign(null);
    select(today());
    problem("");
    init.current = false;
    if (code) {
      if (auth === "signup" && look !== defaultLook) savePreview.current = look;
      recovery(code);
    } else {
      edit(pending.current);
      pending.current = null;
    }
  }
  function saved(message: string, e: Entity | null) {
    tell(message);
    read(null);
    edit(null);
    load((xs) => {
      const remaining = xs.filter((x) => x.id !== (draft?.id || e?.id));
      return e && e.archived === archive ? [e, ...remaining] : remaining;
    });
    if (e && archive && !draft?.revision && !e.archived) go("Dashboard");
    if (e && e.archived === archive) {
      search("");
      choose("All");
      if (calendar) select(e.event_date);
      if (
        (motivation && !motivated(e)) ||
        (page === "Journal" && !["Journal", "Memory"].includes(kind(e))) ||
        (page === "Goals" && kind(e) !== "Goal") ||
        (page === "Notes" && kind(e) !== "Note") ||
        (page === "Favorite things" && !loved(e) && kind(e) !== "Song")
      )
        go("Dashboard");
    }
  }
  function custom() {
    dialog("custom");
  }
  function persist(p: Partial<Look>) {
    const next = { ...look, ...p };
    style(next);
    if (user)
      call("appearance", { settings: next }).catch((e) =>
        tell("Couldn’t sync this change. " + e.message),
      );
  }
  function persistTab(p: Partial<TabLook>) {
    const next = normalizeLook({
      ...look,
      tabs: {
        ...look.tabs,
        [page]: { ...tabConfig, ...p },
      },
    });
    style(next);
    if (user)
      call("appearance", { settings: next }).catch((e) =>
        tell("Couldn’t sync this tab. " + e.message),
      );
  }
  function persistDashboard(p: Partial<DashboardLook>) {
    const base = normalizeLook(look);
    const next = normalizeLook({
      ...base,
      dashboardView: { ...base.dashboardView, ...p },
    });
    style(next);
    if (user)
      call("appearance", { settings: next }).catch((e) =>
        tell("Couldn’t sync dashboard settings. " + e.message),
      );
  }
  function persistNotifications(p: Partial<NotificationPrefs>) {
    const base = normalizeLook(look);
    const next = normalizeLook({
      ...base,
      notifications: { ...base.notifications, ...p },
    });
    style(next);
    if (user)
      call("appearance", { settings: next }).catch((e) =>
        tell("Couldn’t sync notification settings. " + e.message),
      );
  }
  useEffect(() => {
    const ownerId = user?.id || "";
    const loadTimer = setTimeout(() => {
      setFiredMap(loadFiredMap(ownerId));
      setSnoozeMap(loadSnoozeMap(ownerId));
    }, 0);
    return () => clearTimeout(loadTimer);
  }, [user]);
  const checkReminders = useEffectEvent(() => {
    if (!ready) return;
    const alerts = evaluateDueAlerts(
      all,
      config.notifications,
      new Date(),
      firedMap,
      snoozeMap,
    );
    setDueAlerts(alerts);
    if (guest || !config.notifications.enabled || !alerts.length) return;
    const fresh = alerts.filter((a) => !pushedKeys.current.has(a.key));
    if (!fresh.length) return;
    for (const a of fresh) {
      pushedKeys.current.add(a.key);
      void deliverBrowserNotification(a, config.notifications.sound);
    }
    tell(fresh[0].title + " · " + fresh[0].dueLabel);
  });
  useEffect(() => {
    if (!ready) return;
    const initTimer = setTimeout(() => checkReminders(), 0);
    const timer = setInterval(() => checkReminders(), 30000);
    const onWake = () => {
      if (document.visibilityState === "visible") checkReminders();
    };
    window.addEventListener("focus", onWake);
    document.addEventListener("visibilitychange", onWake);
    return () => {
      clearTimeout(initTimer);
      clearInterval(timer);
      window.removeEventListener("focus", onWake);
      document.removeEventListener("visibilitychange", onWake);
    };
  }, [ready, items, archive, look, firedMap, snoozeMap]);
  function dismissAlert(a: DueAlert) {
    const ownerId = user?.id || "";
    const token = a.repeat === "none" && a.source !== "goal" ? "once" : localDateKey(new Date());
    const next = { ...firedMap, [a.key]: token };
    setFiredMap(next);
    saveFiredMap(ownerId, next);
  }
  function snoozeAlert(a: DueAlert) {
    const ownerId = user?.id || "";
    const next = { ...snoozeMap, [a.key]: Date.now() + 3600000 };
    setSnoozeMap(next);
    saveSnoozeMap(ownerId, next);
    pushedKeys.current.delete(a.key);
    tell("Snoozed for 1 hour");
  }
  function dismissAllAlerts() {
    const ownerId = user?.id || "";
    const todayToken = localDateKey(new Date());
    const next = { ...firedMap };
    for (const a of dueAlerts) {
      next[a.key] = a.repeat === "none" && a.source !== "goal" ? "once" : todayToken;
    }
    setFiredMap(next);
    saveFiredMap(ownerId, next);
    tell("All alerts marked read");
  }
  const nav = {
    current: page,
    go,
    custom,
    account: openAccount,
    user,
    tools: config.tools,
  };
  const accent =
      tabConfig.accent || config.accent || palettes[config.palette][2],
    rgb = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16));
  const light = ["paper", "forest", "lilac"].includes(config.palette);
  const vars = {
    "--accent": accent,
    "--on":
      rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114 > 153
        ? "#100e1a"
        : "#fff",
    "--heading": fonts[config.heading],
    "--corner": config.corners + "px",
    "--scale": config.size / 100,
    "--columns": tabConfig.columns,
    "--gap":
      tabConfig.density === "Compact"
        ? "12px"
        : tabConfig.density === "Spacious"
          ? "28px"
          : "20px",
    "--dim": config.intensity / 100,
    "--contrast": config.contrast / 100,
    "--focus": config.focus + "%",
    "--offset": (config.focus - 50) * 0.5 + "%",
  } as React.CSSProperties;
  const banner =
    config.cover === "Personal"
      ? config.photo.startsWith("blob:")
        ? config.photo
        : photo(config.photo)
      : covers[config.cover];
  const title = config.title.trim() || "My universe",
    words = title.split(" ");
  const finder = (
    <div className="finder">
      <Search size={21} />
      <input
        aria-label="Search collection"
        ref={field}
        value={query}
        onChange={(e) => {
          search(e.target.value);
          show(24);
        }}
        maxLength={300}
        placeholder={
          motivation
            ? "Search quotes, verses or #…"
            : home
              ? "Search everything you’ve saved…"
              : "Search " + headings[page].toLowerCase() + "…"
        }
      />
      {query ? (
        <button
          aria-label="Clear search"
          onClick={() => {
            search("");
            field.current?.focus();
          }}
        >
          <X size={16} />
        </button>
      ) : (
        <kbd>/</kbd>
      )}
    </div>
  );
  const sample =
    guest && ready ? (
      <div className="under-search">
        <span>
          <Sparkles size={13} /> Sample collection <i>·</i>{" "}
          <button onClick={() => sign("signup")}>Start yours</button>
        </span>
      </div>
    ) : null;
  const details = (k: string) => (
    <button
      key={k}
      aria-pressed={filter === k}
      onClick={() => {
        choose(k);
        show(24);
      }}
    >
      {motivation &&
        (k === "Images" ? (
          <Images size={15} />
        ) : k === "Videos" ? (
          <Video size={15} />
        ) : k === "Music" ? (
          <Music2 size={15} />
        ) : k === "Quotes" ? (
          <Quote size={15} />
        ) : null)}
      {k}
    </button>
  );
  return (
    <FloatingPlayerProvider onOpenEntry={read}>
    <div
      className={[
        "album studio",
        config.palette,
        config.collapsed ? "folded" : "",
        !config.motion ? "still" : "",
        light ? "daylight" : "",
        !config.preview ? "no-text" : "",
        config.heading.toLowerCase(),
        tabConfig.density.toLowerCase(),
        "surface-" + config.surface.toLowerCase(),
        "tab-" + tabConfig.layout.toLowerCase(),
        !tabConfig.showMedia ? "tab-no-media" : "",
        !tabConfig.showMeta ? "tab-no-meta" : "",
      ].join(" ")}
      style={vars}
    >
      <aside className="side">
        <Sidebar {...nav} />
      </aside>
      {modal === "drawer" && (
        <Modal title="Navigation" onClose={() => dialog("")}>
          <Sidebar {...nav} close={() => dialog("")} />
        </Modal>
      )}
      <div className="stage">
        <header className="bar">
          <div className="bar-left">
            <button
              className="rail-key"
              aria-label={
                config.collapsed ? "Expand sidebar" : "Collapse sidebar"
              }
              onClick={() => persist({ collapsed: !config.collapsed })}
            >
              <PanelLeft size={20} />
            </button>
            <button
              className="mobile-key"
              aria-label="Open sidebar"
              onClick={() => dialog("drawer")}
            >
              <Menu size={22} />
            </button>
            <span>{page === "Quotes" ? "Quotes & motivation" : pageTitle}</span>
          </div>
          {motivation && finder}
          <div className="bar-right">
            {home && (
              <button
                className={"nt-bell bar-icon-btn" + (searchOpen || query ? " has-alerts" : "")}
                onClick={() => {
                  const next = !searchOpen;
                  setSearchOpen(next);
                  if (next) requestAnimationFrame(() => field.current?.focus());
                  else if (!query.trim()) search("");
                }}
                aria-label="Search"
                title="Search (/ or Ctrl+K)"
                aria-expanded={searchOpen || !!query}
              >
                <Search size={18} />
              </button>
            )}
            <button
              className={"nt-bell" + (dueAlerts.length ? " has-alerts" : "")}
              onClick={() => dialog("notifications")}
              aria-label={
                dueAlerts.length
                  ? `Reminders and notifications (${dueAlerts.length} due)`
                  : "Reminders and notifications"
              }
              title="Reminders & notifications"
            >
              <Bell size={18} />
              {dueAlerts.length > 0 && (
                <span className="nt-badge">
                  {dueAlerts.length > 9 ? "9+" : dueAlerts.length}
                </span>
              )}
            </button>
            <button
              className="nt-bell bar-icon-btn"
              onClick={custom}
              aria-label="Customize appearance"
              title="Customize appearance"
            >
              <Palette size={18} />
            </button>
            {guest && (
              <button className="signin-key" onClick={openAccount}>
                Sign in
              </button>
            )}
            <button className="action fill" onClick={() => add()}>
              <Plus size={18} />
              Add
              <span>
                {motivation
                  ? " motivation"
                  : page === "Goals"
                    ? " goal"
                    : page === "Journal"
                      ? " entry"
                      : " new"}
              </span>
            </button>
          </div>
        </header>
        <main>
          {home && (searchOpen || query.trim()) && (
            <div className="bar-search-drawer">
              {finder}
              <button
                type="button"
                className="bar-search-close"
                aria-label="Close search"
                onClick={() => {
                  search("");
                  setSearchOpen(false);
                }}
              >
                <X size={16} />
              </button>
            </div>
          )}
          {home || timeline ? (
            <section
              className={
                "hero cover " +
                (timeline
                  ? "passage"
                  : "universe " +
                    (config.cover === "Void" ? "void" : "landscape"))
              }
            >
              {timeline ? (
                <div className="mist-panel">
                  <div className="mist-frame">
                    <i className="dial" />
                  </div>
                </div>
              ) : (
                <>
                  <div
                    className="artwork"
                    aria-hidden
                    style={
                      config.cover !== "Void"
                        ? {
                            backgroundImage: banner
                              ? 'linear-gradient(90deg,#0b0a11 2%,#0b0a11ce 32%,#0b0a110e 78%),linear-gradient(0deg,#0b0a11,transparent 45%),url("' +
                                banner +
                                '")'
                              : "none",
                          }
                        : undefined
                    }
                  />
                  {config.stars && <div className="twinkles" aria-hidden />}
                </>
              )}
              <div className="kicker">
                <span /> PERSONAL ARCHIVE
              </div>
              {home ? (
                <h1>
                  {words.slice(0, -1).join(" ")}
                  {words.length > 1 ? " " : ""}
                  <em>{words.at(-1)}</em>
                </h1>
              ) : (
                <h1>{pageTitle}</h1>
              )}
              <p className="intro">{home ? config.subtitle : pageSubtitle}</p>
              {!home && finder}
              {sample}
            </section>
          ) : motivation ? (
            <BookReader
              book={book}
              chosen={selected}
              select={selectLine}
              q={query}
              clear={() => search("")}
              starred={savedReadings}
              saving={busy || loading}
              save={saveReading}
              guest={guest}
              join={() => sign("login")}
            />
          ) : (
            <section className="page-head">
              <div>
                <h1>{pageTitle}</h1>
                <p>{pageSubtitle}</p>
                {sample}
              </div>
              {!insight && !calendar && finder}
            </section>
          )}
          {home && query.trim() && (
            <Shelf book={book} query={query} open={goLine} />
          )}
          {error && (
            <div className="notice" role="alert">
              {error}{" "}
              <button
                onClick={() =>
                  user ? refresh((n) => n + 1) : location.reload()
                }
              >
                Retry
              </button>
            </div>
          )}
          {home && config.quote && !query && !loading && (
            <div className="mantra" aria-label="Daily motivation">
              <Quote size={21} fill="currentColor" />
              <button
                onClick={() =>
                  highlighted
                    ? goLine(highlighted.n)
                    : activeQuote
                      ? read(activeQuote)
                      : go("Quotes")
                }
              >
                <span>{highlighted?.text || activeQuote?.content}</span>
                {activeQuote?.details.Author && (
                  <small> — {activeQuote.details.Author}</small>
                )}
              </button>
              <div>
                <button
                  aria-label="Previous quote"
                  onClick={() => slide((index + count - 1) % count)}
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  aria-label="Next quote"
                  onClick={() => slide((index + 1) % count)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
          {page === "Goals" && scope.length > 0 && (
            <div className="goal-summary">
              <Target />
              <span>
                <b>
                  {scope.filter(filters.Completed).length} of {scope.length}
                </b>{" "}
                goals complete
              </span>
              <div className="meter">
                <i
                  style={{
                    width:
                      (100 * scope.filter(filters.Completed).length) /
                        scope.length +
                      "%",
                  }}
                />
              </div>
            </div>
          )}
          {!insight &&
            !calendar &&
            !dashboardHome &&
            !(motivation && (guest || (!scope.length && !loading))) && (
              <>
                <div className="collection-top">
                  {home && (
                    <h2>{query ? "Search results" : "My collection"}</h2>
                  )}
                  {motivation && <h2>{pageTitle}</h2>}
                  {timeline && <h2>{pageTitle}</h2>}
                  {!home && !motivation && !timeline && (
                    <h2>
                      {filtered.length}{" "}
                      {filtered.length === 1 ? "entry" : "entries"}
                    </h2>
                  )}
                  {!timeline && (
                    <div className="sort-tools">
                      <label>
                        <ArrowDownWideNarrow size={16} />
                        <span>{config.sort}</span>
                        <select
                          aria-label="Sort entries"
                          value={config.sort}
                          onChange={(e) => persist({ sort: e.target.value })}
                        >
                          {["Newest", "Oldest", "Event date", "A–Z"].map(
                            (s) => (
                              <option key={s}>{s}</option>
                            ),
                          )}
                        </select>
                      </label>
                      <div>
                        {["Grid", "List"].map((x, i) => (
                          <button
                            key={x}
                            aria-label={x + " view"}
                            aria-pressed={tabConfig.layout === x}
                            onClick={() =>
                              persistTab({ layout: x as "Grid" | "List" })
                            }
                          >
                            {i ? <Rows3 size={17} /> : <LayoutGrid size={17} />}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                {!archive && (
                  <nav
                    className={
                      "type-filters" + (motivation ? " motive-filters" : "")
                    }
                    aria-label="Filter by type"
                  >
                    {sections[page]?.map(details)}
                  </nav>
                )}
              </>
            )}
          {loading ? (
            <div className="empty" role="status">
              Opening your collection…
            </div>
          ) : dashboardHome ? (
            <StudioDashboard
              entries={all}
              dashboard={config.dashboardView}
              guest={guest}
              loading={loading}
              updateDashboard={persistDashboard}
              openEntry={read}
              updateEntry={(saved) =>
                load((xs) => xs.map((x) => (x.id === saved.id ? saved : x)))
              }
              addKind={(k) => add(k)}
              navigate={go}
              requestAuth={() => sign("signup")}
              notify={tell}
            />
          ) : calendar ? (
            <CalendarView
              rows={all}
              date={date}
              select={select}
              add={() => add("Date")}
              open={read}
            />
          ) : insight ? (
            <section className="analytics">
              <h2>{all.length} total entries</h2>
              {[
                "Memories",
                "Notes",
                "Reflections",
                "Dates",
                "Photos",
                "Songs",
                "Favorites",
                "Goals",
                "Motivation",
              ].map((name) => {
                const n = all.filter(filters[name]).length;
                return (
                  <button
                    key={name}
                    onClick={() =>
                      go(
                        name === "Reflections"
                          ? "Journal"
                          : name === "Motivation"
                            ? "Quotes"
                            : name === "Goals"
                              ? "Goals"
                              : "Dashboard",
                        ["Goals", "Motivation"].includes(name) ? "All" : name,
                      )
                    }
                  >
                    <span>{name}</span>
                    <span className="meter">
                      <i
                        style={{ width: (n * 100) / (all.length || 1) + "%" }}
                      />
                    </span>
                    <b>{n}</b>
                    <ArrowUpRight size={15} />
                  </button>
                );
              })}
            </section>
          ) : motivation && !scope.length ? (
            guest ? null : (
              <div className="empty-board">
                <div>
                  <h2>My board</h2>
                  <p>
                    Save a reading with the heart or add your own quotes, music,
                    photos and videos.
                  </p>
                </div>
                <button className="action" onClick={() => add("Quote")}>
                  <Plus size={16} />
                  Add motivation
                </button>
              </div>
            )
          ) : visible.length ? (
            <section
              className={
                "tiles " +
                (isList ? "as-list" : "") +
                (timeline ? " by-time" : "")
              }
              aria-label="Collection entries"
            >
              {visible.map((r, i) => (
                <div className="cell" key={r.id}>
                  {timeline &&
                    r.event_date.slice(0, 7) !==
                      visible[i - 1]?.event_date.slice(0, 7) && (
                      <h2>
                        {new Date(
                          r.event_date + "T12:00:00",
                        ).toLocaleDateString("en-US", {
                          month: "long",
                          year: "numeric",
                        })}
                      </h2>
                    )}
                  <Tile
                    entry={r}
                    open={() => read(r)}
                    favorite={() => favorite(r)}
                    disabled={busy}
                  />
                </div>
              ))}
            </section>
          ) : matchingLibrary ? null : (
            <div className="open-space">
              <Sun size={29} />
              <h2>
                {query
                  ? "No matches"
                  : archive
                    ? "No archived entries"
                    : filter !== "All"
                      ? "Nothing here yet"
                      : motivation
                        ? "What keeps you going?"
                        : "A fresh start"}
              </h2>
              {query || filter !== "All" ? (
                <button
                  className="action"
                  onClick={() => {
                    choose("All");
                    search("");
                  }}
                >
                  Clear filters
                </button>
              ) : (
                !archive && (
                  <button className="action fill" onClick={() => add()}>
                    <Plus size={16} />
                    {motivation ? "Add motivation" : "Add an entry"}
                  </button>
                )
              )}
            </div>
          )}
          {!calendar && !insight && !dashboardHome && results.length > limit && (
            <button
              className="action more-button"
              onClick={() => show((x) => x + 24)}
            >
              Show more
            </button>
          )}
        </main>
      </div>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      {modal === "notifications" && (
        <NotificationsCenter
          prefs={config.notifications}
          entries={all}
          alerts={dueAlerts}
          guest={guest}
          onClose={() => dialog("")}
          onUpdatePrefs={persistNotifications}
          onDismiss={dismissAlert}
          onSnooze={snoozeAlert}
          onDismissAll={dismissAllAlerts}
          onOpenEntry={read}
          onNavigate={go}
          requestAuth={() => {
            dialog("");
            sign("signup");
          }}
          notify={tell}
        />
      )}
      {modal === "custom" && (
        <Personalize
          settings={look}
          preview={(s) => {
            tryLook(s);
            if (!s) dialog("");
          }}
          apply={(v) => {
            style(v);
            tryLook(null);
            dialog("");
            tell(user ? "Appearance saved" : "Preview applied for this visit");
          }}
          guest={guest}
          join={() => {
            if (preview) {
              style(preview);
              savePreview.current = preview;
            }
            tryLook(null);
            dialog("");
            sign("login");
          }}
        />
      )}
      {auth && (
        <Modal
          title={
            auth === "signup"
              ? "Start your collection"
              : auth === "forgot"
                ? "Reset password"
                : "Welcome back"
          }
          onClose={() => {
            sign(null);
            queuedHeart.current = null;
            pending.current = null;
            savePreview.current = null;
          }}
        >
          <AccountForm key={auth} mode={auth} open={sign} done={joined} />
        </Modal>
      )}
      {key && (
        <Modal title="Keep your recovery key" onClose={() => {}}>
          <Recovery
            name={user?.username || ""}
            code={key}
            done={() => {
              recovery("");
              edit(pending.current);
              pending.current = null;
            }}
          />
        </Modal>
      )}
      {reader && (
        <Reader
          key={reader.id}
          entry={reader}
          close={() => read(null)}
          example={guest}
          edit={() => {
            read(null);
            if (guest) add(kind(reader));
            else edit(reader);
          }}
          favorite={() => favorite(reader)}
          move={
            motivation && results.length > 1
              ? (n) =>
                  read(
                    results[
                      (results.indexOf(reader) + results.length + n) %
                        results.length
                    ],
                  )
              : undefined
          }
        />
      )}
      {draft && (
        <StudioEditor entry={draft} close={() => edit(null)} done={saved} />
      )}
      {modal === "account" && user && (
        <Modal title="My account" onClose={() => dialog("")}>
          <div className="account-options">
            <h3>{user.username}</h3>
            <p>Signed in to your private collection.</p>
            <button className="action" onClick={custom}>
              <Palette size={17} />
              Customize
            </button>
            <button className="action" onClick={() => go("Archive")}>
              <Archive size={17} />
              Archived entries
            </button>
            <button
              className="action"
              disabled={!!downloading}
              onClick={async () => {
                setBackupError("");
                try {
                  report("Preparing download…");
                  await (
                    await import("@/lib/collection-backup")
                  ).downloadCollection(report, backupClips);
                } catch (e) {
                  setBackupError((e as Error).message);
                } finally {
                  report("");
                }
              }}
            >
              <Download size={17} />
              {downloading || "Download collection"}
            </button>
            <label className="export-check">
              <input
                type="checkbox"
                checked={backupClips}
                onChange={(e) => setBackupClips(e.target.checked)}
                disabled={!!downloading}
              />
              Include music and video files
            </label>
            <small>
              Entries and photos are included. Large media backups work best on
              desktop.
            </small>
            {backupError && <p role="alert">{backupError}</p>}
            <a className="action" href="/classic">
              Classic workspace <ArrowUpRight size={16} />
            </a>
            <small>
              Vault, advanced tools, data restore and account deletion.
            </small>
            <button
              className="action"
              onClick={async () => {
                try {
                  await signOut();
                  reset();
                  go("Dashboard");
                } catch (e) {
                  problem((e as Error).message);
                  dialog("");
                }
              }}
            >
              <LogOut size={17} />
              Sign out
            </button>
          </div>
        </Modal>
      )}
    </div>
    </FloatingPlayerProvider>
  );
}
