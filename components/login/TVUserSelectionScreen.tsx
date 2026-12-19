import { t } from "i18next";
import { useAtomValue } from "jotai";
import React, { useCallback, useMemo } from "react";
import { ScrollView, View } from "react-native";
import { Text } from "@/components/common/Text";
import { TVSecretTitleTrigger } from "@/components/tv/TVSecretTitleTrigger";
import { HillsTheme } from "@/constants/Colors";
import { useScaledTVTypography } from "@/constants/TVTypography";
import { useTVBackPress } from "@/hooks/useTVBackPress";
import { temporarilyRevealedServerKeysAtom } from "@/utils/atoms/privateServers";
import {
  buildServerSessionKey,
  isAccountPrivate,
  isServerEntryHidden,
} from "@/utils/multiServer";
import { scaleSize } from "@/utils/scaleSize";
import type {
  SavedServer,
  SavedServerAccount,
} from "@/utils/secureCredentials";
import { TVAddIcon } from "./TVAddIcon";
import { TVBackIcon } from "./TVBackIcon";
import { TVUserIcon } from "./TVUserIcon";

interface TVUserSelectionScreenProps {
  server: SavedServer;
  onUserSelect: (account: SavedServerAccount) => void;
  onAddUser: () => void;
  onChangeServer: () => void;
  disabled?: boolean;
  privateModeUnlocked?: boolean;
  onTogglePrivateMode?: () => void;
}

export const TVUserSelectionScreen: React.FC<TVUserSelectionScreenProps> = ({
  server,
  onUserSelect,
  onAddUser,
  onChangeServer,
  disabled = false,
  privateModeUnlocked = false,
  onTogglePrivateMode,
}) => {
  const typography = useScaledTVTypography();
  const temporarilyRevealedKeys = useAtomValue(
    temporarilyRevealedServerKeysAtom,
  );

  const accounts = useMemo(() => {
    const allAccounts = server.accounts || [];
    if (privateModeUnlocked) return allAccounts;
    return allAccounts.filter((account) => {
      const entryKey = buildServerSessionKey(server.address, account.userId);
      const accountPrivate = isAccountPrivate(server, account);
      return !isServerEntryHidden(
        entryKey,
        accountPrivate,
        temporarilyRevealedKeys,
      );
    });
  }, [privateModeUnlocked, server, temporarilyRevealedKeys]);
  const hasAccounts = accounts.length > 0;

  const handleBackPress = useCallback(() => {
    if (disabled) return false;
    onChangeServer();
    return true;
  }, [disabled, onChangeServer]);

  useTVBackPress(handleBackPress, [handleBackPress]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: HillsTheme.background }}
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: "center",
        alignItems: "center",
        paddingVertical: scaleSize(60),
      }}
      showsVerticalScrollIndicator={false}
    >
      <View
        style={{
          width: "100%",
          maxWidth: scaleSize(1480),
          alignItems: "center",
          paddingHorizontal: scaleSize(56),
          paddingVertical: scaleSize(44),
          borderRadius: scaleSize(24),
          backgroundColor: HillsTheme.surface,
          borderWidth: 1,
          borderColor: HillsTheme.border,
        }}
      >
        {/* Server Info Header */}
        <View style={{ marginBottom: scaleSize(48), alignItems: "center" }}>
          {onTogglePrivateMode ? (
            <TVSecretTitleTrigger
              testID='tv-user-selection-title'
              title={server.name || server.address}
              onTogglePrivateMode={onTogglePrivateMode}
              disabled={disabled}
              style={{
                alignSelf: "center",
                marginLeft: 0,
                marginBottom: scaleSize(8),
              }}
              textStyle={{
                fontSize: typography.title,
                fontWeight: "bold",
                color: "#FFFFFF",
                textAlign: "center",
              }}
            />
          ) : (
            <Text
              style={{
                fontSize: typography.title,
                fontWeight: "bold",
                color: "#FFFFFF",
                textAlign: "center",
                marginBottom: scaleSize(8),
              }}
            >
              {server.name || server.address}
            </Text>
          )}
          {server.name && (
            <Text
              style={{
                fontSize: typography.body,
                color: "#9CA3AF",
                textAlign: "center",
              }}
            >
              {server.address.replace(/^https?:\/\//, "")}
            </Text>
          )}
          <Text
            style={{
              fontSize: typography.body,
              color: "#6B7280",
              textAlign: "center",
              marginTop: scaleSize(16),
            }}
          >
            {hasAccounts
              ? t("login.select_user")
              : t("login.add_user_to_login")}
          </Text>
        </View>

        {/* User Icons Grid with Back and Add buttons */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: scaleSize(20),
            gap: scaleSize(24),
          }}
          style={{ overflow: "visible" }}
        >
          {/* Back/Change Server Button (left) */}
          <TVBackIcon
            label={t("server.change_server")}
            onPress={onChangeServer}
            disabled={disabled}
          />

          {/* User Icons */}
          {accounts.map((account, index) => (
            <TVUserIcon
              key={account.userId}
              username={account.username}
              securityType={account.securityType}
              onPress={() => onUserSelect(account)}
              hasTVPreferredFocus={index === 0}
              disabled={disabled}
              serverAddress={server.address}
              userId={account.userId}
              primaryImageTag={account.primaryImageTag}
            />
          ))}

          {/* Add User Button (right) */}
          <TVAddIcon
            label={t("login.add_user")}
            onPress={onAddUser}
            hasTVPreferredFocus={!hasAccounts}
            disabled={disabled}
          />
        </ScrollView>
      </View>
    </ScrollView>
  );
};
