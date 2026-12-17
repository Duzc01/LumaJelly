const VOLATILE_AUTH_PARAMS = new Set([
  "api_key",
  "apikey",
  "token",
  "x-emby-token",
  "x-mediabrowser-token",
]);

// Match utils/jellyfin/image/itemImageUrl.ts so Jellyfin URLs built by
// `itemImageUrl` already equal their canonical cache key — ensuring
// `ExpoImage.prefetch(url)` and `<Image source={{ uri, cacheKey }}>` hit the
// exact same Glide / SDWebImage cache entry.
const CANONICAL_PARAM_PRIORITY = new Map<string, number>([
  ["fillWidth", 0],
  ["fillHeight", 1],
  ["maxWidth", 2],
  ["maxHeight", 3],
  ["width", 4],
  ["height", 5],
  ["quality", 6],
  ["tag", 7],
  ["imageIndex", 8],
]);

const REMOTE_HTTP_SCHEME = /^https?:\/\//i;

/**
 * Whether a URI is a remote HTTP(S) image URL eligible for URL-keyed caching
 * and prefetching. Local assets (`file:`, `content:`, `res:`, `data:`,
 * `blurhash:`, `thumbhash:`) return false.
 */
export function isRemoteImageUrl(
  uri: string | null | undefined,
): uri is string {
  return typeof uri === "string" && REMOTE_HTTP_SCHEME.test(uri.trim());
}

/**
 * Builds a deterministic URL cache key for remote HTTP(S) images so that:
 * - Query parameter order differences hit the same disk/memory entry
 * - Volatile auth tokens (`api_key`, `token`, etc.) do not fragment the cache
 * - Default ports (`:80`, `:443`), uppercase scheme/host, and fragments are normalized
 * - Immutable identifiers like Jellyfin's `tag` and dimension params stay intact
 *
 * Returns `undefined` for non-HTTP(S) URIs or malformed URLs so local/inline
 * sources pass through untouched.
 */
export function getImageCacheKey(
  uri: string | null | undefined,
): string | undefined {
  if (!isRemoteImageUrl(uri)) {
    return undefined;
  }

  const trimmed = uri.trim();
  try {
    const parsed = new URL(trimmed);
    const protocol = parsed.protocol.toLowerCase();
    if (protocol !== "http:" && protocol !== "https:") {
      return undefined;
    }

    const hostname = parsed.hostname.toLowerCase();
    const isDefaultPort =
      (protocol === "http:" && parsed.port === "80") ||
      (protocol === "https:" && parsed.port === "443");
    const portSegment = parsed.port && !isDefaultPort ? `:${parsed.port}` : "";
    const pathname = parsed.pathname || "/";

    const entries: [string, string][] = [];
    parsed.searchParams.forEach((value, key) => {
      if (!VOLATILE_AUTH_PARAMS.has(key.toLowerCase())) {
        entries.push([key, value]);
      }
    });

    entries.sort(([keyA, valA], [keyB, valB]) => {
      if (keyA !== keyB) {
        const priorityA = CANONICAL_PARAM_PRIORITY.get(keyA);
        const priorityB = CANONICAL_PARAM_PRIORITY.get(keyB);
        if (priorityA !== undefined && priorityB !== undefined) {
          return priorityA - priorityB;
        }
        if (priorityA !== undefined) return -1;
        if (priorityB !== undefined) return 1;
        return keyA < keyB ? -1 : 1;
      }
      if (valA !== valB) return valA < valB ? -1 : 1;
      return 0;
    });

    const query = entries
      .map(
        ([key, value]) =>
          `${encodeURIComponent(key)}=${encodeURIComponent(value)}`,
      )
      .join("&");

    return `${protocol}//${hostname}${portSegment}${pathname}${query ? `?${query}` : ""}`;
  } catch {
    return undefined;
  }
}
