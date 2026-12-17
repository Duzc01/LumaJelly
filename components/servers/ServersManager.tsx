import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { useNavigation } from "expo-router";
import { useAtomValue } from "jotai";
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
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { toast } from "sonner-native";
import { Button } from "@/components/Button";
import { Text } from "@/components/common/Text";
import { CustomHeaderSheet } from "@/components/settings/CustomHeaderSheet";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/constants/BottomNav";
import { HillsTheme } from "@/constants/Colors";
import useRouter from "@/hooks/useAppRouter";
import { useMultiServerSessions } from "@/hooks/useMultiServerSessions";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { useAndroidHeaderPadding } from "@/hooks/useTransparentHeaderPadding";
import { useGlobalModal } from "@/providers/GlobalModalProvider";
import { apiAtom, useJellyfin, userAtom } from "@/providers/JellyfinProvider";
import {
  extractServerHostLabel,
  filterPublicServers,
  normalizeServerUrl,
} from "@/utils/multiServer";
import {
  deleteAccountCredential,
  getServerCustomHeaders,
  removeServerFromList,
  type SavedServer,
  type SavedServerAccount,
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
  const tapCountRef = useRef(0);
  const tapResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentUrl = normalizeServerUrl(api?.basePath);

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
      void Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success,
      ).catch(() => {});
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
    });
  }, [handleHeaderTitleTap, navigation, t]);

  const hasCurrentInSaved = useMemo(
    () =>
      savedServers.some(
        (server) =>
          normalizeServerUrl(server.address) === currentUrl &&
          server.accounts?.some((account) => account.userId === user?.Id),
      ),
    [currentUrl, savedServers, user?.Id],
  );

  const visibleServers = useMemo(
    () => (showPrivateMode ? savedServers : filterPublicServers(savedServers)),
    [savedServers, showPrivateMode],
  );

  const handleTogglePrivacy = useCallback(
    async (server: SavedServer) => {
      const nextPrivate = !server.isPrivate;
      const label =
        server.name?.trim() ||
        extractServerHostLabel(server.address) ||
        server.address;
      void Haptics.selectionAsync().catch(() => {});
      updateServerPrivacy(server.address, nextPrivate);
      await queryClient.invalidateQueries({
        queryKey: ["multi-server-sessions"],
      });
      await queryClient.invalidateQueries({ queryKey: ["watching"] });
      await queryClient.invalidateQueries({ queryKey: ["user-views"] });
      await queryClient.invalidateQueries({ queryKey: ["search"] });

      if (nextPrivate) {
        toast.success(t("servers.marked_private_toast", { name: label }));
        const isCurrentServer =
          normalizeServerUrl(server.address) === currentUrl;
        if (isCurrentServer) {
          const fallback = savedServers.find(
            (candidate) =>
              !candidate.isPrivate &&
              normalizeServerUrl(candidate.address) !== currentUrl &&
              candidate.accounts?.some(
                (account) => account.securityType === "none",
              ),
          );
          const fallbackAccount = fallback?.accounts?.find(
            (account) => account.securityType === "none",
          );
          if (fallback && fallbackAccount) {
            try {
              await loginWithSavedCredential(
                fallback.address,
                fallbackAccount.userId,
              );
            } catch {
              // Keep session intact if fallback switch fails.
            }
          }
        }
      } else {
        toast.success(t("servers.marked_public_toast", { name: label }));
      }
    },
    [currentUrl, loginWithSavedCredential, queryClient, savedServers, t],
  );

  const handleSwitchAccount = useCallback(
    async (server: SavedServer, account: SavedServerAccount) => {
      const isCurrent =
        normalizeServerUrl(server.address) === currentUrl &&
        account.userId === user?.Id;
      if (isCurrent) return;

      if (account.securityType !== "none") {
        await logout();
        return;
      }

      const key = `${server.address}:${account.userId}`;
      setSwitchingKey(key);
      try {
        await ensureCurrentAccountSaved();
        await loginWithSavedCredential(server.address, account.userId);
        await queryClient.invalidateQueries({
          queryKey: ["multi-server-sessions"],
        });
        toast.success(
          t("servers.switched_toast", {
            name:
              server.name?.trim() ||
              extractServerHostLabel(server.address) ||
              server.address,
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
      currentUrl,
      ensureCurrentAccountSaved,
      loginWithSavedCredential,
      logout,
      queryClient,
      t,
      user?.Id,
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

  const handleRemoveServer = useCallback(
    (server: SavedServer) => {
      const label =
        server.name?.trim() ||
        extractServerHostLabel(server.address) ||
        server.address;
      const isCurrentServer = normalizeServerUrl(server.address) === currentUrl;
      Alert.alert(
        t("servers.remove_server_title"),
        isCurrentServer
          ? t("servers.remove_current_server_confirm", { name: label })
          : t("servers.remove_server_confirm", { name: label }),
        [
          { text: t("common.cancel"), style: "cancel" },
          {
            text: t("common.delete"),
            style: "destructive",
            onPress: async () => {
              await removeServerFromList(server.address);
              await queryClient.invalidateQueries({
                queryKey: ["multi-server-sessions"],
              });
              if (isCurrentServer) {
                await logout();
              }
            },
          },
        ],
      );
    },
    [currentUrl, logout, queryClient, t],
  );

  const handleRemoveAccount = useCallback(
    (server: SavedServer, account: SavedServerAccount) => {
      const isCurrent =
        normalizeServerUrl(server.address) === currentUrl &&
        account.userId === user?.Id;
      if (isCurrent) {
        handleRemoveServer(server);
        return;
      }
      Alert.alert(
        t("servers.remove_account_title"),
        t("servers.remove_account_confirm", { username: account.username }),
        [
          { text: t("common.cancel"), style: "cancel" },
          {
            text: t("common.delete"),
            style: "destructive",
            onPress: async () => {
              await deleteAccountCredential(server.address, account.userId);
              await queryClient.invalidateQueries({
                queryKey: ["multi-server-sessions"],
              });
            },
          },
        ],
      );
    },
    [currentUrl, handleRemoveServer, queryClient, t, user?.Id],
  );

  return (
    <ScrollView
      style={styles.root}
      contentInsetAdjustmentBehavior='automatic'
      contentContainerStyle={{
        paddingTop: androidHeaderPadding,
        paddingLeft: insets.left + 16,
        paddingRight: insets.right + 16,
        paddingBottom: insets.bottom + FLOATING_TAB_BAR_CLEARANCE + 24,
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

      {visibleServers.map((server) => {
        const serverLabel =
          server.name?.trim() ||
          extractServerHostLabel(server.address) ||
          server.address;
        const isCurrentServer =
          normalizeServerUrl(server.address) === currentUrl;
        const accounts = server.accounts ?? [];
        const isPrivate = Boolean(server.isPrivate);

        return (
          <View
            key={server.address}
            testID={`server-card-${server.address}`}
            style={[styles.card, isPrivate && styles.privateCard]}
          >
            <View style={styles.cardHeader}>
              <View style={styles.serverIcon}>
                <Ionicons
                  name={isCurrentServer ? "server" : "server-outline"}
                  size={18}
                  color={HillsTheme.accent}
                />
              </View>
              <View style={styles.serverText}>
                <View style={styles.serverTitleRow}>
                  <Text style={styles.serverTitle} numberOfLines={1}>
                    {serverLabel}
                  </Text>
                  {isPrivate && (
                    <View
                      testID={`server-private-tag-${server.address}`}
                      style={styles.privateTag}
                    >
                      <Text style={styles.privateTagText}>
                        {t("servers.private_badge")}
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={styles.serverSubtitle} numberOfLines={1}>
                  {server.address}
                </Text>
              </View>
              {showPrivateMode && (
                <Pressable
                  testID={`server-privacy-toggle-${server.address}`}
                  accessibilityRole='button'
                  accessibilityLabel={
                    isPrivate
                      ? t("servers.make_public")
                      : t("servers.make_private")
                  }
                  accessibilityState={{ selected: isPrivate }}
                  hitSlop={8}
                  onPress={() => void handleTogglePrivacy(server)}
                  style={({ pressed }) => [
                    styles.iconBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name={isPrivate ? "eye-off-outline" : "eye-outline"}
                    size={18}
                    color={isPrivate ? HillsTheme.textMuted : HillsTheme.accent}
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
                testID={`server-remove-${server.address}`}
                accessibilityRole='button'
                accessibilityLabel={t("common.delete")}
                hitSlop={8}
                onPress={() => handleRemoveServer(server)}
                style={({ pressed }) => [
                  styles.iconBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name='trash-outline' size={17} color='#EF4444' />
              </Pressable>
            </View>

            {!isPrivate && accounts.length > 0 && (
              <View style={styles.accountsList}>
                {accounts.map((account) => {
                  const key = `${server.address}:${account.userId}`;
                  const isCurrent =
                    isCurrentServer && account.userId === user?.Id;
                  const isSwitching = switchingKey === key;
                  return (
                    <Pressable
                      key={key}
                      testID={`server-account-${server.address}-${account.userId}`}
                      disabled={switchingKey !== null}
                      onPress={() => void handleSwitchAccount(server, account)}
                      onLongPress={() => handleRemoveAccount(server, account)}
                      style={({ pressed }) => [
                        styles.accountRow,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name='person-circle-outline'
                        size={20}
                        color={
                          isCurrent
                            ? HillsTheme.accent
                            : HillsTheme.textSecondary
                        }
                      />
                      <Text style={styles.accountName} numberOfLines={1}>
                        {account.username}
                      </Text>
                      {isSwitching ? (
                        <ActivityIndicator
                          size='small'
                          color={HillsTheme.accent}
                        />
                      ) : isCurrent ? (
                        <View style={styles.activeBadge}>
                          <Text style={styles.activeBadgeText}>
                            {t("servers.active_badge")}
                          </Text>
                        </View>
                      ) : account.securityType !== "none" ? (
                        <Ionicons
                          name='lock-closed-outline'
                          size={15}
                          color={HillsTheme.textMuted}
                        />
                      ) : (
                        <Text style={styles.switchHint}>
                          {t("servers.tap_to_switch")}
                        </Text>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        );
      })}

      <Button
        testID='servers-manager-add-button'
        onPress={() => router.push("/(auth)/(tabs)/(more)/add-server")}
      >
        {t("servers.add_server")}
      </Button>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  headerTitlePressable: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  headerTitleText: {
    fontSize: 17,
    fontWeight: "600",
    color: HillsTheme.textPrimary,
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
    gap: 10,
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
  accountsList: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: HillsTheme.border,
  },
  accountRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.04)",
  },
  accountName: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
    color: HillsTheme.textPrimary,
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
  switchHint: {
    fontSize: 12,
    color: HillsTheme.textSecondary,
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
