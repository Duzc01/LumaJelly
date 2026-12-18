import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigation } from "expo-router";
import { useAtom, useAtomValue } from "jotai";
import type React from "react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { toast } from "sonner-native";
import { Button } from "@/components/Button";
import { HeaderButton } from "@/components/common/HeaderButton";
import { HeaderIcon } from "@/components/common/HeaderIcon";
import { Text } from "@/components/common/Text";
import { CustomHeaderSheet } from "@/components/settings/CustomHeaderSheet";
import { HillsTheme } from "@/constants/Colors";
import useRouter from "@/hooks/useAppRouter";
import { useMultiServerSessions } from "@/hooks/useMultiServerSessions";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { useAndroidHeaderPadding } from "@/hooks/useTransparentHeaderPadding";
import { useGlobalModal } from "@/providers/GlobalModalProvider";
import { apiAtom, useJellyfin, userAtom } from "@/providers/JellyfinProvider";
import { temporarilyRevealedServerKeysAtom } from "@/utils/atoms/privateServers";
import {
  buildServerSessionKey,
  extractServerHostLabel,
  filterPublicServerEntries,
  flattenSavedServerEntries,
  isServerEntryHidden,
  normalizeServerUrl,
  type SavedServerEntry,
} from "@/utils/multiServer";
import {
  deleteAccountCredential,
  getServerCustomHeaders,
  removeServerFromList,
  type SavedServer,
  updateAccountPrivacy,
  updateServerCustomHeaders,
  updateServerPrivacy,
} from "@/utils/secureCredentials";

const PRIVATE_UNLOCK_TAP_COUNT = 7;
const PRIVATE_UNLOCK_RESET_MS = 2500;

export const ServersManager: React.FC = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const androidHeaderPadding = useAndroidHeaderPadding(12);
  const api = useAtomValue(apiAtom);
  const user = useAtomValue(userAtom);
  const queryClient = useQueryClient();
  const { loginWithSavedCredential, logout } = useJellyfin();
  const { savedServers, ensureCurrentAccountSaved } = useMultiServerSessions();
  const { showModal, hideModal } = useGlobalModal();
  const [switchingKey, setSwitchingKey] = useState<string | null>(null);
  const [showPrivateMode, setShowPrivateMode] = useState(false);
  const [temporarilyRevealedKeys, setTemporarilyRevealedKeys] = useAtom(
    temporarilyRevealedServerKeysAtom,
  );
  const tapCountRef = useRef(0);
  const tapResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentUrl = normalizeServerUrl(api?.basePath);
  const currentSessionKey =
    api?.basePath && user?.Id
      ? buildServerSessionKey(api.basePath, user.Id)
      : null;

  const clearTapTimer = useCallback(() => {
    if (tapResetTimerRef.current) {
      clearTimeout(tapResetTimerRef.current);
      tapResetTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearTapTimer, [clearTapTimer]);

  const handleHeaderTitleTap = useCallback(() => {
    clearTapTimer();
    const nextCount = tapCountRef.current + 1;
    if (nextCount >= PRIVATE_UNLOCK_TAP_COUNT) {
      tapCountRef.current = 0;
      setShowPrivateMode((previous) => {
        const next = !previous;
        toast.success(
          next
            ? t("servers.private_mode_unlocked")
            : t("servers.private_mode_hidden"),
        );
        return next;
      });
      return;
    }
    tapCountRef.current = nextCount;
    tapResetTimerRef.current = setTimeout(() => {
      tapCountRef.current = 0;
      tapResetTimerRef.current = null;
    }, PRIVATE_UNLOCK_RESET_MS);
  }, [clearTapTimer, t]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: () => (
        <Pressable
          testID='servers-header-title'
          accessibilityRole='header'
          onPress={handleHeaderTitleTap}
          hitSlop={10}
          style={styles.headerTitlePressable}
        >
          <Text style={styles.headerTitleText} numberOfLines={1}>
            {t("servers.title")}
          </Text>
        </Pressable>
      ),
      headerRight: !Platform.isTV
        ? () => (
            <HeaderButton onPress={() => router.push("/(auth)/add-server")}>
              <HeaderIcon name='add' />
            </HeaderButton>
          )
        : undefined,
    });
  }, [handleHeaderTitleTap, navigation, router, t]);

  const hasCurrentInSaved = useMemo(
    () =>
      savedServers.some(
        (server) =>
          normalizeServerUrl(server.address) === currentUrl &&
          server.accounts?.some((account) => account.userId === user?.Id),
      ),
    [currentUrl, savedServers, user?.Id],
  );

  const allEntries = useMemo(
    () => flattenSavedServerEntries(savedServers),
    [savedServers],
  );

  const visibleEntries = useMemo(
    () =>
      showPrivateMode
        ? allEntries
        : filterPublicServerEntries(allEntries, temporarilyRevealedKeys),
    [allEntries, showPrivateMode, temporarilyRevealedKeys],
  );

  const invalidateMultiServerQueries = useCallback(async () => {
    await queryClient.invalidateQueries({
      queryKey: ["multi-server-sessions"],
    });
    await queryClient.invalidateQueries({ queryKey: ["watching"] });
    await queryClient.invalidateQueries({ queryKey: ["user-views"] });
    await queryClient.invalidateQueries({ queryKey: ["search"] });
  }, [queryClient]);

  const fallbackAwayFromHiddenEntry = useCallback(
    async (hiddenKey: string, nextRevealedKeys: readonly string[]) => {
      const isCurrentEntry =
        currentSessionKey !== null && hiddenKey === currentSessionKey;
      if (!isCurrentEntry) return;
      const fallback = allEntries.find(
        (candidate) =>
          candidate.key !== hiddenKey &&
          !isServerEntryHidden(
            candidate.key,
            candidate.isPrivate,
            nextRevealedKeys,
          ) &&
          candidate.account?.securityType === "none",
      );
      if (fallback?.account) {
        try {
          await loginWithSavedCredential(
            fallback.server.address,
            fallback.account.userId,
          );
        } catch {
          // Keep session intact if fallback switch fails.
        }
      }
    },
    [allEntries, currentSessionKey, loginWithSavedCredential],
  );

  const handleTogglePrivacy = useCallback(
    async (entry: SavedServerEntry) => {
      const { server, account } = entry;
      const nextPrivate = !entry.isPrivate;
      const label = entry.displayName;
      if (account) {
        updateAccountPrivacy(server.address, account.userId, nextPrivate);
      } else {
        updateServerPrivacy(server.address, nextPrivate);
      }
      const nextRevealedKeys = temporarilyRevealedKeys.filter(
        (key) => key !== entry.key,
      );
      if (nextRevealedKeys.length !== temporarilyRevealedKeys.length) {
        setTemporarilyRevealedKeys(nextRevealedKeys);
      }
      await invalidateMultiServerQueries();

      if (nextPrivate) {
        toast.success(t("servers.marked_private_toast", { name: label }));
        await fallbackAwayFromHiddenEntry(entry.key, nextRevealedKeys);
      } else {
        toast.success(t("servers.marked_public_toast", { name: label }));
      }
    },
    [
      fallbackAwayFromHiddenEntry,
      invalidateMultiServerQueries,
      setTemporarilyRevealedKeys,
      t,
      temporarilyRevealedKeys,
    ],
  );

  const handleToggleTempReveal = useCallback(
    async (entry: SavedServerEntry) => {
      const isCurrentlyRevealed = temporarilyRevealedKeys.includes(entry.key);
      const nextRevealedKeys = isCurrentlyRevealed
        ? temporarilyRevealedKeys.filter((key) => key !== entry.key)
        : [...temporarilyRevealedKeys, entry.key];
      setTemporarilyRevealedKeys(nextRevealedKeys);
      await invalidateMultiServerQueries();

      if (isCurrentlyRevealed) {
        toast.success(
          t("servers.temp_hidden_toast", { name: entry.serverName }),
        );
        await fallbackAwayFromHiddenEntry(entry.key, nextRevealedKeys);
      } else {
        toast.success(
          t("servers.temp_public_toast", { name: entry.displayName }),
        );
      }
    },
    [
      fallbackAwayFromHiddenEntry,
      invalidateMultiServerQueries,
      setTemporarilyRevealedKeys,
      t,
      temporarilyRevealedKeys,
    ],
  );

  const handleSwitchAccount = useCallback(
    async (entry: SavedServerEntry) => {
      const { server, account } = entry;
      if (!account) return;
      const isCurrent =
        currentSessionKey !== null && entry.key === currentSessionKey;
      if (isCurrent) return;

      if (account.securityType !== "none") {
        await logout();
        return;
      }

      setSwitchingKey(entry.key);
      try {
        await ensureCurrentAccountSaved();
        await loginWithSavedCredential(server.address, account.userId);
        await queryClient.invalidateQueries({
          queryKey: ["multi-server-sessions"],
        });
        toast.success(
          t("servers.switched_toast", {
            name: entry.displayName,
          }),
        );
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
      ensureCurrentAccountSaved,
      loginWithSavedCredential,
      logout,
      queryClient,
      t,
    ],
  );

  const handleEditHeaders = useCallback(
    (server: SavedServer) => {
      const initialHeaders = getServerCustomHeaders(server.address);
      showModal(
        <CustomHeaderSheet
          initialHeaders={initialHeaders}
          onCommit={(headers) => {
            updateServerCustomHeaders(server.address, headers);
          }}
          onClose={hideModal}
        />,
      );
    },
    [hideModal, showModal],
  );

  const handleRemoveEntry = useCallback(
    (entry: SavedServerEntry) => {
      const { server, account } = entry;
      const label = entry.displayName;
      const isCurrentEntry =
        currentSessionKey !== null && entry.key === currentSessionKey;
      Alert.alert(
        t("servers.remove_server_title"),
        isCurrentEntry
          ? t("servers.remove_current_server_confirm", { name: label })
          : t("servers.remove_server_confirm", { name: label }),
        [
          { text: t("common.cancel"), style: "cancel" },
          {
            text: t("common.delete"),
            style: "destructive",
            onPress: async () => {
              const remainingAccounts = (server.accounts ?? []).filter(
                (candidate) => !account || candidate.userId !== account.userId,
              );
              if (!account || remainingAccounts.length === 0) {
                await removeServerFromList(server.address);
              } else {
                await deleteAccountCredential(server.address, account.userId);
              }
              setTemporarilyRevealedKeys((prev) =>
                prev.filter((key) => key !== entry.key),
              );
              await queryClient.invalidateQueries({
                queryKey: ["multi-server-sessions"],
              });
              if (isCurrentEntry) {
                const fallback = allEntries.find(
                  (candidate) =>
                    candidate.key !== entry.key &&
                    !candidate.isPrivate &&
                    candidate.account?.securityType === "none",
                );
                if (fallback?.account) {
                  try {
                    await loginWithSavedCredential(
                      fallback.server.address,
                      fallback.account.userId,
                    );
                    return;
                  } catch {
                    // Fall through to logout if fallback switch fails.
                  }
                }
                await logout();
              }
            },
          },
        ],
      );
    },
    [
      allEntries,
      currentSessionKey,
      loginWithSavedCredential,
      logout,
      queryClient,
      t,
    ],
  );

  return (
    <ScrollView
      style={styles.root}
      contentInsetAdjustmentBehavior='automatic'
      contentContainerStyle={{
        paddingTop: androidHeaderPadding,
        paddingLeft: insets.left + 16,
        paddingRight: insets.right + 16,
        paddingBottom: insets.bottom + 24,
        gap: 16,
      }}
    >
      <Text style={styles.subtitle}>{t("servers.manager_subtitle")}</Text>

      {showPrivateMode && (
        <View testID='servers-private-mode-banner' style={styles.privateBanner}>
          <Ionicons name='eye-outline' size={16} color={HillsTheme.accent} />
          <Text style={styles.privateBannerText}>
            {t("servers.private_mode_banner")}
          </Text>
          <Pressable
            testID='servers-private-mode-done'
            onPress={() => setShowPrivateMode(false)}
            style={({ pressed }) => [
              styles.privateBannerBtn,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.privateBannerBtnText}>
              {t("servers.private_mode_done")}
            </Text>
          </Pressable>
        </View>
      )}

      {!hasCurrentInSaved && api?.basePath && user?.Id && (
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.serverIcon}>
              <Ionicons name='server' size={18} color={HillsTheme.accent} />
            </View>
            <View style={styles.serverText}>
              <Text style={styles.serverTitle} numberOfLines={1}>
                {extractServerHostLabel(api.basePath) || api.basePath}
              </Text>
              <Text style={styles.serverSubtitle} numberOfLines={1}>
                {user.Name} · {api.basePath}
              </Text>
            </View>
            <View style={styles.activeBadge}>
              <Text style={styles.activeBadgeText}>
                {t("servers.active_badge")}
              </Text>
            </View>
          </View>
          <Pressable
            testID='servers-save-current'
            onPress={async () => {
              await ensureCurrentAccountSaved();
              await queryClient.invalidateQueries({
                queryKey: ["multi-server-sessions"],
              });
              toast.success(t("servers.saved_current_toast"));
            }}
            style={({ pressed }) => [
              styles.inlineAction,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name='bookmark-outline'
              size={15}
              color={HillsTheme.textPrimary}
            />
            <Text style={styles.inlineActionText}>
              {t("servers.save_current_session")}
            </Text>
          </Pressable>
        </View>
      )}

      {visibleEntries.map((entry) => {
        const { server, account, isPrivate } = entry;
        const isTempRevealed =
          isPrivate && temporarilyRevealedKeys.includes(entry.key);
        const isHidden = isPrivate && !isTempRevealed;
        const isCurrentEntry =
          currentSessionKey !== null && entry.key === currentSessionKey;
        const isSwitching = switchingKey === entry.key;
        const canTapToSwitch = Boolean(account) && !isHidden && !isCurrentEntry;

        return (
          <View
            key={entry.key}
            testID={`server-card-${entry.key}`}
            style={[styles.card, isHidden && styles.privateCard]}
          >
            <View style={styles.cardHeader}>
              <Pressable
                testID={`server-entry-press-${entry.key}`}
                disabled={!canTapToSwitch || switchingKey !== null}
                onPress={() => void handleSwitchAccount(entry)}
                style={({ pressed }) => [
                  styles.cardPrimaryArea,
                  pressed && canTapToSwitch && styles.pressed,
                ]}
              >
                <View style={styles.serverIcon}>
                  <Ionicons
                    name={isCurrentEntry ? "server" : "server-outline"}
                    size={18}
                    color={HillsTheme.accent}
                  />
                </View>
                <View style={styles.serverText}>
                  <View style={styles.serverTitleRow}>
                    <Text style={styles.serverTitle} numberOfLines={1}>
                      {isHidden ? entry.serverName : entry.displayName}
                    </Text>
                    {isTempRevealed ? (
                      <View
                        testID={`server-temp-public-tag-${entry.key}`}
                        style={styles.tempPublicTag}
                      >
                        <Text style={styles.tempPublicTagText}>
                          {t("servers.temp_public_badge")}
                        </Text>
                      </View>
                    ) : isPrivate ? (
                      <View
                        testID={`server-private-tag-${entry.key}`}
                        style={styles.privateTag}
                      >
                        <Text style={styles.privateTagText}>
                          {t("servers.private_badge")}
                        </Text>
                      </View>
                    ) : null}
                    {isCurrentEntry && !isHidden && (
                      <View style={styles.activeBadge}>
                        <Text style={styles.activeBadgeText}>
                          {t("servers.active_badge")}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.serverSubtitle} numberOfLines={1}>
                    {!isHidden && account
                      ? `${account.username} · ${server.address}`
                      : server.address}
                  </Text>
                </View>
                {isSwitching ? (
                  <ActivityIndicator size='small' color={HillsTheme.accent} />
                ) : !isHidden && account?.securityType !== "none" && account ? (
                  <Ionicons
                    name='lock-closed-outline'
                    size={15}
                    color={HillsTheme.textMuted}
                  />
                ) : null}
              </Pressable>
              {isPrivate && (showPrivateMode || isTempRevealed) && (
                <Pressable
                  testID={`server-temp-reveal-toggle-${entry.key}`}
                  accessibilityRole='button'
                  accessibilityLabel={
                    isTempRevealed
                      ? t("servers.hide_temp_public")
                      : t("servers.show_temp_public")
                  }
                  accessibilityState={{ selected: isTempRevealed }}
                  hitSlop={8}
                  onPress={() => void handleToggleTempReveal(entry)}
                  style={({ pressed }) => [
                    styles.iconBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name={isTempRevealed ? "eye-outline" : "eye-off-outline"}
                    size={18}
                    color={
                      isTempRevealed ? HillsTheme.accent : HillsTheme.textMuted
                    }
                  />
                </Pressable>
              )}
              {showPrivateMode && (
                <Pressable
                  testID={`server-privacy-toggle-${entry.key}`}
                  accessibilityRole='button'
                  accessibilityLabel={
                    isPrivate
                      ? t("servers.make_public")
                      : t("servers.make_private")
                  }
                  accessibilityState={{ selected: isPrivate }}
                  hitSlop={8}
                  onPress={() => void handleTogglePrivacy(entry)}
                  style={({ pressed }) => [
                    styles.iconBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name={isPrivate ? "lock-closed" : "lock-open-outline"}
                    size={17}
                    color={isPrivate ? HillsTheme.accent : HillsTheme.textMuted}
                  />
                </Pressable>
              )}
              <Pressable
                accessibilityRole='button'
                accessibilityLabel={t("custom_headers.title")}
                hitSlop={8}
                onPress={() => handleEditHeaders(server)}
                style={({ pressed }) => [
                  styles.iconBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name='key-outline'
                  size={17}
                  color={HillsTheme.textSecondary}
                />
              </Pressable>
              <Pressable
                testID={`server-remove-${entry.key}`}
                accessibilityRole='button'
                accessibilityLabel={t("common.delete")}
                hitSlop={8}
                onPress={() => handleRemoveEntry(entry)}
                style={({ pressed }) => [
                  styles.iconBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name='trash-outline' size={17} color='#EF4444' />
              </Pressable>
            </View>
          </View>
        );
      })}

      <Button
        testID='servers-manager-add-button'
        onPress={() => router.push("/(auth)/add-server")}
      >
        {t("servers.add_server")}
      </Button>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  headerTitlePressable: {
    // Android renders a custom headerTitle inside the native Toolbar's left
    // subview. That subview is full height, but the React wrapper inside it is
    // not guaranteed to centre its child, so the title used to sit above the
    // native back arrow. Filling the 56dp Toolbar content height and centring
    // the text keeps both on the same centre line; iOS keeps its intrinsic
    // height because UIKit already centres the titleView.
    ...(Platform.OS === "android" ? { height: 56 } : null),
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  headerTitleText: {
    color: HillsTheme.textPrimary,
    includeFontPadding: false,
    textAlignVertical: "center",
    ...Platform.select({
      ios: { fontSize: 17, fontWeight: "600", lineHeight: 22 },
      android: { fontSize: 20, fontWeight: "500", lineHeight: 24 },
      default: { fontSize: 17, fontWeight: "600" },
    }),
  },
  root: {
    flex: 1,
    backgroundColor: HillsTheme.background,
  },
  subtitle: {
    fontSize: 13,
    color: HillsTheme.textSecondary,
    lineHeight: 19,
  },
  privateBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.2)",
  },
  privateBannerText: {
    flex: 1,
    fontSize: 12,
    color: HillsTheme.textPrimary,
    lineHeight: 17,
  },
  privateBannerBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: HillsTheme.accent,
  },
  privateBannerBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: HillsTheme.accentForeground,
  },
  card: {
    borderRadius: 16,
    backgroundColor: HillsTheme.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: HillsTheme.border,
    overflow: "hidden",
  },
  privateCard: {
    borderColor: "rgba(255,255,255,0.18)",
    opacity: 0.88,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 6,
  },
  cardPrimaryArea: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  serverIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  serverText: {
    flex: 1,
    gap: 2,
  },
  serverTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  serverTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: HillsTheme.textPrimary,
    flexShrink: 1,
  },
  privateTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  privateTagText: {
    fontSize: 10,
    fontWeight: "600",
    color: HillsTheme.textSecondary,
  },
  tempPublicTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.22)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.38)",
  },
  tempPublicTagText: {
    fontSize: 10,
    fontWeight: "700",
    color: HillsTheme.textPrimary,
  },
  serverSubtitle: {
    fontSize: 12,
    color: HillsTheme.textSecondary,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  activeBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: HillsTheme.accent,
  },
  activeBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: HillsTheme.accentForeground,
  },
  inlineAction: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: HillsTheme.border,
  },
  inlineActionText: {
    fontSize: 13,
    fontWeight: "600",
    color: HillsTheme.textPrimary,
  },
  pressed: {
    opacity: 0.72,
  },
});
