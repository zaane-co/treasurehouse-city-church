/**
 * Sermon videos (roadmap 1.10): reads a pasted YouTube link, or a whole embed code, and gives back
 * what the player and the database need. The church pastes whatever YouTube gives them; nobody has
 * to know which part is the video's id. YouTube only (decided by the church, 2026-12-26).
 */

export type VideoProvider = "youtube";

export type Video = {
  provider: VideoProvider;
  /** 11 characters. */
  id: string;
  /** Where to start, when the link had a time in it (t=90, t=1m30s, start=30). */
  startSeconds?: number;
  /** For the player: YouTube's privacy-enhanced address. */
  embedUrl: string;
  /** For the "Open on YouTube" button. */
  watchUrl: string;
  /** YouTube's still picture. */
  thumbnailUrl: string;
};

const youtubeId = /^[A-Za-z0-9_-]{11}$/;

/** "1h2m3s", "90", "90s", "1:30" → seconds, or undefined. */
function seconds(value: string | null | undefined): number | undefined {
  if (!value) return undefined;
  const v = value.trim().toLowerCase();
  if (/^\d+s?$/.test(v)) return Number(v.replace("s", "")) || undefined;
  const hms = v.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (hms && (hms[1] || hms[2] || hms[3])) {
    return Number(hms[1] ?? 0) * 3600 + Number(hms[2] ?? 0) * 60 + Number(hms[3] ?? 0) || undefined;
  }
  const clock = v.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
  if (clock) return Number(clock[1] ?? 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3]) || undefined;
  return undefined;
}

/** The address inside pasted text: an embed code's src, or the first YouTube link in it. */
function addressIn(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  const src = text.match(/<iframe[^>]*\ssrc\s*=\s*["']([^"']+)["']/i);
  if (src) return src[1].replace(/&amp;/g, "&");
  const link = text.match(/(?:https?:\/\/)?(?:[\w-]+\.)*(?:youtube(?:-nocookie)?\.com|youtu\.be)\/[^\s"'<>]*/i);
  if (!link) return null;
  return /^https?:\/\//i.test(link[0]) ? link[0] : `https://${link[0]}`;
}

function youtube(id: string, start?: number): Video {
  return {
    provider: "youtube",
    id,
    ...(start ? { startSeconds: start } : {}),
    embedUrl: `https://www.youtube-nocookie.com/embed/${id}${start ? `?start=${start}` : ""}`,
    watchUrl: `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ""}`,
    thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  };
}

/** A pasted link or embed code → the video, or null when it isn't a YouTube video. */
export function parseVideo(input: string): Video | null {
  const address = addressIn(input);
  if (!address) return null;
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  const start = seconds(url.searchParams.get("t") ?? url.searchParams.get("start"));

  if (host === "youtu.be") {
    return parts[0] && youtubeId.test(parts[0]) ? youtube(parts[0], start) : null;
  }
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const v = url.searchParams.get("v");
    if (parts[0] === "watch" && v && youtubeId.test(v)) return youtube(v, start);
    if (["embed", "shorts", "live", "v", "e"].includes(parts[0] ?? "") && parts[1] && youtubeId.test(parts[1])) {
      return youtube(parts[1], start);
    }
  }
  return null;
}

/** The player and button addresses for a video saved in the database. */
export function videoFromSaved(id: string): Video {
  return youtube(id);
}
