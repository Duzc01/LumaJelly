import { type Api, Jellyfin } from "@jellyfin/sdk";
import type {
  BaseItemDto,
  UserDto,
} from "@jellyfin/sdk/lib/generated-client/models";
import { getAuthenticationApi } from "@jellyfin/sdk/lib/utils/api";
import { getDeviceName, getOrSetDeviceId } from "@/utils/device";
import { createApiWithCustomHeaders } from "@/utils/jellyfin/createApi";
import {
  getAccountCredential,
  type SavedServer,
  saveAccountCredential,
} from "@/utils/secureCredentials";
import { APP_VERSION } from "@/utils/version";

export const ALL_SERVERS_FILTER = "all" as const;

export interface ServerSession {
  /** Stable identifier for this server+account pair (`normalizedUrl::userId`). */
  key: string;
  serverUrl: string;
  serverName: string;
  userId: string;
  username: string;
  api: Api;
  isCurrent: boolean;
}

export interface FederatedItem<T extends BaseItemDto = BaseItemDto> {
  item: T;
  server: ServerSession;
  /** Unique across servers even when two servers share an item id. */
  compositeId: string;
}

export const normalizeServerUrl = (url: string | undefined | null): string =>
  (url ?? "").trim().replace(/\/+$/, "").toLowerCase();

export const extractServerHostLabel = (
  url: string | undefined | null,
): string | null => {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.hostname || null;
  } catch {
    return url.replace(/^https?:\/\//i, "").split("/")[0] || null;
  }
};

export const buildServerSessionKey = (
  serverUrl: string,
  userId: string,
): string => `${normalizeServerUrl(serverUrl)}::${userId}`;

export const buildCompositeItemId = (
  serverKey: string,
  itemId: string,
): string => `${serverKey}::${itemId}`;

export const parseSavedServers = (
  previousServersJson: string | undefined,
): SavedServer[] => {
  if (!previousServersJson) return [];
  try {
    const parsed = JSON.parse(previousServersJson);
    return Array.isArray(parsed) ? (parsed as SavedServer[]) : [];
  } catch {
    return [];
  }
};

export const isServerPrivate = (
  server: Pick<SavedServer, "isPrivate"> | undefined | null,
): boolean => Boolean(server?.isPrivate);

export const filterPublicServers = (servers: SavedServer[]): SavedServer[] =>
  servers.filter((server) => !server.isPrivate);

let sharedJellyfin: Jellyfin | null = null;

export const getSharedJellyfinClient = (): Jellyfin => {
  if (!sharedJellyfin) {
    sharedJellyfin = new Jellyfin({
      clientInfo: { name: "Streamyfin", version: APP_VERSION },
      deviceInfo: {
        name: getDeviceName(),
        id: getOrSetDeviceId(),
      },
    });
  }
  return sharedJellyfin;
};

/**
 * Resolves all servers that can be queried concurrently: the currently active
 * session plus every other saved account whose stored token requires no extra
 * unlock (`securityType === "none"`).
 *
 * One server per normalized URL is included for background federation (preferring
 * the most recently saved account on that server) so cross-server feeds never
 * duplicate a single server's library twice.
 */
export async function resolveConnectedServers({
  currentApi,
  currentUser,
  savedServers,
  jellyfinClient,
}: {
  currentApi: Api | null;
  currentUser: UserDto | null;
  savedServers: SavedServer[];
  jellyfinClient?: Jellyfin;
}): Promise<ServerSession[]> {
  const sessions: ServerSession[] = [];
  const seenServerUrls = new Set<string>();

  const currentUrl = currentApi?.basePath
    ? normalizeServerUrl(currentApi.basePath)
    : "";
  const currentMatched = currentUrl
    ? savedServers.find(
        (server) => normalizeServerUrl(server.address) === currentUrl,
      )
    : undefined;

  if (currentApi?.basePath && currentUser?.Id && !currentMatched?.isPrivate) {
    const serverName =
      currentMatched?.name?.trim() ||
      extractServerHostLabel(currentApi.basePath) ||
      currentApi.basePath;

    sessions.push({
      key: buildServerSessionKey(currentApi.basePath, currentUser.Id),
      serverUrl: currentApi.basePath,
      serverName,
      userId: currentUser.Id,
      username: currentUser.Name || "",
      api: currentApi,
      isCurrent: true,
    });
    seenServerUrls.add(currentUrl);
  } else if (currentUrl && currentMatched?.isPrivate) {
    seenServerUrls.add(currentUrl);
  }

  const client = jellyfinClient ?? getSharedJellyfinClient();

  for (const server of savedServers) {
    if (server.isPrivate) continue;
    const normalized = normalizeServerUrl(server.address);
    if (!normalized || seenServerUrls.has(normalized)) continue;

    const unlockedAccounts = (server.accounts ?? [])
      .filter((account) => account.securityType === "none")
      .sort((left, right) => (right.savedAt ?? 0) - (left.savedAt ?? 0));

    for (const account of unlockedAccounts) {
      const credential = await getAccountCredential(
        server.address,
        account.userId,
      ).catch(() => null);
      if (!credential?.token) continue;

      const serverName =
        server.name?.trim() ||
        credential.serverName?.trim() ||
        extractServerHostLabel(server.address) ||
        server.address;

      sessions.push({
        key: buildServerSessionKey(server.address, credential.userId),
        serverUrl: server.address,
        serverName,
        userId: credential.userId,
        username: credential.username || account.username,
        api: createApiWithCustomHeaders(
          client,
          server.address,
          credential.token,
        ),
        isCurrent: false,
      });
      seenServerUrls.add(normalized);
      break;
    }
  }

  return sessions;
}

/**
 * Queries every connected server concurrently and collects results while
 * isolating individual server failures (offline / expired token / timeout).
 */
export async function fetchAcrossServers<T extends BaseItemDto = BaseItemDto>(
  servers: ServerSession[],
  fetcher: (server: ServerSession) => Promise<T[]>,
): Promise<FederatedItem<T>[]> {
  if (servers.length === 0) return [];

  const settled = await Promise.allSettled(
    servers.map(async (server) => {
      const items = await fetcher(server);
      return { server, items };
    }),
  );

  const results: FederatedItem<T>[] = [];
  const seenCompositeIds = new Set<string>();

  for (const outcome of settled) {
    if (outcome.status !== "fulfilled") continue;
    const { server, items } = outcome.value;
    for (const item of items) {
      if (!item?.Id) continue;
      const compositeId = buildCompositeItemId(server.key, item.Id);
      if (seenCompositeIds.has(compositeId)) continue;
      seenCompositeIds.add(compositeId);
      results.push({ item, server, compositeId });
    }
  }

  return results;
}

export function filterFederatedItemsByServer<T extends BaseItemDto>(
  entries: FederatedItem<T>[],
  serverFilter: string,
): FederatedItem<T>[] {
  if (serverFilter === ALL_SERVERS_FILTER) return entries;
  return entries.filter((entry) => entry.server.key === serverFilter);
}

/**
 * Authenticates against an additional Jellyfin server while signed in, without
 * mutating the active session (`apiAtom`). Persists the saved credential so the
 * server immediately participates in switching and federated views.
 */
export async function authenticateAndSaveServer({
  serverUrl,
  serverName,
  username,
  password,
  jellyfinClient,
}: {
  serverUrl: string;
  serverName: string;
  username: string;
  password: string;
  jellyfinClient?: Jellyfin;
}): Promise<{
  serverUrl: string;
  serverName: string;
  userId: string;
  username: string;
}> {
  const client = jellyfinClient ?? getSharedJellyfinClient();
  const tempApi = createApiWithCustomHeaders(client, serverUrl);
  const authResponse = await getAuthenticationApi(
    tempApi,
  ).authenticateUserByName({
    authenticateUserByName: {
      Username: username.trim(),
      Pw: password,
    },
  });

  const accessToken = authResponse.data.AccessToken;
  const authUser = authResponse.data.User;
  if (!accessToken || !authUser?.Id) {
    throw new Error("Incomplete authentication response from server");
  }

  const resolvedServerName =
    serverName.trim() || extractServerHostLabel(serverUrl) || serverUrl;
  const resolvedUsername = authUser.Name || username.trim();

  await saveAccountCredential({
    serverUrl,
    serverName: resolvedServerName,
    token: accessToken,
    userId: authUser.Id,
    username: resolvedUsername,
    savedAt: Date.now(),
    securityType: "none",
    primaryImageTag: authUser.PrimaryImageTag ?? undefined,
  });

  return {
    serverUrl,
    serverName: resolvedServerName,
    userId: authUser.Id,
    username: resolvedUsername,
  };
}
