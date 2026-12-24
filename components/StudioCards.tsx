/* eslint-disable @next/next/no-img-element */
import { useRef, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  StickyNote,
  CalendarDays,
  Heart,
  Camera,
  Music2,
  Image as Photo,
  Quote,
  Target,
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  Play,
  Video,
  Images,
  MapPin,
  PictureInPicture2,
} from "lucide-react";
import type { Entity } from "@/lib/model";
import {
  kind,
  shots,
  media,
  progress,
  loved,
  safe,
  when,
  format,
} from "@/lib/studio";
import { extractLinks, stripRichText } from "@/lib/rich-text";
import {
  formatLabel,
  getNoteFormat,
  noteStyleClass,
  safeParseTable,
  safeParseTree,
} from "@/lib/note-types";
import { parseLinkInstant } from "@/lib/link-preview";
import Modal from "./Modal";
import RichText from "./RichText";
import LinkPreview from "./LinkPreview";
import NoteTree from "./NoteTree";
import { useFloatingPlayer } from "./FloatingPlayer";
import { papers } from "./StudioEditor";
export const symbols = {
  Note: StickyNote,
  Journal: BookOpen,
  Date: CalendarDays,
  Favorite: Heart,
  Memory: Camera,
  Photo,
  Song: Music2,
  Goal: Target,
  Quote,
};
type Props = {
  entry: Entity;
  open: () => void;
  favorite: () => void;
  disabled: boolean;
};
export function Tile({ entry: e, open, favorite, disabled }: Props) {
  const player = useFloatingPlayer();
  const k = kind(e),
    d = e.details,
    pics = shots(e),
    src = pics[0],
    music = k === "Song" || format(e) === "Music",
    video = format(e) === "Video",
    isQ = k === "Quote",
    goal = k === "Goal";
  const icon = music ? Music2 : video ? Video : symbols[k];
  const Icon = icon;
  const tone =
    d.Paper ||
    (
      {
        Date: "rose",
        Song: "blue",
        Goal: "sage",
        Quote: "lavender",
        Note: "butter",
      } as Record<string, string>
    )[k] ||
    "lavender";
  const bg = src || (music && d.Cover === "sky" ? "/album/sky.webp" : "");
  const text = isQ ? e.content || e.title : e.title;
  return (
    <article
      className={
        "tile " +
        (src && !music && !goal ? "has-pic " : "") +
        (music ? "record " : "") +
        (isQ ? "words " : "") +
        (goal ? "target-tile" : "")
      }
      style={
        {
          "--tint": papers[tone as keyof typeof papers] || papers.lavender,
        } as React.CSSProperties
      }
    >
      <button
        type="button"
        className="tile-hit"
        onClick={open}
        aria-label={"Open " + e.title}
      >
        {src && <img loading="lazy" className="tile-pic" src={src} alt="" />}
        <span className="type-tag">
          <Icon size={15} />
          {video ? "Video" : music ? "Music" : k}
          {(k === "Note" || k === "Journal") && getNoteFormat(d) !== "standard" && (
            <span className="note-chip-badge">{formatLabel(getNoteFormat(d))}</span>
          )}
          {d.NoteBadge && <span className="note-chip-badge">{d.NoteBadge}</span>}
        </span>
        {music && (
          <span className="disc-art">
            <i />
            <span style={bg ? { backgroundImage: "url(" + bg + ")" } : {}}>
              {!bg && <Music2 size={36} />}
            </span>
          </span>
        )}
        {video && (
          <span className="media-play">
            <Play size={21} fill="currentColor" />
          </span>
        )}
        {!music && !src && k === "Date" && (
          <span className="date-stamp">
            {Number(e.event_date.slice(-2))}
            <small>
              {new Date(e.event_date + "T12:00:00").toLocaleString("en-US", {
                month: "long",
              })}
            </small>
          </span>
        )}
        <span className="tile-copy">
          <strong>{isQ && e.content ? "“" + stripRichText(text) + "”" : text}</strong>
          {!goal && !isQ && !video && !music && (!src || d.Location) && (
            <span className="excerpt">
              {src && d.Location ? (
                <>
                  <MapPin size={13} /> {d.Location}
                </>
              ) : (
                stripRichText(e.content)
              )}
            </span>
          )}
          {isQ && d.Author && <span className="byline">{d.Author}</span>}
          {music && (
            <span className="byline">{d.Artist || d.File || "Music"}</span>
          )}
          {goal && (
            <>
              <span className="meter">
                <i style={{ width: progress(e) + "%" }} />
              </span>
              <span className="byline">
                {progress(e)}% ·{" "}
                {progress(e) === 100
                  ? "Complete"
                  : d["Due date"]
                    ? "Due " + when(d["Due date"])
                    : "In progress"}
              </span>
            </>
          )}
        </span>
        <span className="tile-base">
          <span>{d.Mood || when(e.event_date)}</span>
          {pics.length > 1 ? (
            <span>
              <Images size={14} /> {pics.length}
            </span>
          ) : (
            <ArrowUpRight size={16} />
          )}
        </span>
      </button>
      <button
        type="button"
        className="save-heart"
        disabled={disabled}
        aria-label={
          (loved(e) ? "Remove from favorites · " : "Add to favorites · ") +
          e.title
        }
        aria-pressed={loved(e)}
        onClick={favorite}
      >
        <Heart size={17} fill={loved(e) ? "currentColor" : "none"} />
      </button>
      {(() => {
        const hasUploadedMedia = !!d.Media;
        const linkMeta = e.source ? parseLinkInstant(e.source) : null;
        const canFloatLink =
          !!linkMeta && (!!linkMeta.embedUrl || linkMeta.directMedia === "video" || linkMeta.directMedia === "audio");
        if (!hasUploadedMedia && !canFloatLink) return null;
        return (
          <button
            type="button"
            className="tile-float-btn"
            aria-label={`Play ${e.title} in floating player`}
            title="Play in floating player"
            onClick={(ev) => {
              ev.stopPropagation();
              if (hasUploadedMedia) {
                const isVid = d.MediaType === "Video";
                player.play({
                  id: "media:" + d.Media,
                  kind: isVid ? "video" : "music",
                  mode: isVid ? "video" : "audio",
                  src: media(d.Media),
                  title: e.title,
                  subtitle: d.Artist || d.File || (isVid ? "Video" : "Music"),
                  poster: src || undefined,
                  entry: e,
                });
              } else if (linkMeta) {
                player.play({
                  id: "link:" + linkMeta.url,
                  kind: linkMeta.kind === "music" ? "music" : "video",
                  mode: linkMeta.directMedia === "video" ? "video" : linkMeta.directMedia === "audio" ? "audio" : "iframe",
                  src: linkMeta.embedUrl || linkMeta.url,
                  title: e.title,
                  subtitle: d.Artist || linkMeta.provider || linkMeta.domain,
                  poster: linkMeta.image || src || undefined,
                  embedHeight: linkMeta.embedHeight || 210,
                  externalUrl: linkMeta.url,
                  entry: e,
                });
              }
            }}
          >
            <Play size={14} fill="currentColor" />
          </button>
        );
      })()}
    </article>
  );
}
export function Reader({
  entry: e,
  example,
  edit,
  close,
  favorite,
  move,
}: {
  entry: Entity;
  example: boolean;
  edit: () => void;
  close: () => void;
  favorite: () => void;
  move?: (n: number) => void;
}) {
  const [n, pick] = useState(0),
    player = useFloatingPlayer(),
    mediaRef = useRef<HTMLMediaElement | null>(null),
    pics = shots(e),
    d = e.details,
    k = kind(e),
    steps = (d.Steps || "").split("\n").filter(Boolean),
    checked = (d.Checked || "").split(",");
  return (
    <Modal title={k === "Quote" ? "Motivation" : k} wide onClose={close}>
      <div className="reading">
        {pics.length > 0 && (
          <div className="gallery">
            <img src={pics[n]} alt={e.title + " · photo " + (n + 1)} />
            {pics.length > 1 && (
              <>
                <button
                  className="prev"
                  aria-label="Previous photo"
                  onClick={() => pick((n + pics.length - 1) % pics.length)}
                >
                  <ChevronLeft />
                </button>
                <button
                  className="next"
                  aria-label="Next photo"
                  onClick={() => pick((n + 1) % pics.length)}
                >
                  <ChevronRight />
                </button>
                <small>
                  {n + 1} / {pics.length}
                </small>
              </>
            )}
            <a
              download={e.title + "-" + (n + 1) + ".jpg"}
              href={pics[n]}
              aria-label="Download photo"
            >
              <Download size={17} />
            </a>
          </div>
        )}
        <span className="date-line">
          {when(e.event_date, true)}
          {[d.Location, d.Mood, d.Artist].filter(Boolean).map((s, i) => (
            <span key={i}> · {s}</span>
          ))}
        </span>
        {k === "Quote" && e.content ? (
          <>
            {d.Verse && <div className="devanagari">{d.Verse}</div>}
            <blockquote>“{stripRichText(e.content)}”</blockquote>
            {d.Author && <p>{d.Author}</p>}
            {!e.content.startsWith(e.title) && <strong>{e.title}</strong>}
          </>
        ) : (
          <>
            <h2>
              {e.title}
              {d.NoteBadge && (
                <span className="note-chip-badge">{d.NoteBadge}</span>
              )}
            </h2>
            {(k === "Note" || k === "Journal") && getNoteFormat(d) === "tree" ? (
              <div className={noteStyleClass(d)}>
                <NoteTree nodes={safeParseTree(d.TreeData)} readOnly />
              </div>
            ) : (k === "Note" || k === "Journal") &&
              getNoteFormat(d) === "cornell" ? (
              <div className={"nfmt-cornell " + noteStyleClass(d)}>
                <div className="nfmt-cornell-top">
                  <div className="nfmt-zone cues">
                    <span>Cues & questions</span>
                    <RichText content={d.CornellCues || "—"} />
                  </div>
                  <div className="nfmt-zone notes">
                    <span>Main notes</span>
                    <RichText content={e.content || "—"} />
                  </div>
                </div>
                {d.CornellSummary && (
                  <div className="nfmt-zone summary">
                    <span>Summary & takeaway</span>
                    <RichText content={d.CornellSummary} />
                  </div>
                )}
              </div>
            ) : (k === "Note" || k === "Journal") &&
              getNoteFormat(d) === "columns" ? (
              <div className={"nfmt-twocol " + noteStyleClass(d)}>
                <div className="nfmt-col">
                  <strong className="nfmt-col-title">
                    {d.ColLeftTitle || "Left"}
                  </strong>
                  <RichText content={e.content || "—"} />
                </div>
                <div className="nfmt-col">
                  <strong className="nfmt-col-title">
                    {d.ColRightTitle || "Right"}
                  </strong>
                  <RichText content={d.ColRight || "—"} />
                </div>
              </div>
            ) : (k === "Note" || k === "Journal") &&
              getNoteFormat(d) === "table" ? (
              <div className={"nfmt-table-scroll " + noteStyleClass(d)}>
                {(() => {
                  const tbl = safeParseTable(d.TableData);
                  return (
                    <table className="nfmt-read-table">
                      <thead>
                        <tr>
                          {tbl.headers.map((h, i) => (
                            <th key={i}>{h || `Column ${i + 1}`}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {tbl.rows.map((row, ri) => (
                          <tr key={ri}>
                            {row.map((cell, ci) => (
                              <td key={ci}>{cell}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  );
                })()}
              </div>
            ) : (
              e.content &&
              e.content !== e.title && (
                <div
                  className={
                    (k === "Note" || k === "Journal") &&
                    (d.NotePattern ||
                      d.NoteFont ||
                      d.NoteSize ||
                      d.NoteSpacing ||
                      d.NoteAlign)
                      ? `nstyle-reader-box ${noteStyleClass(d)}`
                      : ""
                  }
                >
                  <RichText content={e.content} />
                </div>
              )
            )}
          </>
        )}
        {k === "Goal" && (
          <>
            <div className="meter">
              <i style={{ width: progress(e) + "%" }} />
            </div>
            <b>
              {progress(e)}% complete{" "}
              {d["Due date"] && " · Due " + when(d["Due date"])}
            </b>
            {steps.map((s, i) => (
              <div
                key={i}
                className={checked.includes(String(i)) ? "done-step" : ""}
              >
                {checked.includes(String(i)) ? "✓ " : "○ "}
                {s}
              </div>
            ))}
          </>
        )}
        {d.Media && (
          <>
            {d.MediaType === "Video" ? (
              <video
                ref={(el) => {
                  mediaRef.current = el;
                }}
                controls
                playsInline
                src={media(d.Media)}
              />
            ) : (
              <audio
                ref={(el) => {
                  mediaRef.current = el;
                }}
                controls
                src={media(d.Media)}
              />
            )}
            <div className="fp-media-bar">
              <button
                type="button"
                className="fp-pop-btn"
                onClick={() => {
                  mediaRef.current?.pause();
                  const isVid = d.MediaType === "Video";
                  player.play({
                    id: "media:" + d.Media,
                    kind: isVid ? "video" : "music",
                    mode: isVid ? "video" : "audio",
                    src: media(d.Media),
                    title: e.title,
                    subtitle: d.Artist || d.File || (isVid ? "Video" : "Music"),
                    poster: pics[0] || undefined,
                    entry: e,
                  });
                }}
              >
                <PictureInPicture2 size={14} /> Float player
              </button>
              <a
                className="low"
                href={media(d.Media)}
                download={d.File || "media"}
              >
                <Download size={15} />
                Download {d.MediaType === "Video" ? "video" : "music"}
              </a>
            </div>
          </>
        )}
        {e.source && safe(e.source) && <LinkPreview url={e.source} entry={e} />}
        {(() => {
          const inlineUrls = extractLinks(e.content, 3).filter(
            (u) => u !== e.source.trim(),
          );
          return inlineUrls.length > 0 ? (
            <div className="lp-stack" aria-label="Link previews">
              {inlineUrls.slice(0, 2).map((u) => (
                <LinkPreview key={u} url={u} compact />
              ))}
            </div>
          ) : null;
        })()}
        {!!e.tags.length && (
          <small>{e.tags.map((tag) => "#" + tag).join("  ")}</small>
        )}
        <div className="row-actions">
          {move && (
            <>
              <button
                className="action"
                aria-label="Previous inspiration"
                onClick={() => move(-1)}
              >
                <ChevronLeft size={17} />
              </button>
              <button
                className="action"
                aria-label="Next inspiration"
                onClick={() => move(1)}
              >
                <ChevronRight size={17} />
              </button>
            </>
          )}
          {!example && (
            <button
              className="action"
              onClick={favorite}
              aria-label="Toggle favorite"
            >
              <Heart size={17} fill={loved(e) ? "currentColor" : "none"} />
            </button>
          )}
          <button className="action fill" onClick={edit}>
            <Pencil size={15} />
            {example ? "Start yours" : "Edit entry"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
export function CalendarView({
  rows,
  date,
  select,
  add,
  open,
}: {
  rows: Entity[];
  date: string;
  select: (d: string) => void;
  add: () => void;
  open: (r: Entity) => void;
}) {
  const first = new Date(date.slice(0, 7) + "-01T12:00:00"),
    month = first.getMonth();
  const key = (n: number) => date.slice(0, 8) + String(n).padStart(2, "0");
  const next = (n: number) => {
    const d = new Date(first);
    d.setMonth(month + n);
    select(
      d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-01",
    );
  };
  const events = (d: string) =>
    rows.filter(
      (e) =>
        e.event_date === d ||
        (kind(e) === "Goal" && e.details["Due date"] === d),
    );
  return (
    <section className="month-pane">
      <div>
        <div className="row-actions">
          <button
            className="action"
            aria-label="Previous month"
            onClick={() => next(-1)}
          >
            <ChevronLeft size={17} />
          </button>
          <h2>
            {first.toLocaleDateString("en-US", {
              month: "long",
              year: "numeric",
            })}
          </h2>
          <button
            className="action"
            aria-label="Next month"
            onClick={() => next(1)}
          >
            <ChevronRight size={17} />
          </button>
        </div>
        <div className="week-grid">
          {"SMTWTFS".split("").map((l, i) => (
            <b key={i}>{l}</b>
          ))}
          {Array.from({ length: first.getDay() }, (_, i) => (
            <i key={"b" + i} />
          ))}
          {Array.from(
            { length: new Date(first.getFullYear(), month + 1, 0).getDate() },
            (_, i) => (
              <button
                key={i}
                aria-pressed={date === key(i + 1)}
                onClick={() => select(key(i + 1))}
              >
                {i + 1}
                {events(key(i + 1)).length > 0 && <i />}
              </button>
            ),
          )}
        </div>
      </div>
      <div>
        <h2>{when(date, true)}</h2>
        {events(date).map((r) => (
          <button key={r.id} className="event-link" onClick={() => open(r)}>
            {r.details["Due date"] === date ? "Due · " : ""}
            {r.title} <ArrowUpRight size={14} />
          </button>
        ))}
        {!events(date).length && <p>No entries for this day.</p>}
        <button className="action" onClick={add}>
          + Add on this date
        </button>
      </div>
    </section>
  );
}
