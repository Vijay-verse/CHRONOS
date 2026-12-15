import { preload } from "react-dom";
import { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Check,
  Copy,
  Feather,
  Heart,
  Sparkles,
  LayoutGrid,
  Image as ImageIcon,
  X,
  Maximize2,
  Minimize2,
  Shuffle,
  Flower2,
} from "lucide-react";
import {
  type Library,
  type Line,
  displayLine,
  matchesLine,
  numberOf,
} from "@/lib/reading";
import {
  scenes,
  imageUrl,
  illustration,
  artwork,
  type Scene,
} from "@/lib/illustrations";
import Modal from "./Modal";
const moods = [
  { slug: "stuck", title: "I’m stuck" },
  { slug: "focus", title: "Discipline" },
  { slug: "courage", title: "Courage" },
  { slug: "peace", title: "Peace" },
  { slug: "release", title: "Letting go" },
  { slug: "purpose", title: "Purpose" },
  { slug: "faith", title: "Faith" },
];
const sections = [
  "Images",
  "Personal philosophy",
  "Scripture",
  "Original writing",
];
type Props = {
  book: Library;
  chosen: number;
  select: (n: number) => void;
  q: string;
  clear: () => void;
  starred: Set<number>;
  saving: boolean;
  save: (r: Line) => void;
  guest: boolean;
  join: () => void;
};
function Closing({ book, close }: { book: Library; close: () => void }) {
  const v = book.closing;
  return (
    <Modal title="The ultimate philosophy" onClose={close} wide>
      <div className="last-page">
        <div className="seal" aria-hidden>
          <Flower2 size={26} />
        </div>
        <b className="devanagari" lang="sa">
          {v[0]}
        </b>
        <small>{v[1]}</small>
        {[v.slice(2, 7), v.slice(7, 12)].map((set, i) => (
          <div key={i}>
            {set.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        ))}
        <blockquote>{v[12]}</blockquote>
        <small>{v[13]}</small>
      </div>
    </Modal>
  );
}
export default function BookReader({
  book,
  chosen,
  select,
  q,
  clear,
  starred,
  saving,
  save,
  guest,
  join,
}: Props) {
  const [mood, filter] = useState("all"),
    [focus, expand] = useState(false),
    [index, browse] = useState(false),
    [group, part] = useState("All sources"),
    [end, finish] = useState(false),
    [copied, copy] = useState(0),
    [manual, showText] = useState(false),
    [size, scale] = useState(1);
  const [picking, setPicking] = useState(false);
  const [pinned, pin] = useState<Scene | null>(null);
  const [shown, show] = useState(12);
  const touch = useRef([0, 0]),
    top = useRef<HTMLElement>(null);
  const seq = book.paths[mood] || book.rows.map((x) => x.n);
  const current = book.rows[chosen - 1] || book.rows[0];
  const spot = seq.indexOf(current.n);
  const saved = starred.has(current.n);
  const matches = book.rows.filter(
    (r) =>
      (group === "All sources" ||
        r.section === group ||
        (group === "Saved" && starred.has(r.n))) &&
      matchesLine(r, q),
  );
  const searching = !!q.trim(),
    listing = searching || index;
  function pick(n: number) {
    select(n);
    copy(0);
    showText(false);
  }
  function navigate(direction: number) {
    pick(seq[(Math.max(0, spot) + seq.length + direction) % seq.length]);
  }
  function choose(slug: string) {
    if (slug === mood) {
      navigate(1);
      return;
    }
    filter(slug);
    pick(book.paths[slug]?.[0] || 1);
  }
  function random() {
    const remaining = seq.filter((n) => n !== current.n);
    if (remaining.length)
      pick(remaining[Math.floor(Math.random() * remaining.length)]);
  }
  async function copyQuote() {
    try {
      await navigator.clipboard.writeText(displayLine(current));
      copy(current.n);
      setTimeout(() => copy(0), 2000);
    } catch {
      showText(true);
    }
  }
  function readAt(n: number) {
    pick(n);
    filter("all");
    browse(false);
    clear();
    part("All sources");
    show(12);
    revealReader();
  }
  useEffect(() => {
    show(12);
    if (q.trim()) part("All sources");
  }, [q]);
  useEffect(() => {
    if (focus)
      top.current
        ?.querySelector('dialog[aria-label="Focus mode"]')
        ?.scrollTo(0, 0);
  }, [chosen, focus]);
  useEffect(() => {
    if (listing || end || picking) return;
    function key(e: KeyboardEvent) {
      if (
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.shiftKey ||
        /INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement)?.tagName)
      )
        return;
      if (!focus && document.querySelector("dialog[open]")) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        select(
          seq[
            (Math.max(0, spot) +
              seq.length +
              (e.key === "ArrowRight" ? 1 : -1)) %
              seq.length
          ],
        );
        copy(0);
        showText(false);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [focus, listing, seq, spot, select, end, picking]);
  const scene = pinned ?? illustration(current.n);
  if (!listing)
    preload(imageUrl(scene), { as: "image", fetchPriority: "high" });
  const activePath = moods.find((x) => x.slug === mood);
  function revealReader() {
    requestAnimationFrame(() => {
      if (top.current && top.current.getBoundingClientRect().top < -8)
        top.current.scrollIntoView({ block: "start" });
    });
  }
  function panel(full: boolean) {
    const length = current.text.length;
    const emphasis =
      current.n === 1 ? current.text.lastIndexOf("hell first.") : -1;
    return (
      <div
        className={
          "folio " +
          (full ? "immersive " : "") +
          (length > 220
            ? "long-line"
            : length > 110
              ? "medium-line"
              : "short-line")
        }
        data-scene={scene.name}
        style={
          {
            "--zoom": full ? size : 1,
            "--glow": scene.color,
          } as React.CSSProperties
        }
        onTouchStart={(e) => {
          touch.current = [e.touches[0].clientX, e.touches[0].clientY];
        }}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - touch.current[0],
            dy = e.changedTouches[0].clientY - touch.current[1];
          if (Math.abs(dx) > 68 && Math.abs(dx) > Math.abs(dy) * 1.6)
            navigate(dx < 0 ? 1 : -1);
        }}
      >
        <div
          className="panorama"
          key={scene.name}
          aria-hidden
          style={{ backgroundImage: artwork(scene) }}
        />
        <div className="folio-inner">
          <div className="folio-top">
            <h1>
              <svg
                width="32"
                height="32"
                viewBox="0 0 32 32"
                fill="none"
                aria-hidden
              >
                <circle
                  cx="16"
                  cy="16"
                  r="10.5"
                  stroke="currentColor"
                  strokeWidth=".7"
                  opacity=".7"
                />
                <path
                  d="M16 0Q17.4 14.6 32 16Q17.4 17.4 16 32Q14.6 17.4 0 16Q14.6 14.6 16 0Z"
                  fill="currentColor"
                />
                <path
                  d="M5 5L12 12M20 20L27 27M27 5L20 12M12 20L5 27"
                  stroke="currentColor"
                />
              </svg>
              {book.title}
            </h1>
            <div className="folio-options">
              {full && (
                <>
                  <button
                    aria-label="Smaller text"
                    disabled={size <= 0.82}
                    onClick={() => scale((s) => s - 0.1)}
                  >
                    A−
                  </button>
                  <button
                    aria-label="Larger text"
                    disabled={size >= 1.38}
                    onClick={() => scale((s) => s + 0.1)}
                  >
                    A+
                  </button>
                </>
              )}
              <button
                className="scene-switch"
                onClick={() => setPicking(true)}
                aria-label="Change scene"
                title={"Change scene · " + scene.title}
              >
                <ImageIcon size={17} />
                <span>Scene</span>
              </button>
              <button
                aria-label={full ? "Exit focus mode" : "Focus mode"}
                title={full ? "Exit focus" : "Focus mode"}
                onClick={() => expand(!full)}
              >
                {full ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
              </button>
            </div>
          </div>
          <div
            className="folio-body"
            aria-live="polite"
            aria-atomic="true"
            key={current.n}
          >
            {current.heading && <h3>{current.heading}</h3>}
            {current.verse && (
              <p className="devanagari" lang={current.n === 10 ? "hi" : "sa"}>
                {current.verse}
              </p>
            )}
            <blockquote>
              <span aria-hidden>“</span>
              {emphasis >= 0 ? (
                <>
                  {current.text.slice(0, emphasis)}
                  <em>{current.text.slice(emphasis)}</em>
                </>
              ) : (
                current.text
              )}
              <span aria-hidden>”</span>
            </blockquote>
            <div className="folio-attribution">
              <i />
              {current.ref || current.theme}
            </div>
            {(current.note || current.ref) && (
              <p className="folio-footnote">
                {current.ref ? "Simplified English rendering" : current.note}
              </p>
            )}
          </div>
          <div className="folio-bottom">
            <div className="folio-tools">
              <button
                className="draw-line"
                aria-label="Inspire me"
                onClick={random}
              >
                <Shuffle size={17} /> Inspire me
              </button>
              <button
                className="save-reading"
                aria-label={
                  saved
                    ? "Remove reading from favorites"
                    : "Save reading to favorites"
                }
                aria-pressed={saved}
                title={saved ? "Remove from favorites" : "Save to favorites"}
                disabled={saving}
                onClick={() => {
                  if (guest) expand(false);
                  save(current);
                }}
              >
                <Heart size={19} fill={saved ? "currentColor" : "none"} />
              </button>
              <button
                aria-label={copied === current.n ? "Copied" : "Copy quote"}
                title={copied === current.n ? "Copied" : "Copy quote"}
                onClick={copyQuote}
              >
                {copied === current.n ? (
                  <Check size={18} />
                ) : (
                  <Copy size={17} />
                )}
              </button>
            </div>
            <div className="folio-pages">
              <button
                onClick={() => navigate(-1)}
                aria-label="Previous reading"
              >
                <ArrowLeft size={19} />
              </button>
              <div className="folio-count">
                <span>{mood === "all" ? numberOf(current.n) : spot + 1}</span>
                <i>/</i>
                {seq.length}
              </div>
              <button onClick={() => navigate(1)} aria-label="Next reading">
                <ArrowRight size={19} />
              </button>
            </div>
          </div>
          {manual && (
            <textarea
              aria-label="Copy this text"
              readOnly
              value={displayLine(current)}
              onFocus={(e) => e.currentTarget.select()}
            />
          )}
          {mood !== "all" && (
            <div className="path-info">
              <span>
                {activePath?.title} · #{numberOf(current.n)}
              </span>
              <button onClick={() => filter("all")}>
                All quotes <X size={14} />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  function toggleIndex() {
    if (listing) {
      clear();
      part("All sources");
    }
    browse(!listing);
    show(12);
    revealReader();
  }
  function browseButton() {
    return (
      <button
        className="browse-link"
        onClick={toggleIndex}
        aria-expanded={listing}
      >
        {listing ? <ArrowLeft size={17} /> : <LayoutGrid size={16} />}
        {listing ? "Back to reading" : "Browse all " + book.rows.length}
      </button>
    );
  }
  return (
    <section
      className="philosophy"
      ref={top}
      aria-label="The philosophy of life"
    >
      {!listing && (
        <>
          {panel(false)}
          <div className="needs">
            <h2>What do you need?</h2>
            {browseButton()}
          </div>
          <div
            className="path-selector"
            aria-label="Reading paths"
            role="group"
          >
            {moods.map(({ slug, title }) => {
              const ids = book.paths[slug];
              const art = illustration(ids[0]);
              return (
                <button
                  key={slug}
                  aria-label={title}
                  aria-pressed={slug === mood}
                  style={{ "--tint": art.color } as React.CSSProperties}
                  onClick={() => {
                    choose(slug);
                    revealReader();
                  }}
                >
                  <span
                    className="path-art"
                    style={{ backgroundImage: artwork(art) }}
                  />
                  <strong>{title}</strong>
                  <small>{ids.length} quotes</small>
                  {slug === mood && <Check size={21} />}
                </button>
              );
            })}
          </div>
        </>
      )}
      <div className="book-nav">
        {listing && browseButton()}
        <button onClick={() => finish(true)}>
          <Feather size={16} /> Closing passage
        </button>
        {guest ? (
          <button className="book-link" onClick={join}>
            <Bookmark size={15} />
            Sign in to save favorites
          </button>
        ) : (
          <button
            className="book-link"
            onClick={() => {
              clear();
              browse(true);
              part("Saved");
              show(12);
              revealReader();
            }}
          >
            <Heart size={15} />
            {starred.size} saved
          </button>
        )}
      </div>
      {listing && (
        <div className="quote-index">
          <div className="index-head">
            <strong>
              {matches.length} {matches.length === 1 ? "quote" : "quotes"}
            </strong>
            <select
              aria-label="Quote source"
              value={group}
              onChange={(e) => {
                part(e.target.value);
                show(12);
              }}
            >
              {["All sources", ...sections, ...(guest ? [] : ["Saved"])].map(
                (g) => (
                  <option key={g}>{g}</option>
                ),
              )}
            </select>
          </div>
          {matches.slice(0, shown).map((row) => (
            <button
              key={row.n}
              className="index-line"
              onClick={() => readAt(row.n)}
            >
              <i style={{ backgroundImage: artwork(illustration(row.n)) }}>
                <span>{numberOf(row.n)}</span>
              </i>
              <span>
                <b>{row.text}</b>
                <small>
                  {row.ref || row.theme} · {row.section}
                </small>
              </span>
              {starred.has(row.n) ? (
                <Heart size={15} fill="currentColor" />
              ) : (
                <ArrowUpRight size={17} />
              )}
            </button>
          ))}
          {!matches.length && (
            <p>
              {group === "Saved"
                ? "Tap the heart on a reading to save it."
                : "Try another word, quote number or source."}
            </p>
          )}
          {matches.length > shown && (
            <button
              className="action more-button"
              onClick={() => show((n) => n + 24)}
            >
              Show more quotes
            </button>
          )}
        </div>
      )}
      {focus && (
        <Modal title="Focus mode" onClose={() => expand(false)} wide>
          {panel(true)}
        </Modal>
      )}
      {picking && (
        <Modal title="Choose a scene" onClose={() => setPicking(false)} wide>
          <div className="scene-gallery">
            <button
              className="auto-scene"
              aria-pressed={!pinned}
              onClick={() => {
                pin(null);
                setPicking(false);
              }}
            >
              <Sparkles size={18} /> Match each quote{" "}
              {!pinned && <Check size={17} />}
            </button>
            <p>Or keep one scene while you read.</p>
            {scenes.map((s) => (
              <button
                key={s.name}
                aria-pressed={pinned === s}
                onClick={() => {
                  pin(s);
                  setPicking(false);
                }}
              >
                <span style={{ backgroundImage: artwork(s) }} />
                {s.title} {pinned === s && <Check size={16} />}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {end && <Closing book={book} close={() => finish(false)} />}
    </section>
  );
}
export function Shelf({
  book,
  query,
  open,
}: {
  book: Library;
  query: string;
  open: (n: number) => void;
}) {
  const rows = book.rows.filter((x) => matchesLine(x, query));
  if (!rows.length) return null;
  return (
    <div className="reading-search">
      <div className="index-head">
        <strong>
          {book.title} · {rows.length}
        </strong>
        <button onClick={() => open(0)}>
          View all <ArrowUpRight size={14} />
        </button>
      </div>
      {rows.slice(0, 3).map((row) => (
        <button key={row.n} className="index-line" onClick={() => open(row.n)}>
          <i>{numberOf(row.n)}</i>
          <span>{row.text}</span>
          <ArrowUpRight size={16} />
        </button>
      ))}
    </div>
  );
}
