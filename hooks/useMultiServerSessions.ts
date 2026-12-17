import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { useQuery } from "@tanstack/react-query";
import { useSegments } from "expo-router";
import { useAtomValue } from "jotai";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "react-native";
import { useMMKVString } from "react-native-mmkv";
import {
  getItemNavigation,
  itemRouter,
} from "@/components/common/TouchableItemRouter";
import useRouter from "@/hooks/useAppRouter";
import { apiAtom, useJellyfin, userAtom } from "@/providers/JellyfinProvider";
import {
  buildServerSessionKey,
  extractServerHostLabel,
  filterPublicServers,
  normalizeServerUrl,
  parseSavedServers,
  resolveConnectedServers,
  type ServerSession,
} from "@/utils/multiServer";

/**
 * Exposes all connected Jellyfin server sessions (active server + other saved
 * unlocked servers) and a helper to seamlessly open an item belonging to any
 * server (auto-switching the active session when needed).
 */
export function useMultiServerSessions() {
  const api = useAtomValue(apiAtom);
  const user = useAtomValue(userAtom);
  const { loginWithSavedCredential, saveCurrentAccount } = useJellyfin();
  const router = useRouter();
  const segments = useSegments();
  const { t } = useTranslation();
  const [previousServersJson] = useMMKVString("previousServers");
  const [isSwitchingServer, setIsSwitchingServer] = useState(false);

  const savedServers = useMemo(
    () => parseSavedServers(previousServersJson),
    [previousServersJson],
  );
  const publicSavedServers = useMemo(
    () => filterPublicServers(savedServers),
    [savedServers],
  );

  const currentSession = useMemo<ServerSession | null>(() => {
    if (!api?.basePath || !user?.Id) return null;
    const normalized = normalizeServerUrl(api.basePath);
    const matched = savedServers.find(
      (server) => normalizeServerUrl(server.address) === normalized,
    );
    if (matched?.isPrivate) return null;
    return {
      key: buildServerSessionKey(api.basePath, user.Id),
      serverUrl: api.basePath,
      serverName:
        matched?.name?.trim() ||
        extractServerHostLabel(api.basePath) ||
        api.basePath,
      userId: user.Id,
      username: user.Name || "",
      api,
      isCurrent: true,
    };
  }, [api, savedServers, user?.Id, user?.Name]);

  const { data: resolvedServers } = useQuery({
    queryKey: [
      "multi-server-sessions",
      api?.basePath,
      user?.Id,
      previousServersJson ?? "",
    ],
    queryFn: () =>
      resolveConnectedServers({
        currentApi: api,
        currentUser: user,
        savedServers,
      }),
    enabled: Boolean(api?.basePath && user?.Id),
    staleTime: 30 * 1000,
  });

  const servers = useMemo<ServerSession[]>(() => {
    if (resolvedServers && resolvedServers.length > 0) return resolvedServers;
    return currentSession ? [currentSession] : [];
  }, [currentSession, resolvedServers]);

  const hasMultipleServers = servers.length > 1;
  const from = (segments as string[])[2] || "(home)";

  const ensureCurrentAccountSaved = useCallback(async () => {
    if (!currentSession) return;
    const alreadySaved = savedServers.some(
      (server) =>
        normalizeServerUrl(server.address) ===
          normalizeServerUrl(currentSession.serverUrl) &&
        server.accounts?.some(
          (account) => account.userId === currentSession.userId,
        ),
    );
    if (alreadySaved) return;
    try {
      await saveCurrentAccount({
        securityType: "none",
        serverName: currentSession.serverName,
      });
    } catch {
      // Best effort; never block switching or adding another server.
    }
  }, [currentSession, saveCurrentAccount, savedServers]);

  const openServerItem = useCallback(
    async (item: BaseItemDto, server: ServerSession, fromOverride?: string) => {
      const targetFrom = fromOverride ?? from;
      const navigate = () => {
        if ("CollectionType" in item && item.CollectionType === "music") {
          router.push(itemRouter(item, targetFrom) as never);
          return;
        }
        router.push(getItemNavigation(item, targetFrom) as never);
      };

      if (server.isCurrent) {
        navigate();
        return;
      }

      setIsSwitchingServer(true);
      try {
        await ensureCurrentAccountSaved();
        await loginWithSavedCredential(server.serverUrl, server.userId);
        navigate();
      } catch (error) {
        const message =
          error instanceof Error ? error.message : t("server.session_expired");
        Alert.alert(t("login.connection_failed"), message);
      } finally {
        setIsSwitchingServer(false);
      }
    },
    [ensureCurrentAccountSaved, from, loginWithSavedCredential, router, t],
  );

  return {
    servers,
    savedServers,
    publicSavedServers,
    currentSession,
    hasMultipleServers,
    isSwitchingServer,
    ensureCurrentAccountSaved,
    openServerItem,
  };
}
