/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Music2,
  PictureInPicture2,
  Play,
  Video,
  X,
} from "lucide-react";
import type { Entity } from "@/lib/model";
import { parseLinkInstant, type LinkMeta } from "@/lib/link-preview";
import { useFloatingPlayer } from "./FloatingPlayer";

const previewCache = new Map<string, LinkMeta>();

function KindIcon({ kind }: { kind: LinkMeta["kind"] }) {
  if (kind === "video") return <Video size={13} />;
  if (kind === "music") return <Music2 size={13} />;
  if (kind === "photo") return <ImageIcon size={13} />;
  return <Globe size={13} />;
}

export default function LinkPreview({
  url,
  compact = false,
  autoFetch = true,
  defaultPlay = false,
  entry,
  onClear,
}: {
  url: string;
  compact?: boolean;
  autoFetch?: boolean;
  defaultPlay?: boolean;
  entry?: Entity;
  onClear?: () => void;
}) {
  const player = useFloatingPlayer();
  const instant = parseLinkInstant(url);
  const href = instant?.url || "";
  const [meta, setMeta] = useState<LinkMeta | null>(
    () => (href && previewCache.get(href)) || instant,
  );
  const [playing, setPlaying] = useState(defaultPlay);
  const [imgFailed, setImgFailed] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    setPlaying(defaultPlay);
    if (!href) {
      setMeta(null);
      return;
    }
    const base = parseLinkInstant(href);
    const cached = previewCache.get(href);
    if (cached) {
      setMeta(cached);
      setLoading(false);
      return;
    }
    setMeta(base);
    if (!autoFetch || !base || base.directMedia) return;

    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      fetch("/api/link-preview?url=" + encodeURIComponent(href))
        .then((r) => (r.ok ? r.json() : null))
        .then((data: LinkMeta | null) => {
          if (!active || !data || !data.url) return;
          const merged: LinkMeta = {
            ...base,
            ...data,
            embedUrl: data.embedUrl || base.embedUrl,
            embedHeight: data.embedHeight || base.embedHeight,
          };
          previewCache.set(href, merged);
          setMeta(merged);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 360);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [href, autoFetch, defaultPlay]);

  if (!meta) return null;

  const isMusicEmbed =
    meta.kind === "music" &&
    !!meta.embedUrl &&
    (meta.provider === "Spotify" ||
      meta.provider === "Apple Music" ||
      meta.provider === "SoundCloud");

  const showImg = !!meta.image && !imgFailed;

  return (
    <div className={"lp-card" + (compact ? " compact" : "")}>
      {onClear && (
        <button
          type="button"
          className="lp-close"
          onClick={onClear}
          aria-label="Remove link"
        >
          <X size={14} />
        </button>
      )}

      {/* Direct image preview */}
      {meta.directMedia === "image" && showImg && (
        <a
          href={meta.url}
          target="_blank"
          rel="noopener noreferrer"
          className="lp-media-box"
        >
          <img
            src={meta.image}
            alt={meta.title || meta.domain}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
          />
          <span className="lp-badge">
            <ImageIcon size={12} /> Photo
          </span>
        </a>
      )}

      {/* Direct video preview */}
      {meta.directMedia === "video" && (
        <div className="lp-media-box">
          <video controls playsInline preload="metadata" src={meta.url} />
          <div className="fp-media-bar" style={{ padding: "8px 12px" }}>
            <button
              type="button"
              className="fp-pop-btn"
              onClick={() =>
                player.play({
                  id: "url:" + meta.url,
                  kind: "video",
                  mode: "video",
                  src: meta.url,
                  title: entry?.title || meta.title || meta.domain,
                  subtitle: meta.domain,
                  externalUrl: meta.url,
                  entry,
                })
              }
            >
              <PictureInPicture2 size={13} /> Float player
            </button>
          </div>
        </div>
      )}

      {/* Direct audio preview */}
      {meta.directMedia === "audio" && (
        <div className="lp-audio-box">
          <audio controls preload="metadata" src={meta.url} />
          <div className="fp-media-bar" style={{ paddingTop: 8 }}>
            <button
              type="button"
              className="fp-pop-btn"
              onClick={() =>
                player.play({
                  id: "url:" + meta.url,
                  kind: "music",
                  mode: "audio",
                  src: meta.url,
                  title: entry?.title || meta.title || meta.domain,
                  subtitle: entry?.details.Artist || meta.domain,
                  externalUrl: meta.url,
                  entry,
                })
              }
            >
              <PictureInPicture2 size={13} /> Float player
            </button>
          </div>
        </div>
      )}

      {/* Music embed (Spotify / Apple Music / SoundCloud) */}
      {!meta.directMedia && isMusicEmbed && meta.embedUrl && (
        <div className="lp-embed-box">
          {playing ? (
            <iframe
              src={meta.embedUrl}
              title={meta.title || `${meta.provider} player`}
              height={meta.embedHeight || 166}
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
              referrerPolicy="strict-origin-when-cross-origin"
              loading="lazy"
            />
          ) : (
            <button
              type="button"
              className="lp-music-trigger"
              onClick={() => {
                player.play({
                  id: "embed:" + meta.embedUrl,
                  kind: "music",
                  mode: "iframe",
                  src: meta.embedUrl!,
                  title: entry?.title || meta.title || `${meta.provider} track`,
                  subtitle: entry?.details.Artist || meta.description || meta.provider,
                  poster: showImg ? meta.image : undefined,
                  embedHeight: meta.embedHeight || 166,
                  externalUrl: meta.url,
                  entry,
                });
              }}
            >
              {showImg ? (
                <img
                  src={meta.image}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                />
              ) : (
                <span className="lp-music-icon">
                  <Music2 size={20} />
                </span>
              )}
              <span className="lp-music-copy">
                <strong>{meta.title || `Play on ${meta.provider}`}</strong>
                <small>
                  {meta.description || `Load ${meta.provider} player`}
                </small>
              </span>
              <span className="lp-play-pill">
                <Play size={14} fill="currentColor" /> Play
              </span>
            </button>
          )}
        </div>
      )}

      {/* Video embed (YouTube / Vimeo / YouTube Music) */}
      {!meta.directMedia && !isMusicEmbed && meta.embedUrl && (
        <div className="lp-embed-box">
          {playing ? (
            <iframe
              src={meta.embedUrl}
              title={meta.title || `${meta.provider} video`}
              height={compact ? 210 : meta.embedHeight || 280}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          ) : (
            <button
              type="button"
              className="lp-video-poster"
              onClick={() =>
                player.play({
                  id: "embed:" + meta.embedUrl,
                  kind: meta.kind === "music" ? "music" : "video",
                  mode: "iframe",
                  src: meta.embedUrl!,
                  title: entry?.title || meta.title || `${meta.provider} video`,
                  subtitle: meta.description || meta.provider,
                  poster: showImg ? meta.image : undefined,
                  embedHeight: meta.embedHeight || 220,
                  externalUrl: meta.url,
                  entry,
                })
              }
              aria-label={`Play ${meta.title || meta.provider}`}
            >
              {showImg ? (
                <img
                  src={meta.image}
                  alt={meta.title || meta.provider || "Video preview"}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                />
              ) : (
                <div className="lp-poster-fallback">
                  <Video size={26} />
                </div>
              )}
              <span className="lp-poster-scrim" aria-hidden />
              <span className="lp-play-circle" aria-hidden>
                <Play size={20} fill="currentColor" />
              </span>
              <span className="lp-badge">
                <KindIcon kind={meta.kind} /> {meta.provider}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Webpage / Article thumbnail */}
      {!meta.directMedia && !meta.embedUrl && showImg && (
        <a
          href={meta.url}
          target="_blank"
          rel="noopener noreferrer"
          className="lp-media-box lp-web-img"
        >
          <img
            src={meta.image}
            alt={meta.title || meta.domain}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
          />
        </a>
      )}

      {/* Metadata footer */}
      <a
        href={meta.url}
        target="_blank"
        rel="noopener noreferrer"
        className="lp-meta"
      >
        <div className="lp-meta-copy">
          <span className="lp-site">
            <KindIcon kind={meta.kind} />
            {meta.siteName || meta.provider || meta.domain}
            {loading && <i className="lp-loading-dot" aria-label="Loading preview" />}
          </span>
          <strong>{meta.title || meta.domain}</strong>
          {meta.description && <small>{meta.description}</small>}
        </div>
        <span className="lp-open-icon" aria-hidden>
          {compact ? <ExternalLink size={14} /> : <ArrowUpRight size={16} />}
        </span>
      </a>
    </div>
  );
}
