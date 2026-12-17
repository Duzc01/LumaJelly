import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import type React from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/components/common/Text";
import { HillsTheme } from "@/constants/Colors";
import { ALL_SERVERS_FILTER, type ServerSession } from "@/utils/multiServer";

interface Props {
  servers: ServerSession[];
  selectedServerKey: string;
  onSelect: (serverKey: string) => void;
  showAllOption?: boolean;
  onAddServer?: () => void;
  testID?: string;
  contentHorizontalPadding?: number;
}

export const ServerFilterChips: React.FC<Props> = ({
  servers,
  selectedServerKey,
  onSelect,
  showAllOption = true,
  onAddServer,
  testID = "server-filter-chips",
  contentHorizontalPadding = 16,
}) => {
  const { t } = useTranslation();

  if (servers.length <= 1 && !onAddServer) {
    return null;
  }

  const handleSelect = (key: string) => {
    if (key === selectedServerKey) return;
    void Haptics.selectionAsync().catch(() => {});
    onSelect(key);
  };

  return (
    <View style={styles.container} testID={testID}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: contentHorizontalPadding },
        ]}
      >
        {showAllOption && servers.length > 1 && (
          <Pressable
            testID={`${testID}-all`}
            accessibilityRole='button'
            accessibilityState={{
              selected: selectedServerKey === ALL_SERVERS_FILTER,
            }}
            onPress={() => handleSelect(ALL_SERVERS_FILTER)}
            style={({ pressed }) => [
              styles.chip,
              selectedServerKey === ALL_SERVERS_FILTER && styles.chipActive,
              pressed && styles.chipPressed,
            ]}
          >
            <Ionicons
              name='layers-outline'
              size={14}
              color={
                selectedServerKey === ALL_SERVERS_FILTER
                  ? HillsTheme.accentForeground
                  : HillsTheme.textSecondary
              }
            />
            <Text
              style={[
                styles.chipText,
                selectedServerKey === ALL_SERVERS_FILTER &&
                  styles.chipTextActive,
              ]}
              numberOfLines={1}
            >
              {t("servers.all_servers")}
            </Text>
          </Pressable>
        )}

        {servers.map((server) => {
          const active = selectedServerKey === server.key;
          return (
            <Pressable
              key={server.key}
              testID={`${testID}-${server.key}`}
              accessibilityRole='button'
              accessibilityState={{ selected: active }}
              onPress={() => handleSelect(server.key)}
              style={({ pressed }) => [
                styles.chip,
                active && styles.chipActive,
                pressed && styles.chipPressed,
              ]}
            >
              <Ionicons
                name='server-outline'
                size={13}
                color={
                  active
                    ? HillsTheme.accentForeground
                    : HillsTheme.textSecondary
                }
              />
              <Text
                style={[styles.chipText, active && styles.chipTextActive]}
                numberOfLines={1}
              >
                {server.serverName}
              </Text>
            </Pressable>
          );
        })}

        {onAddServer && (
          <Pressable
            testID={`${testID}-add`}
            accessibilityRole='button'
            accessibilityLabel={t("servers.add_server")}
            onPress={onAddServer}
            style={({ pressed }) => [
              styles.addChip,
              pressed && styles.chipPressed,
            ]}
          >
            <Ionicons name='add' size={15} color={HillsTheme.textPrimary} />
            <Text style={styles.addChipText} numberOfLines={1}>
              {t("servers.add_short")}
            </Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: 6,
  },
  scrollContent: {
    gap: 8,
    alignItems: "center",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: HillsTheme.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: HillsTheme.border,
    maxWidth: 180,
  },
  chipActive: {
    backgroundColor: HillsTheme.accent,
    borderColor: HillsTheme.accent,
  },
  chipPressed: {
    opacity: 0.78,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
    color: HillsTheme.textSecondary,
    flexShrink: 1,
  },
  chipTextActive: {
    color: HillsTheme.accentForeground,
    fontWeight: "700",
  },
  addChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.2)",
  },
  addChipText: {
    fontSize: 13,
    fontWeight: "600",
    color: HillsTheme.textPrimary,
  },
});
