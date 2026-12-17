import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import type React from "react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { toast } from "sonner-native";
import { Button } from "@/components/Button";
import { Input } from "@/components/common/Input";
import { Text } from "@/components/common/Text";
import JellyfinServerDiscovery from "@/components/JellyfinServerDiscovery";
import { CustomHeaderSheet } from "@/components/settings/CustomHeaderSheet";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/constants/BottomNav";
import { HillsTheme } from "@/constants/Colors";
import useRouter from "@/hooks/useAppRouter";
import { useMultiServerSessions } from "@/hooks/useMultiServerSessions";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { useAndroidHeaderPadding } from "@/hooks/useTransparentHeaderPadding";
import { useGlobalModal } from "@/providers/GlobalModalProvider";
import { useJellyfin } from "@/providers/JellyfinProvider";
import { type CustomHeader, usableCustomHeaders } from "@/utils/customHeaders";
import {
  type CheckedServer,
  checkJellyfinServer,
  ServerTooOldError,
} from "@/utils/jellyfin/checkServer";
import { authenticateAndSaveServer } from "@/utils/multiServer";

export const AddServerScreen: React.FC = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const androidHeaderPadding = useAndroidHeaderPadding(12);
  const queryClient = useQueryClient();
  const { loginWithSavedCredential } = useJellyfin();
  const { ensureCurrentAccountSaved } = useMultiServerSessions();
  const { showModal, hideModal } = useGlobalModal();

  const [serverInput, setServerInput] = useState("");
  const [pendingHeaders, setPendingHeaders] = useState<CustomHeader[]>([]);
  const [checkedServer, setCheckedServer] = useState<CheckedServer | null>(
    null,
  );
  const [customName, setCustomName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const usableHeaders = usableCustomHeaders(pendingHeaders);

  const openHeaderSheet = useCallback(() => {
    showModal(
      <CustomHeaderSheet
        initialHeaders={pendingHeaders}
        onChange={setPendingHeaders}
        onClose={hideModal}
      />,
    );
  }, [hideModal, pendingHeaders, showModal]);

  const handleProbeServer = useCallback(
    async (rawUrl?: string, discoveredName?: string) => {
      const target = (rawUrl ?? serverInput).trim();
      if (!target) return;
      setIsConnecting(true);
      try {
        const connectHeaders =
          rawUrl === undefined && usableHeaders.length > 0
            ? usableHeaders
            : undefined;
        const result = await checkJellyfinServer(target, connectHeaders);
        if (!result) {
          Alert.alert(
            t("login.connection_failed"),
            t("servers.server_unreachable"),
          );
          return;
        }
        setCheckedServer(result);
        setCustomName(discoveredName || result.name || "");
      } catch (error) {
        if (error instanceof ServerTooOldError) {
          Alert.alert(
            t("login.too_old_server_text"),
            t("login.too_old_server_description"),
          );
        } else {
          Alert.alert(
            t("login.connection_failed"),
            error instanceof Error
              ? error.message
              : t("servers.server_unreachable"),
          );
        }
      } finally {
        setIsConnecting(false);
      }
    },
    [serverInput, t, usableHeaders],
  );

  const handleAuthenticate = useCallback(
    async (switchAfterAdd: boolean) => {
      if (!checkedServer) return;
      if (!username.trim()) {
        Alert.alert(
          t("login.connection_failed"),
          t("servers.username_required"),
        );
        return;
      }

      setIsSubmitting(true);
      try {
        await ensureCurrentAccountSaved();
        const saved = await authenticateAndSaveServer({
          serverUrl: checkedServer.url,
          serverName: customName.trim() || checkedServer.name,
          username,
          password,
        });
        await queryClient.invalidateQueries({
          queryKey: ["multi-server-sessions"],
        });

        if (switchAfterAdd) {
          await loginWithSavedCredential(saved.serverUrl, saved.userId);
          toast.success(
            t("servers.added_and_switched", { name: saved.serverName }),
          );
        } else {
          toast.success(t("servers.added_toast", { name: saved.serverName }));
        }
        router.back();
      } catch (error) {
        const message =
          error instanceof Error ? error.message : t("servers.auth_failed");
        Alert.alert(t("login.connection_failed"), message);
      } finally {
        setIsSubmitting(false);
      }
    },
    [
      checkedServer,
      customName,
      ensureCurrentAccountSaved,
      loginWithSavedCredential,
      password,
      queryClient,
      router,
      t,
      username,
    ],
  );

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentInsetAdjustmentBehavior='automatic'
        keyboardShouldPersistTaps='handled'
        contentContainerStyle={{
          paddingTop: androidHeaderPadding,
          paddingLeft: insets.left + 16,
          paddingRight: insets.right + 16,
          paddingBottom: insets.bottom + FLOATING_TAB_BAR_CLEARANCE + 24,
        }}
      >
        {!checkedServer ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              {t("servers.connect_server_title")}
            </Text>
            <Text style={styles.sectionSubtitle}>
              {t("servers.add_server_hint")}
            </Text>

            <Input
              testID='add-server-url-input'
              placeholder={t("server.server_url_placeholder")}
              value={serverInput}
              onChangeText={setServerInput}
              autoCapitalize='none'
              autoCorrect={false}
              keyboardType='url'
              returnKeyType='go'
              onSubmitEditing={() => void handleProbeServer()}
            />

            <Pressable
              testID='add-server-headers-button'
              onPress={openHeaderSheet}
              style={({ pressed }) => [
                styles.headersRow,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name='key-outline'
                size={18}
                color={HillsTheme.textSecondary}
              />
              <Text style={styles.headersLabel}>
                {t("custom_headers.title")}
              </Text>
              {usableHeaders.length > 0 && (
                <View style={styles.headersBadge}>
                  <Text style={styles.headersBadgeText}>
                    {usableHeaders.length}
                  </Text>
                </View>
              )}
              <Ionicons
                name='chevron-forward'
                size={16}
                color={HillsTheme.textMuted}
              />
            </Pressable>

            <Button
              testID='add-server-connect-button'
              loading={isConnecting}
              disabled={isConnecting || !serverInput.trim()}
              onPress={() => void handleProbeServer()}
            >
              {t("server.connect_button")}
            </Button>

            <View style={styles.discoveryWrap}>
              <JellyfinServerDiscovery
                onServerSelect={async (server) => {
                  setServerInput(server.address);
                  await handleProbeServer(server.address, server.serverName);
                }}
              />
            </View>
          </View>
        ) : (
          <View style={styles.section}>
            <View style={styles.connectedCard}>
              <View style={styles.connectedIcon}>
                <Ionicons
                  name='checkmark-circle'
                  size={20}
                  color={HillsTheme.accent}
                />
              </View>
              <View style={styles.connectedText}>
                <Text style={styles.connectedName} numberOfLines={1}>
                  {customName.trim() || checkedServer.name || checkedServer.url}
                </Text>
                <Text style={styles.connectedUrl} numberOfLines={1}>
                  {checkedServer.url}
                </Text>
              </View>
              <Pressable
                testID='add-server-change-url'
                onPress={() => setCheckedServer(null)}
                style={({ pressed }) => [
                  styles.changeBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.changeBtnText}>
                  {t("servers.change_url")}
                </Text>
              </Pressable>
            </View>

            <Input
              testID='add-server-name-input'
              placeholder={t("servers.server_name_placeholder")}
              value={customName}
              onChangeText={setCustomName}
            />

            <Input
              testID='add-server-username-input'
              placeholder={t("login.username_placeholder")}
              value={username}
              onChangeText={setUsername}
              autoCapitalize='none'
              autoCorrect={false}
            />

            <Input
              testID='add-server-password-input'
              placeholder={t("login.password_placeholder")}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize='none'
              autoCorrect={false}
              returnKeyType='done'
              onSubmitEditing={() => void handleAuthenticate(false)}
            />

            <View style={styles.actionStack}>
              <Button
                testID='add-server-save-only-button'
                loading={isSubmitting}
                disabled={isSubmitting || !username.trim()}
                onPress={() => void handleAuthenticate(false)}
              >
                {t("servers.add_keep_current")}
              </Button>

              <Pressable
                testID='add-server-save-switch-button'
                disabled={isSubmitting || !username.trim()}
                onPress={() => void handleAuthenticate(true)}
                style={({ pressed }) => [
                  styles.secondaryButton,
                  (isSubmitting || !username.trim()) && styles.disabled,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.secondaryButtonText}>
                  {t("servers.add_and_switch")}
                </Text>
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: HillsTheme.background,
  },
  section: {
    gap: 14,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: HillsTheme.textPrimary,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: HillsTheme.textSecondary,
    lineHeight: 19,
  },
  headersRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: HillsTheme.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: HillsTheme.border,
  },
  headersLabel: {
    flex: 1,
    fontSize: 14,
    color: HillsTheme.textPrimary,
    fontWeight: "500",
  },
  headersBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: HillsTheme.accent,
  },
  headersBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: HillsTheme.accentForeground,
  },
  discoveryWrap: {
    marginTop: 8,
  },
  connectedCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: HillsTheme.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: HillsTheme.border,
  },
  connectedIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  connectedText: {
    flex: 1,
    gap: 2,
  },
  connectedName: {
    fontSize: 15,
    fontWeight: "700",
    color: HillsTheme.textPrimary,
  },
  connectedUrl: {
    fontSize: 12,
    color: HillsTheme.textSecondary,
  },
  changeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.1)",
  },
  changeBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: HillsTheme.textPrimary,
  },
  actionStack: {
    gap: 10,
    marginTop: 4,
  },
  secondaryButton: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: HillsTheme.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.18)",
  },
  secondaryButtonText: {
    fontSize: 15,
    fontWeight: "600",
    color: HillsTheme.textPrimary,
  },
  disabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.72,
  },
});
