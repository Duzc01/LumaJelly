/**
 * Rewrites GitHub release API and APK download URLs through a user-supplied
 * reverse proxy / GitHub acceleration endpoint (e.g. `https://gh-proxy.com/`,
 * `https://proxy.example.com/?url={url}`, or a LAN reverse proxy).
 */

const TEMPLATE_PLACEHOLDER = /\{url\}|\{raw_url\}|%s/;
const PROTOCOL_PATTERN = /^[a-z][a-z0-9+.-]*:\/\//i;
const IPV4_PATTERN = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const HTTP_PROXY_ORIGIN = /^http:\/\/(\[[^\]]+\]|[^/:?#@]+):(\d+)\/$/i;

export interface LanHttpUpdateProxy {
  host: string;
  port: number;
}

function isLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower.endsWith(".local") ||
    lower.endsWith(".lan") ||
    lower === "[::1]"
  ) {
    return true;
  }
  if (!IPV4_PATTERN.test(lower)) return false;
  const parts = lower.split(".").map(Number);
  if (parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false;
  }
  const [first, second] = parts;
  return (
    first === 10 ||
    first === 127 ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  );
}

function isValidProxyHostname(hostname: string): boolean {
  if (!hostname || /\s/.test(hostname)) return false;
  if (hostname === "localhost" || hostname.startsWith("[")) return true;
  if (IPV4_PATTERN.test(hostname)) {
    return hostname
      .split(".")
      .map(Number)
      .every((part) => Number.isInteger(part) && part >= 0 && part <= 255);
  }
  return (
    hostname.includes(".") &&
    !hostname.startsWith(".") &&
    !hostname.endsWith(".")
  );
}

function extractLeadingHost(raw: string): string {
  const slashIndex = raw.indexOf("/");
  const queryIndex = raw.indexOf("?");
  const endIndex = [slashIndex, queryIndex]
    .filter((index) => index >= 0)
    .reduce((min, index) => Math.min(min, index), raw.length);
  const authority = raw.slice(0, endIndex);
  if (authority.startsWith("[")) {
    const closeBracket = authority.indexOf("]");
    return closeBracket >= 0 ? authority.slice(0, closeBracket + 1) : authority;
  }
  const colonIndex = authority.indexOf(":");
  return colonIndex >= 0 ? authority.slice(0, colonIndex) : authority;
}

/**
 * Validates and normalizes a user-entered update proxy URL.
 * Returns `null` when empty or invalid.
 */
export function normalizeUpdateProxyUrl(
  raw: string | null | undefined,
): string | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed || /\s/.test(trimmed)) return null;

  let candidate = trimmed;
  if (!PROTOCOL_PATTERN.test(candidate)) {
    if (candidate.includes("://")) return null;
    const host = extractLeadingHost(candidate);
    const scheme = isLocalHostname(host) ? "http://" : "https://";
    candidate = `${scheme}${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(
      candidate.replace(/\{url\}|\{raw_url\}|%s/g, "placeholder"),
    );
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }
  if (!isValidProxyHostname(parsed.hostname)) {
    return null;
  }

  if (TEMPLATE_PLACEHOLDER.test(candidate) || candidate.endsWith("=")) {
    return candidate;
  }
  return candidate.endsWith("/") ? candidate : `${candidate}/`;
}

/**
 * Resolves the active proxy URL from persisted settings.
 * Returns `null` when disabled or invalid.
 */
export function resolveActiveUpdateProxyUrl(
  enabled: boolean | undefined,
  rawUrl: string | null | undefined,
): string | null {
  if (!enabled) return null;
  return normalizeUpdateProxyUrl(rawUrl);
}

export function resolveLanHttpUpdateProxy(
  proxyUrl: string | null | undefined,
): LanHttpUpdateProxy | null {
  const normalized = normalizeUpdateProxyUrl(proxyUrl);
  const match = normalized?.match(HTTP_PROXY_ORIGIN);
  if (!match || !isLocalHostname(match[1])) return null;
  const port = Number(match[2]);
  if (port < 1 || port > 65535) return null;
  const host = match[1].replace(/^\[|\]$/g, "");
  return { host, port };
}

/**
 * Rewrites a target GitHub URL through the normalized proxy URL.
 * Leaves `targetUrl` untouched when no valid proxy is provided or when it
 * already starts with the same proxy prefix.
 */
export function applyUpdateProxy(
  targetUrl: string,
  proxyUrl: string | null | undefined,
): string {
  const normalized = normalizeUpdateProxyUrl(proxyUrl);
  if (!normalized) return targetUrl;

  if (normalized.includes("{raw_url}")) {
    return normalized.replace(/\{raw_url\}/g, targetUrl);
  }
  if (normalized.includes("{url}") || normalized.includes("%s")) {
    const queryIndex = normalized.indexOf("?");
    const placeholderIndex = Math.min(
      normalized.includes("{url}") ? normalized.indexOf("{url}") : Infinity,
      normalized.includes("%s") ? normalized.indexOf("%s") : Infinity,
    );
    const replacement =
      queryIndex >= 0 && placeholderIndex > queryIndex
        ? encodeURIComponent(targetUrl)
        : targetUrl;
    return normalized.replace(/\{url\}|%s/g, replacement);
  }
  if (normalized.endsWith("=")) {
    if (targetUrl.startsWith(normalized)) return targetUrl;
    return `${normalized}${encodeURIComponent(targetUrl)}`;
  }

  if (targetUrl.startsWith(normalized)) return targetUrl;
  return `${normalized}${targetUrl}`;
}
