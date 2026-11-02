/**
 * Premium videos are hosted on YouTube or as public Google Drive files and
 * played through each provider's embed player. Direct video file URLs
 * (MP4/MOV/WebM, e.g. older Cloudinary uploads) are still accepted so existing
 * content keeps playing in a native <video> element.
 */
export type VideoSource =
  | { kind: "youtube"; id: string; embedUrl: string; watchUrl: string }
  | { kind: "gdrive"; id: string; embedUrl: string; watchUrl: string }
  | { kind: "file"; url: string };

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const DRIVE_HOSTS = new Set(["drive.google.com", "docs.google.com"]);
const DRIVE_ID = /^[A-Za-z0-9_-]{10,}$/;
const VIDEO_FILE = /\.(mp4|m4v|mov|webm)$/i;

export const VIDEO_URL_REQUIREMENT =
  "Use a YouTube link or a public Google Drive video link.";

function youtubeId(url: URL): string | null {
  if (url.hostname === "youtu.be") return url.pathname.split("/")[1] ?? null;
  if (!YOUTUBE_HOSTS.has(url.hostname)) return null;
  if (url.pathname === "/watch") return url.searchParams.get("v");
  const [, prefix, id] = url.pathname.split("/");
  return prefix && ["embed", "shorts", "live", "v"].includes(prefix)
    ? (id ?? null)
    : null;
}

function driveId(url: URL): string | null {
  if (!DRIVE_HOSTS.has(url.hostname)) return null;
  // /file/d/<id>/view, /file/d/<id>/preview, /file/d/<id>
  const match = url.pathname.match(/^\/file\/d\/([^/]+)/);
  if (match) return match[1] ?? null;
  // /open?id=<id>, /uc?id=<id>&export=download
  if (url.pathname === "/open" || url.pathname === "/uc") {
    return url.searchParams.get("id");
  }
  return null;
}

export function parseVideoUrl(value: string | null | undefined): VideoSource | null {
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;

  const youtube = youtubeId(url);
  if (youtube && YOUTUBE_ID.test(youtube)) {
    return {
      kind: "youtube",
      id: youtube,
      embedUrl: `https://www.youtube-nocookie.com/embed/${youtube}?rel=0`,
      watchUrl: `https://www.youtube.com/watch?v=${youtube}`,
    };
  }

  const drive = driveId(url);
  if (drive && DRIVE_ID.test(drive)) {
    return {
      kind: "gdrive",
      id: drive,
      embedUrl: `https://drive.google.com/file/d/${drive}/preview`,
      watchUrl: `https://drive.google.com/file/d/${drive}/view`,
    };
  }

  if (VIDEO_FILE.test(url.pathname)) return { kind: "file", url: url.toString() };
  return null;
}
