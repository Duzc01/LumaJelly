import type { Api } from "@jellyfin/sdk";

const CONTAINER_MIME_MAP: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/x-m4v",
  mkv: "video/x-matroska",
  matroska: "video/x-matroska",
  webm: "video/webm",
  ts: "video/mp2t",
  mpegts: "video/mp2t",
  m2ts: "video/mp2t",
  mov: "video/quicktime",
  avi: "video/x-msvideo",
  flv: "video/x-flv",
  hls: "application/vnd.apple.mpegurl",
  m3u8: "application/vnd.apple.mpegurl",
  wmv: "video/x-ms-wmv",
};

/**
 * Ensures a video URL is fetchable by a LAN DLNA renderer (which cannot send custom
 * Authorization headers). Appends `ApiKey` for same-origin Jellyfin URLs when missing,
 * leaves external HTTP streams untouched, and rejects non-HTTP local file URLs.
 */
export function resolveDlnaStreamUrl(
  streamUrl: string | null | undefined,
  api?: Pick<Api, "basePath" | "accessToken"> | null,
): string | null {
  const trimmed = streamUrl?.trim();
  if (!trimmed) return null;
  if (!/^https?:\/\//i.test(trimmed)) return null;

  if (!api?.basePath || !api?.accessToken) {
    return trimmed;
  }

  try {
    const targetUrl = new URL(trimmed);
    const serverUrl = new URL(api.basePath);
    if (targetUrl.origin !== serverUrl.origin) {
      return trimmed;
    }
    const hasApiKey = Array.from(targetUrl.searchParams.keys()).some(
      (key) =>
        key.toLowerCase() === "api_key" || key.toLowerCase() === "apikey",
    );
    if (!hasApiKey) {
      targetUrl.searchParams.set("ApiKey", api.accessToken);
    }
    if (
      /\/Videos\/[^/]+\/stream$/.test(targetUrl.pathname) &&
      targetUrl.searchParams.get("static")?.toLowerCase() === "true"
    ) {
      const container = targetUrl.searchParams
        .get("container")
        ?.split(",")[0]
        ?.trim()
        .toLowerCase();
      if (
        container &&
        container !== "hls" &&
        container !== "m3u8" &&
        /^[a-z0-9]{2,5}$/.test(container)
      ) {
        targetUrl.pathname = `${targetUrl.pathname}.${container}`;
      }
    }
    return targetUrl.toString();
  } catch {
    return trimmed;
  }
}

export function resolveDlnaMimeType(
  container?: string | null,
  streamUrl?: string | null,
): string {
  if (streamUrl && /\.m3u8(\?|$)/i.test(streamUrl)) {
    return "application/vnd.apple.mpegurl";
  }
  const normalizedContainer = container?.split(",")[0]?.trim().toLowerCase();
  if (normalizedContainer && CONTAINER_MIME_MAP[normalizedContainer]) {
    return CONTAINER_MIME_MAP[normalizedContainer];
  }
  if (streamUrl) {
    const match = streamUrl.match(/\.([a-z0-9]{2,5})(\?|$)/i);
    const ext = match?.[1]?.toLowerCase();
    if (ext && CONTAINER_MIME_MAP[ext]) {
      return CONTAINER_MIME_MAP[ext];
    }
  }
  return "video/mp4";
}

export function formatDlnaTime(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const paddedSecs = String(secs).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${paddedSecs}`;
  }
  return `${minutes}:${paddedSecs}`;
}
