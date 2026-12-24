/* eslint-disable @next/next/no-img-element */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  GripHorizontal,
  Maximize2,
  Minimize2,
  Music2,
  PictureInPicture2,
  Video,
  X,
} from "lucide-react";
import type { Entity } from "@/lib/model";

export type FloatingMedia = {
  id: string;
  kind: "music" | "video";
  mode: "audio" | "video" | "iframe";
  src: string;
  title: string;
  subtitle?: string;
  poster?: string;
  embedHeight?: number;
  externalUrl?: string;
  entry?: Entity;
};

type PlayerContextValue = {
  active: FloatingMedia | null;
  play: (media: FloatingMedia) => void;
  stop: () => void;
};

const FloatingPlayerContext = createContext<PlayerContextValue>({
  active: null,
  play: () => {},
  stop: () => {},
});

export function useFloatingPlayer() {
  return useContext(FloatingPlayerContext);
}

function withAutoplay(src: string): string {
  try {
    const u = new URL(src);
    const host = u.hostname.toLowerCase();
    if (
      host.includes("youtube-nocookie.com") ||
      host.includes("youtube.com") ||
      host.includes("vimeo.com")
    ) {
      if (!u.searchParams.has("autoplay")) u.searchParams.set("autoplay", "1");
    }
    return u.href;
  } catch {
    return src;
  }
}

export function FloatingPlayerProvider({
  children,
  onOpenEntry,
}: {
  children: ReactNode;
  onOpenEntry?: (e: Entity) => void;
}) {
  const [active, setActive] = useState<FloatingMedia | null>(null);
  const [minimized, setMinimized] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const dragState = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const play = useCallback((media: FloatingMedia) => {
    setActive({
      ...media,
      src: media.mode === "iframe" ? withAutoplay(media.src) : media.src,
    });
    setMinimized(false);
  }, []);

  const stop = useCallback(() => {
    setActive(null);
    setMinimized(false);
    setExpanded(false);
  }, []);

  // Clamp position when viewport resizes
  useEffect(() => {
    const clamp = () => {
      if (!pos || !boxRef.current) return;
      const rect = boxRef.current.getBoundingClientRect();
      const maxX = Math.max(8, window.innerWidth - rect.width - 8);
      const maxY = Math.max(8, window.innerHeight - rect.height - 8);
      const nextX = Math.min(maxX, Math.max(8, pos.x));
      const nextY = Math.min(maxY, Math.max(8, pos.y));
      if (nextX !== pos.x || nextY !== pos.y) setPos({ x: nextX, y: nextY });
    };
    window.addEventListener("resize", clamp);
    return () => window.removeEventListener("resize", clamp);
  }, [pos]);

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button, a")) return;
    const el = boxRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragState.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = dragState.current;
    const el = boxRef.current;
    if (!d || !el) return;
    const rect = el.getBoundingClientRect();
    const nextX = Math.min(
      Math.max(8, d.origX + (e.clientX - d.startX)),
      Math.max(8, window.innerWidth - rect.width - 8),
    );
    const nextY = Math.min(
      Math.max(8, d.origY + (e.clientY - d.startY)),
      Math.max(8, window.innerHeight - rect.height - 8),
    );
    setPos({ x: nextX, y: nextY });
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragState.current) return;
    dragState.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }
  }

  async function toggleNativePiP() {
    const vid = videoRef.current;
    if (!vid || typeof document === "undefined") return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if ("requestPictureInPicture" in vid) {
        await vid.requestPictureInPicture();
      }
    } catch {
      // Browser may block PiP silently
    }
  }

  const isVideo = active?.kind === "video";
  const frameHeight = expanded
    ? Math.min(340, Math.round((active?.embedHeight || 220) * 1.3))
    : active?.mode === "iframe"
      ? Math.min(260, active?.embedHeight || (isVideo ? 200 : 152))
      : undefined;

  return (
    <FloatingPlayerContext.Provider value={{ active, play, stop }}>
      {children}
      {active && (
        <aside
          ref={boxRef}
          className={[
            "fp-dock",
            isVideo ? "is-video" : "is-music",
            minimized ? "is-min" : "",
            expanded ? "is-wide" : "",
          ].join(" ")}
          style={
            pos
              ? { left: `${pos.x}px`, top: `${pos.y}px`, right: "auto", bottom: "auto" }
              : undefined
          }
          aria-label="Floating media player"
        >
          <div
            className="fp-head"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <span className="fp-drag" aria-hidden>
              <GripHorizontal size={15} />
            </span>
            <span className="fp-kind-ic" aria-hidden>
              {isVideo ? <Video size={14} /> : <Music2 size={14} />}
            </span>
            <div className="fp-title">
              <strong>{active.title}</strong>
              {active.subtitle && !minimized && <small>{active.subtitle}</small>}
            </div>
            <div className="fp-btns">
              {active.mode === "video" && !minimized && (
                <button
                  type="button"
                  title="Browser Picture-in-Picture"
                  aria-label="Toggle Picture-in-Picture"
                  onClick={() => void toggleNativePiP()}
                >
                  <PictureInPicture2 size={14} />
                </button>
              )}
              {!minimized && isVideo && (
                <button
                  type="button"
                  title={expanded ? "Compact size" : "Larger size"}
                  aria-label={expanded ? "Compact size" : "Larger size"}
                  onClick={() => setExpanded((v) => !v)}
                >
                  {expanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                </button>
              )}
              {active.entry && onOpenEntry && (
                <button
                  type="button"
                  title="Open entry"
                  aria-label="Open entry"
                  onClick={() => onOpenEntry(active.entry!)}
                >
                  <ExternalLink size={13} />
                </button>
              )}
              <button
                type="button"
                title={minimized ? "Show player" : "Minimize player"}
                aria-label={minimized ? "Show player" : "Minimize player"}
                onClick={() => setMinimized((v) => !v)}
              >
                {minimized ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>
              <button
                type="button"
                className="fp-close"
                title="Close player"
                aria-label="Close player"
                onClick={stop}
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {/* Keep media element mounted while minimized so playback never stops! */}
          <div className={"fp-body" + (minimized ? " fp-hidden" : "")}>
            {active.mode === "video" && (
              <video
                ref={videoRef}
                key={active.id}
                controls
                autoPlay
                playsInline
                poster={active.poster}
                src={active.src}
                className="fp-video"
              />
            )}
            {active.mode === "audio" && (
              <div className="fp-audio-wrap">
                {active.poster && (
                  <img src={active.poster} alt="" className="fp-cover" />
                )}
                <audio
                  key={active.id}
                  controls
                  autoPlay
                  src={active.src}
                  className="fp-audio"
                />
              </div>
            )}
            {active.mode === "iframe" && (
              <iframe
                key={active.id}
                src={active.src}
                title={active.title}
                height={frameHeight || 166}
                allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
                className="fp-iframe"
              />
            )}
          </div>
        </aside>
      )}
    </FloatingPlayerContext.Provider>
  );
}
