import { getLibraryApi, getUserViewApi } from "@jellyfin/sdk/lib/utils/api";
import { FlashList } from "@shopify/flash-list";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAtom } from "jotai";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, StyleSheet, View } from "react-native";
import { Text } from "@/components/common/Text";
import { Loader } from "@/components/Loader";
import { LibraryItemCard } from "@/components/library/LibraryItemCard";
import { ServerFilterChips } from "@/components/servers/ServerFilterChips";
import { useMultiServerSessions } from "@/hooks/useMultiServerSessions";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { useAndroidHeaderPadding } from "@/hooks/useTransparentHeaderPadding";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import { useSettings } from "@/utils/atoms/settings";
import {
  ALL_SERVERS_FILTER,
  type FederatedItem,
  fetchAcrossServers,
  filterFederatedItemsByServer,
} from "@/utils/multiServer";

interface PersistedLibraryEntry {
  item: FederatedItem["item"];
  serverKey: string;
  compositeId: string;
  // Legacy persisted cache entries stored a JSON-serialized `server` object
  // whose `api` lost its prototype (`basePath` getter and `axiosInstance`).
  server?: { key?: string };
}

export const Libraries: React.FC = () => {
  const [api] = useAtom(apiAtom);
  const [user] = useAtom(userAtom);
  const queryClient = useQueryClient();
  const { settings } = useSettings();
  const { servers, hasMultipleServers, openServerItem } =
    useMultiServerSessions();
  const [serverFilter, setServerFilter] = useState<string>(ALL_SERVERS_FILTER);

  const { t } = useTranslation();

  const activeServers = useMemo(() => {
    if (Platform.isTV) {
      return servers.filter((server) => server.isCurrent);
    }
    return servers;
  }, [servers]);

  const serverKeysSignature = useMemo(
    () => activeServers.map((server) => server.key).join("|"),
    [activeServers],
  );

  const activeServerByKey = useMemo(
    () => new Map(activeServers.map((server) => [server.key, server])),
    [activeServers],
  );

  useEffect(() => {
    if (
      serverFilter !== ALL_SERVERS_FILTER &&
      !activeServers.some((server) => server.key === serverFilter)
    ) {
      setServerFilter(ALL_SERVERS_FILTER);
    }
  }, [activeServers, serverFilter]);

  const { data, isLoading } = useQuery({
    queryKey: ["user-views", user?.Id, serverKeysSignature],
    queryFn: async (): Promise<PersistedLibraryEntry[]> => {
      if (activeServers.length === 0) return [];
      const federated = await fetchAcrossServers(
        activeServers,
        async (server) => {
          const response = await getUserViewApi(server.api).getUserViews({
            userId: server.userId,
          });
          return response.data.Items ?? [];
        },
      );
      return federated.map(({ item, server, compositeId }) => ({
        item,
        serverKey: server.key,
        compositeId,
      }));
    },
    staleTime: 60,
    // On logout the cached query refetches with api null and crashes inside
    // the SDK (`configuration` of null).
    enabled: activeServers.length > 0,
  });

  const hydratedEntries = useMemo<FederatedItem[]>(() => {
    const resolved: FederatedItem[] = [];
    for (const entry of data ?? []) {
      const serverKey = entry.serverKey ?? entry.server?.key;
      if (!serverKey) continue;
      const liveServer = activeServerByKey.get(serverKey);
      if (!liveServer) continue;
      resolved.push({
        item: entry.item,
        server: liveServer,
        compositeId: entry.compositeId,
      });
    }
    return resolved;
  }, [activeServerByKey, data]);

  // A books library opens the audiobook screens, which TV does not have.
  const libraryEntries = useMemo(() => {
    const filtered = filterFederatedItemsByServer(
      hydratedEntries,
      serverFilter,
    );
    return filtered
      .filter(
        (entry) =>
          !entry.server.isCurrent ||
          !settings?.hiddenLibraries?.includes(entry.item.Id!),
      )
      .filter(
        (entry) => !Platform.isTV || entry.item.CollectionType !== "books",
      );
  }, [hydratedEntries, serverFilter, settings?.hiddenLibraries]);

  useEffect(() => {
    for (const entry of hydratedEntries) {
      if (!entry.server.isCurrent) continue;
      const item = entry.item;
      queryClient.prefetchQuery({
        queryKey: ["library", item.Id],
        queryFn: async () => {
          if (!item.Id || !user?.Id || !api) return null;
          const response = await getLibraryApi(api).getItem({
            itemId: item.Id,
            userId: user?.Id,
          });
          return response.data;
        },
        staleTime: 60 * 1000,
      });
    }
  }, [hydratedEntries, api, queryClient, user?.Id]);

  const insets = useSafeAreaInsets();
  const androidHeaderPadding = useAndroidHeaderPadding(17);

  if (isLoading)
    return (
      <View className='justify-center items-center h-full'>
        <Loader />
      </View>
    );

  if (!libraryEntries)
    return (
      <View className='h-full w-full flex justify-center items-center'>
        <Text className='text-lg text-neutral-500'>
          {t("library.no_libraries_found")}
        </Text>
      </View>
    );

  const showServerLabels =
    !Platform.isTV && hasMultipleServers && serverFilter === ALL_SERVERS_FILTER;

  return (
    <FlashList
      extraData={{ settings, serverFilter, showServerLabels }}
      contentInsetAdjustmentBehavior='automatic'
      contentContainerStyle={{
        paddingTop: androidHeaderPadding,
        paddingHorizontal: settings?.libraryOptions?.display === "row" ? 0 : 17,
        paddingBottom: 150,
        paddingLeft: insets.left + 17,
        paddingRight: insets.right + 17,
      }}
      ListHeaderComponent={
        !Platform.isTV && hasMultipleServers ? (
          <View style={{ marginBottom: 10, marginHorizontal: -17 }}>
            <ServerFilterChips
              testID='libraries-server-chips'
              servers={activeServers}
              selectedServerKey={serverFilter}
              onSelect={setServerFilter}
            />
          </View>
        ) : null
      }
      data={libraryEntries}
      renderItem={({ item: entry }) => (
        <LibraryItemCard
          library={entry.item}
          server={entry.server}
          showServerLabel={showServerLabels}
          onPressLibrary={
            entry.server.isCurrent
              ? undefined
              : () =>
                  void openServerItem(entry.item, entry.server, "(libraries)")
          }
        />
      )}
      keyExtractor={(entry) => entry.compositeId}
      ItemSeparatorComponent={() =>
        settings?.libraryOptions?.display === "row" ? (
          <View
            style={{
              height: StyleSheet.hairlineWidth,
            }}
            className='bg-neutral-800 mx-2 my-4'
          />
        ) : (
          <View className='h-4' />
        )
      }
    />
  );
};
