import { Ionicons } from "@expo/vector-icons";
import {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetView,
} from "@gorhom/bottom-sheet";
import { useAtomValue } from "jotai";
import type React from "react";
import { useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { useMMKVString } from "react-native-mmkv";
import { Text } from "@/components/common/Text";
import { HillsTheme } from "@/constants/Colors";
import useRouter from "@/hooks/useAppRouter";
import { useHaptic } from "@/hooks/useHaptic";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { apiAtom, useJellyfin, userAtom } from "@/providers/JellyfinProvider";
import { temporarilyRevealedServerKeysAtom } from "@/utils/atoms/privateServers";
import {
  buildServerSessionKey,
  extractServerHostLabel,
  filterPublicServerEntries,
  flattenSavedServerEntries,
  isAccountPrivate,
  isServerEntryHidden,
  normalizeServerUrl,
  parseSavedServers,
  resolveAccountBaseServerName,
  type SavedServerEntry,
} from "@/utils/multiServer";
import type { SavedServer } from "@/utils/secureCredentials";

/**
 * Hills-inspired top-left server switcher pill on the Home header.
 * Shows the current server name and opens a bottom sheet listing saved
 * servers/accounts for quick switching plus a button to manage or add servers.
 */
export const HomeServerSwitcher: React.FC = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const api = useAtomValue(apiAtom);
  const user = useAtomValue(userAtom);
  const { logout, loginWithSavedCredential, saveCurrentAccount } =
    useJellyfin();
  const insets = useSafeAreaInsets();
  const lightHaptic = useHaptic("light");
  const [previousServersJson] = useMMKVString("previousServers");
  const temporarilyRevealedKeys = useAtomValue(
    temporarilyRevealedServerKeysAtom,
  );
  const sheetRef = useRef<BottomSheetModal>(null);
  const [switchingKey, setSwitchingKey] = useState<string | null>(null);

  const savedServers = useMemo<SavedServer[]>(
    () => parseSavedServers(previousServersJson),
    [previousServersJson],
  );
  const allEntries = useMemo<SavedServerEntry[]>(
    () => flattenSavedServerEntries(savedServers),
    [savedServers],
  );
  const visibleEntries = useMemo<SavedServerEntry[]>(
    () => filterPublicServerEntries(allEntries, temporarilyRevealedKeys),
    [allEntries, temporarilyRevealedKeys],
  );

  const currentServerUrl = normalizeServerUrl(api?.basePath);
  const currentSessionKey =
    api?.basePath && user?.Id
      ? buildServerSessionKey(api.basePath, user.Id)
      : null;

  const isCurrentServerPrivate = useMemo(() => {
    const matched = savedServers.find(
      (server) => normalizeServerUrl(server.address) === currentServerUrl,
    );
    if (!matched) return false;
    const matchedAccount = user?.Id
      ? matched.accounts?.find((account) => account.userId === user.Id)
      : undefined;
    const isPrivate = isAccountPrivate(matched, matchedAccount);
    if (!isPrivate) return false;
    const key = currentSessionKey ?? buildServerSessionKey(matched.address, "");
    return isServerEntryHidden(key, isPrivate, temporarilyRevealedKeys);
  }, [
    currentServerUrl,
    currentSessionKey,
    savedServers,
    temporarilyRevealedKeys,
    user?.Id,
  ]);

  const currentServerName = useMemo(() => {
    if (isCurrentServerPrivate) return t("tabs.home");
    const matchedEntry = currentSessionKey
      ? visibleEntries.find((entry) => entry.key === currentSessionKey)
      : visibleEntries.find(
          (entry) =>
            normalizeServerUrl(entry.server.address) === currentServerUrl,
        );
    return (
      matchedEntry?.displayName ||
      extractServerHostLabel(api?.basePath) ||
      t("tabs.home")
    );
  }, [
    isCurrentServerPrivate,
    visibleEntries,
    currentSessionKey,
    currentServerUrl,
    api?.basePath,
    t,
  ]);

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        disappearsOnIndex={-1}
        appearsOnIndex={0}
        opacity={0.6}
      />
    ),
    [],
  );

  const handleOpen = useCallback(() => {
    lightHaptic();
    sheetRef.current?.present();
  }, [lightHaptic]);

  const handleAddServer = useCallback(() => {
    sheetRef.current?.dismiss();
    router.push("/(auth)/add-server");
  }, [router]);

  const handleManageServers = useCallback(() => {
    sheetRef.current?.dismiss();
    router.push("/(auth)/servers");
  }, [router]);

  const ensureCurrentSaved = useCallback(async () => {
    if (!api?.basePath || !user?.Id) return;
    const alreadySaved = savedServers.some(
      (server) =>
        normalizeServerUrl(server.address) === currentServerUrl &&
        server.accounts?.some((account) => account.userId === user.Id),
    );
    if (alreadySaved) return;
    const matchedServer = savedServers.find(
      (server) => normalizeServerUrl(server.address) === currentServerUrl,
    );
    try {
      await saveCurrentAccount({
        securityType: "none",
        serverName: resolveAccountBaseServerName(
          matchedServer,
          null,
          api.basePath,
        ),
      });
    } catch {
      // Best effort so switching never blocks.
    }
  }, [
    api?.basePath,
    currentServerUrl,
    saveCurrentAccount,
    savedServers,
    user?.Id,
  ]);

  const handleQuickSwitch = useCallback(
    async (entry: SavedServerEntry) => {
      const { server, account } = entry;
      if (!account) {
        handleAddServer();
        return;
      }
      const isCurrent =
        currentSessionKey !== null && entry.key === currentSessionKey;
      if (isCurrent) {
        sheetRef.current?.dismiss();
        return;
      }

      if (account.securityType !== "none") {
        sheetRef.current?.dismiss();
        await logout();
        return;
      }

      setSwitchingKey(entry.key);
      try {
        await ensureCurrentSaved();
        await loginWithSavedCredential(server.address, account.userId);
        sheetRef.current?.dismiss();
      } catch (error) {
        const message =
          error instanceof Error ? error.message : t("server.session_expired");
        Alert.alert(t("login.connection_failed"), message);
      } finally {
        setSwitchingKey(null);
      }
    },
    [
      currentSessionKey,
      ensureCurrentSaved,
      handleAddServer,
      loginWithSavedCredential,
      logout,
      t,
    ],
  );

  if (Platform.isTV) return null;

  return (
    <>
      <Pressable
        testID='home-server-switcher'
        accessibilityRole='button'
        accessibilityLabel={t("server.change_server")}
        onPress={handleOpen}
        hitSlop={8}
        style={({ pressed }) => [
          styles.trigger,
          pressed && styles.triggerPressed,
        ]}
      >
        <Ionicons name='server-outline' size={16} color='#FFFFFF' />
        <Text
          numberOfLines={1}
          ellipsizeMode='tail'
          style={styles.triggerLabel}
        >
          {currentServerName}
        </Text>
        <Ionicons
          name='chevron-down'
          size={14}
          color='rgba(255,255,255,0.72)'
        />
      </Pressable>

      <BottomSheetModal
        ref={sheetRef}
        enableDynamicSizing
        handleIndicatorStyle={{ backgroundColor: "rgba(255,255,255,0.36)" }}
        backgroundStyle={styles.sheetBackground}
        backdropComponent={renderBackdrop}
      >
        <BottomSheetView
          style={[
            styles.sheetContent,
            {
              paddingLeft: Math.max(20, insets.left),
              paddingRight: Math.max(20, insets.right),
              paddingBottom: Math.max(24, insets.bottom + 12),
            },
          ]}
        >
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{t("servers.title")}</Text>
            {api?.basePath && !isCurrentServerPrivate ? (
              <Text style={styles.sheetSubtitle} numberOfLines={1}>
                {currentServerName} · {user?.Name || api.basePath}
              </Text>
            ) : null}
          </View>

          {visibleEntries.length > 0 && (
            <View style={styles.serverList}>
              {visibleEntries.map((entry) => {
                const { server, account } = entry;
                const isCurrent = account
                  ? currentSessionKey !== null &&
                    entry.key === currentSessionKey
                  : normalizeServerUrl(server.address) === currentServerUrl;
                const isSwitching = switchingKey === entry.key;
                return (
                  <Pressable
                    key={entry.key}
                    disabled={switchingKey !== null}
                    onPress={() => void handleQuickSwitch(entry)}
                    style={({ pressed }) => [
                      styles.serverRow,
                      pressed && styles.rowPressed,
                    ]}
                  >
                    <View style={styles.rowIcon}>
                      <Ionicons
                        name='server-outline'
                        size={18}
                        color='#FFFFFF'
                      />
                    </View>
                    <View style={styles.rowText}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {entry.displayName}
                      </Text>
                      <Text style={styles.rowSubtitle} numberOfLines={1}>
                        {account
                          ? `${account.username} · ${server.address}`
                          : server.address}
                      </Text>
                    </View>
                    {isSwitching ? (
                      <ActivityIndicator size='small' color='#FFFFFF' />
                    ) : isCurrent ? (
                      <Ionicons
                        name='checkmark-circle'
                        size={20}
                        color='#FFFFFF'
                      />
                    ) : account && account.securityType !== "none" ? (
                      <Ionicons
                        name='lock-closed-outline'
                        size={16}
                        color='rgba(255,255,255,0.55)'
                      />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          )}

          <View style={styles.sheetActions}>
            <Pressable
              testID='home-switch-server-add'
              onPress={handleAddServer}
              style={({ pressed }) => [
                styles.manageButton,
                pressed && styles.manageButtonPressed,
              ]}
            >
              <Ionicons name='add' size={19} color='#101114' />
              <Text style={styles.manageButtonText}>
                {t("servers.add_server")}
              </Text>
            </Pressable>
            <Pressable
              testID='home-switch-server-manage'
              onPress={handleManageServers}
              style={({ pressed }) => [
                styles.secondaryButton,
                pressed && styles.manageButtonPressed,
              ]}
            >
              <Ionicons name='settings-outline' size={17} color='#FFFFFF' />
              <Text style={styles.secondaryButtonText}>
                {t("servers.manage_servers")}
              </Text>
            </Pressable>
          </View>
        </BottomSheetView>
      </BottomSheetModal>
    </>
  );
};

const styles = StyleSheet.create({
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    maxWidth: 210,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(18, 20, 25, 0.56)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255, 255, 255, 0.16)",
  },
  triggerPressed: {
    opacity: 0.78,
  },
  triggerLabel: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  sheetBackground: {
    backgroundColor: HillsTheme.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  sheetContent: {
    paddingTop: 6,
    gap: 16,
  },
  sheetHeader: {
    gap: 4,
  },
  sheetTitle: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "700",
  },
  sheetSubtitle: {
    color: HillsTheme.textSecondary,
    fontSize: 13,
  },
  serverList: {
    backgroundColor: HillsTheme.surfaceElevated,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: HillsTheme.border,
  },
  serverRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: HillsTheme.border,
  },
  rowPressed: {
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
  },
  rowSubtitle: {
    color: HillsTheme.textSecondary,
    fontSize: 12,
  },
  sheetActions: {
    flexDirection: "row",
    gap: 10,
  },
  manageButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingVertical: 13,
  },
  secondaryButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: HillsTheme.surfaceElevated,
    borderRadius: 14,
    paddingVertical: 13,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: HillsTheme.border,
  },
  manageButtonPressed: {
    opacity: 0.85,
  },
  manageButtonText: {
    color: "#101114",
    fontSize: 15,
    fontWeight: "700",
  },
  secondaryButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
  },
});
