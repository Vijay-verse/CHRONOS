export type LinkKind = "video" | "music" | "photo" | "article" | "link";

export type LinkMeta = {
  url: string;
  domain: string;
  kind: LinkKind;
  provider?: string;
  title?: string;
  description?: string;
  image?: string;
  siteName?: string;
  embedUrl?: string;
  directMedia?: "image" | "video" | "audio";
  embedHeight?: number;
};

const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif|bmp|svg)(?:[?#].*)?$/i;
const VIDEO_EXT = /\.(mp4|webm|mov|m4v|ogv)(?:[?#].*)?$/i;
const AUDIO_EXT = /\.(mp3|m4a|wav|ogg|aac|flac)(?:[?#].*)?$/i;

export function parseLinkInstant(raw: string): LinkMeta | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  } catch {
    return null;
  }

  const host = u.hostname.toLowerCase().replace(/^(?:www\.|m\.)/, "");
  const path = u.pathname;
  const href = u.href;

  // YouTube
  if (
    host === "youtu.be" ||
    host === "youtube.com" ||
    host === "youtube-nocookie.com" ||
    host === "music.youtube.com"
  ) {
    const id =
      host === "youtu.be"
        ? path.slice(1).split("/")[0]
        : u.searchParams.get("v") ||
          path.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/)?.[1] ||
          "";
    if (id && /^[\w-]{11}$/.test(id)) {
      const isMusic = host === "music.youtube.com";
      return {
        url: href,
        domain: host,
        kind: isMusic ? "music" : "video",
        provider: isMusic ? "YouTube Music" : "YouTube",
        siteName: isMusic ? "YouTube Music" : "YouTube",
        image: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0`,
        embedHeight: 280,
      };
    }
  }

  // Vimeo
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = path.match(/^\/(?:video\/)?(\d{6,12})/)?.[1];
    if (id) {
      return {
        url: href,
        domain: host,
        kind: "video",
        provider: "Vimeo",
        siteName: "Vimeo",
        embedUrl: `https://player.vimeo.com/video/${id}`,
        embedHeight: 280,
      };
    }
  }

  // Spotify
  if (host === "open.spotify.com") {
    const cleanPath = path.replace(/^\/intl-[a-z-]+/, "");
    const m = cleanPath.match(
      /^\/(track|album|playlist|episode|show)\/([A-Za-z0-9]+)/,
    );
    if (m) {
      const compact = m[1] === "track" || m[1] === "episode";
      return {
        url: href,
        domain: host,
        kind: "music",
        provider: "Spotify",
        siteName: "Spotify",
        embedUrl: `https://open.spotify.com/embed/${m[1]}/${m[2]}?utm_source=generator`,
        embedHeight: compact ? 152 : 232,
      };
    }
  }

  // Apple Music
  if (host === "music.apple.com") {
    const embed = `https://embed.music.apple.com${path}${u.search}`;
    const isSong = !!u.searchParams.get("i");
    return {
      url: href,
      domain: host,
      kind: "music",
      provider: "Apple Music",
      siteName: "Apple Music",
      embedUrl: embed,
      embedHeight: isSong ? 175 : 260,
    };
  }

  // SoundCloud
  if (host === "soundcloud.com" || host === "on.soundcloud.com") {
    return {
      url: href,
      domain: host,
      kind: "music",
      provider: "SoundCloud",
      siteName: "SoundCloud",
    };
  }

  // Direct image link
  if (IMAGE_EXT.test(path)) {
    return {
      url: href,
      domain: host,
      kind: "photo",
      provider: "Image",
      image: href,
      directMedia: "image",
      title: decodeURIComponent(path.split("/").pop() || host),
    };
  }

  // Direct video link
  if (VIDEO_EXT.test(path)) {
    return {
      url: href,
      domain: host,
      kind: "video",
      provider: "Video",
      directMedia: "video",
      title: decodeURIComponent(path.split("/").pop() || host),
    };
  }

  // Direct audio link
  if (AUDIO_EXT.test(path)) {
    return {
      url: href,
      domain: host,
      kind: "music",
      provider: "Audio",
      directMedia: "audio",
      title: decodeURIComponent(path.split("/").pop() || host),
    };
  }

  return {
    url: href,
    domain: host,
    kind: "link",
    siteName: host,
  };
}
