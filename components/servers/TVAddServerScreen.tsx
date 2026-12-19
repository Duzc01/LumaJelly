import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import type React from "react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, ScrollView, TVFocusGuideView, View } from "react-native";
import { toast } from "sonner-native";
import { Text } from "@/components/common/Text";
import { LoginFields } from "@/components/login/LoginFields";
import { TVInput } from "@/components/login/TVInput";
import { TVButton } from "@/components/tv/TVButton";
import { HillsTheme } from "@/constants/Colors";
import { getTVDetailContentTop } from "@/constants/TVSizes";
import { useScaledTVTypography } from "@/constants/TVTypography";
import useRouter from "@/hooks/useAppRouter";
import { useJellyfinDiscovery } from "@/hooks/useJellyfinDiscovery";
import { useMultiServerSessions } from "@/hooks/useMultiServerSessions";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { useJellyfin } from "@/providers/JellyfinProvider";
import {
  type CheckedServer,
  checkJellyfinServer,
  ServerTooOldError,
} from "@/utils/jellyfin/checkServer";
import { authenticateAndSaveServer } from "@/utils/multiServer";
import { scaleSize } from "@/utils/scaleSize";

const HORIZONTAL_PADDING = scaleSize(80);

export const TVAddServerScreen: React.FC = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const typography = useScaledTVTypography();
  const queryClient = useQueryClient();
  const { loginWithSavedCredential } = useJellyfin();
  const { ensureCurrentAccountSaved } = useMultiServerSessions();
  const {
    servers: discoveredServers,
    isSearching,
    startDiscovery,
  } = useJellyfinDiscovery();

  const [serverInput, setServerInput] = useState("");
  const [checkedServer, setCheckedServer] = useState<CheckedServer | null>(
    null,
  );
  const [customName, setCustomName] = useState("");
  const [credentials, setCredentials] = useState({
    username: "",
    password: "",
  });
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleProbeServer = useCallback(
    async (rawUrl?: string, discoveredName?: string) => {
      const target = (rawUrl ?? serverInput).trim();
      if (!target) return;
      setIsConnecting(true);
      try {
        const result = await checkJellyfinServer(target);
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
    [serverInput, t],
  );

  const handleAuthenticate = useCallback(
    async (switchAfterAdd: boolean) => {
      if (!checkedServer) return;
      if (!credentials.username.trim()) {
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
          username: credentials.username,
          password: credentials.password,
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
      credentials.password,
      credentials.username,
      customName,
      ensureCurrentAccountSaved,
      loginWithSavedCredential,
      queryClient,
      router,
      t,
    ],
  );

  return (
    <View style={{ flex: 1, backgroundColor: HillsTheme.background }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: getTVDetailContentTop(insets.top),
          paddingHorizontal: insets.left + HORIZONTAL_PADDING,
          paddingBottom: insets.bottom + scaleSize(80),
          alignItems: "center",
        }}
      >
        <View
          style={{
            width: "100%",
            maxWidth: scaleSize(880),
            backgroundColor: HillsTheme.surface,
            borderRadius: scaleSize(24),
            borderWidth: 1,
            borderColor: HillsTheme.border,
            padding: scaleSize(40),
            gap: scaleSize(24),
          }}
        >
          <Text
            style={{
              fontSize: typography.title,
              fontWeight: "700",
              color: HillsTheme.textPrimary,
            }}
          >
            {t("servers.add_server")}
          </Text>

          {!checkedServer ? (
            <>
              <Text
                style={{
                  fontSize: typography.callout,
                  color: HillsTheme.textSecondary,
                }}
              >
                {t("servers.add_server_hint")}
              </Text>
              <TVInput
                hasTVPreferredFocus
                placeholder={t("server.server_url_placeholder")}
                value={serverInput}
                onChangeText={setServerInput}
                autoCapitalize='none'
                autoCorrect={false}
                keyboardType='url'
                returnKeyType='go'
                onSubmitEditing={() => void handleProbeServer()}
              />
              <TVFocusGuideView
                autoFocus
                style={{ flexDirection: "row", gap: scaleSize(16) }}
              >
                <TVButton
                  variant='primary'
                  disabled={isConnecting || !serverInput.trim()}
                  onPress={() => void handleProbeServer()}
                >
                  <Text
                    style={{
                      fontSize: typography.callout,
                      fontWeight: "700",
                      color: "#000000",
                    }}
                  >
                    {t("server.connect_button")}
                  </Text>
                </TVButton>
                <TVButton variant='glass' onPress={startDiscovery}>
                  <Ionicons
                    name='wifi'
                    size={scaleSize(22)}
                    color='#FFFFFF'
                    style={{ marginRight: scaleSize(8) }}
                  />
                  <Text
                    style={{
                      fontSize: typography.callout,
                      fontWeight: "600",
                      color: "#FFFFFF",
                    }}
                  >
                    {isSearching
                      ? t("server.searching")
                      : t("server.search_for_local_servers")}
                  </Text>
                </TVButton>
              </TVFocusGuideView>

              {discoveredServers.length > 0 && (
                <View style={{ gap: scaleSize(12) }}>
                  <Text
                    style={{
                      fontSize: typography.heading,
                      fontWeight: "600",
                      color: HillsTheme.textSecondary,
                    }}
                  >
                    {t("server.servers")}
                  </Text>
                  {discoveredServers.map((server) => (
                    <TVButton
                      key={server.address}
                      variant='glass'
                      onPress={() => {
                        setServerInput(server.address);
                        void handleProbeServer(
                          server.address,
                          server.serverName,
                        );
                      }}
                    >
                      <Text
                        style={{
                          fontSize: typography.callout,
                          color: HillsTheme.textPrimary,
                        }}
                      >
                        {server.serverName
                          ? `${server.serverName} · ${server.address}`
                          : server.address}
                      </Text>
                    </TVButton>
                  ))}
                </View>
              )}
            </>
          ) : (
            <>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: scaleSize(16),
                  padding: scaleSize(20),
                  borderRadius: scaleSize(16),
                  backgroundColor: HillsTheme.surfaceElevated,
                  borderWidth: 1,
                  borderColor: HillsTheme.border,
                }}
              >
                <View style={{ flex: 1, gap: scaleSize(4) }}>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: typography.heading,
                      fontWeight: "600",
                      color: HillsTheme.textPrimary,
                    }}
                  >
                    {customName.trim() ||
                      checkedServer.name ||
                      checkedServer.url}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: typography.callout,
                      color: HillsTheme.textSecondary,
                    }}
                  >
                    {checkedServer.url}
                  </Text>
                </View>
                <TVButton
                  variant='glass'
                  disabled={isSubmitting}
                  onPress={() => {
                    setCredentials({ username: "", password: "" });
                    setCheckedServer(null);
                  }}
                >
                  <Text
                    style={{
                      fontSize: typography.callout,
                      color: HillsTheme.textPrimary,
                    }}
                  >
                    {t("servers.change_url")}
                  </Text>
                </TVButton>
              </View>

              <TVInput
                placeholder={t("servers.server_name_placeholder")}
                value={customName}
                onChangeText={setCustomName}
              />

              <LoginFields
                serverUrl={checkedServer.url}
                credentials={credentials}
                setCredentials={setCredentials}
                gap={scaleSize(16)}
                disabled={isSubmitting}
              />

              <TVFocusGuideView
                autoFocus
                style={{ flexDirection: "row", gap: scaleSize(16) }}
              >
                <TVButton
                  variant='primary'
                  disabled={isSubmitting}
                  onPress={() => void handleAuthenticate(true)}
                >
                  <Text
                    style={{
                      fontSize: typography.callout,
                      fontWeight: "700",
                      color: "#000000",
                    }}
                  >
                    {t("servers.add_and_switch")}
                  </Text>
                </TVButton>
                <TVButton
                  variant='glass'
                  disabled={isSubmitting}
                  onPress={() => void handleAuthenticate(false)}
                >
                  <Text
                    style={{
                      fontSize: typography.callout,
                      fontWeight: "600",
                      color: HillsTheme.textPrimary,
                    }}
                  >
                    {t("servers.add_keep_current")}
                  </Text>
                </TVButton>
              </TVFocusGuideView>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
};
