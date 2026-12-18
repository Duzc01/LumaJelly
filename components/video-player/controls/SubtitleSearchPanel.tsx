import { Ionicons } from "@expo/vector-icons";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client";
import { type FC, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Text } from "@/components/common/Text";
import {
  type SubtitleSearchResult,
  useRemoteSubtitles,
} from "@/hooks/useRemoteSubtitles";
import { useSettings } from "@/utils/atoms/settings";
import { subtitleSearchErrorMessage } from "@/utils/jellyfin/subtitleSearchAccess";
import { COMMON_SUBTITLE_LANGUAGES } from "@/utils/opensubtitles/api";
import { PLAYER_THEME } from "./constants";

interface SubtitleSearchPanelProps {
  visible: boolean;
  item: BaseItemDto;
  mediaSourceId?: string | null;
  onClose: () => void;
  onSubtitleDownloaded: (result: {
    type: "server" | "local";
    path?: string;
  }) => Promise<void> | void;
}

export const SubtitleSearchPanel: FC<SubtitleSearchPanelProps> = ({
  visible,
  item,
  mediaSourceId,
  onClose,
  onSubtitleDownloaded,
}) => {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const defaultLang =
    settings.defaultSubtitleLanguage?.ThreeLetterISOLanguageName?.toLowerCase() ||
    "eng";
  const initialLang =
    COMMON_SUBTITLE_LANGUAGES.find((l) => l.code === defaultLang)?.code ||
    "eng";
  const [selectedLang, setSelectedLang] = useState(initialLang);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const wasVisibleRef = useRef(visible);

  const {
    isSearching,
    isDownloading,
    searchError,
    searchResults,
    hasOpenSubtitlesApiKey,
    search,
    downloadAsync,
    reset,
  } = useRemoteSubtitles({
    itemId: item.Id || "",
    item,
    mediaSourceId,
  });

  useEffect(() => {
    if (!visible) {
      setDownloadingId(null);
      setApplyError(null);
      return;
    }
    if (!item.Id) return;
    search({ language: selectedLang });
  }, [visible, item.Id, selectedLang, search]);

  useEffect(() => {
    if (wasVisibleRef.current && !visible) {
      reset();
    }
    wasVisibleRef.current = visible;
  }, [visible, reset]);

  const handleDownload = async (result: SubtitleSearchResult) => {
    if (isDownloading) return;
    setDownloadingId(result.id);
    setApplyError(null);
    try {
      const downloaded = await downloadAsync(result);
      await onSubtitleDownloaded(downloaded);
      onClose();
    } catch {
      setApplyError(t("player.subtitle_apply_failed"));
    } finally {
      setDownloadingId(null);
    }
  };

  const errorText =
    applyError ??
    (searchError
      ? subtitleSearchErrorMessage(searchError, hasOpenSubtitlesApiKey, t) ||
        t("player.search_failed")
      : null);

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType='fade'
      supportedOrientations={[
        "portrait",
        "landscape",
        "landscape-left",
        "landscape-right",
      ]}
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={styles.card}
          onPress={(event) => event.stopPropagation()}
        >
          <View style={styles.header}>
            <Text style={styles.title}>{t("player.search_subtitles")}</Text>
            <Pressable
              onPress={onClose}
              style={styles.closeButton}
              accessibilityRole='button'
              accessibilityLabel={t("common.close")}
            >
              <Ionicons
                name='close'
                size={20}
                color={PLAYER_THEME.TEXT_PRIMARY}
              />
            </Pressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.langRow}
          >
            {COMMON_SUBTITLE_LANGUAGES.map((lang) => {
              const active = lang.code === selectedLang;
              return (
                <Pressable
                  key={lang.code}
                  onPress={() => setSelectedLang(lang.code)}
                  style={[styles.langChip, active && styles.langChipActive]}
                >
                  <Text
                    style={[
                      styles.langChipText,
                      active && styles.langChipTextActive,
                    ]}
                  >
                    {lang.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {isSearching ? (
            <View style={styles.centerBox}>
              <ActivityIndicator color={PLAYER_THEME.TEXT_PRIMARY} />
            </View>
          ) : errorText ? (
            <View style={styles.centerBox}>
              <Text style={styles.statusText}>{errorText}</Text>
            </View>
          ) : !searchResults || searchResults.length === 0 ? (
            <View style={styles.centerBox}>
              <Text style={styles.statusText}>
                {t("player.no_subtitles_found")}
              </Text>
            </View>
          ) : (
            <FlatList
              data={searchResults}
              keyExtractor={(entry) => `${entry.source}-${entry.id}`}
              style={styles.list}
              renderItem={({ item: entry }) => {
                const busy = downloadingId === entry.id;
                return (
                  <Pressable
                    onPress={() => void handleDownload(entry)}
                    disabled={isDownloading}
                    style={({ pressed }) => [
                      styles.resultRow,
                      pressed && styles.resultRowPressed,
                    ]}
                  >
                    <View style={styles.resultCopy}>
                      <Text style={styles.resultName} numberOfLines={2}>
                        {entry.name}
                      </Text>
                      <Text style={styles.resultMeta} numberOfLines={1}>
                        {[
                          entry.format?.toUpperCase(),
                          entry.providerName,
                          entry.isHashMatch ? "Hash" : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </Text>
                    </View>
                    {busy ? (
                      <ActivityIndicator
                        size='small'
                        color={PLAYER_THEME.TEXT_PRIMARY}
                      />
                    ) : (
                      <Ionicons
                        name='download-outline'
                        size={18}
                        color={PLAYER_THEME.TEXT_PRIMARY}
                      />
                    )}
                  </Pressable>
                );
              }}
            />
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.56)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 460,
    maxHeight: "82%",
    borderRadius: 18,
    backgroundColor: "rgba(18, 19, 24, 0.96)",
    borderWidth: 0.5,
    borderColor: PLAYER_THEME.BORDER,
    padding: 16,
    gap: 12,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 16,
    fontWeight: "600",
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.08)",
  },
  langRow: {
    gap: 6,
    paddingVertical: 2,
  },
  langChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
  },
  langChipActive: {
    backgroundColor: "#FFFFFF",
  },
  langChipText: {
    color: PLAYER_THEME.TEXT_SECONDARY,
    fontSize: 12,
    fontWeight: "500",
  },
  langChipTextActive: {
    color: "#101114",
    fontWeight: "600",
  },
  centerBox: {
    minHeight: 140,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  statusText: {
    color: PLAYER_THEME.TEXT_SECONDARY,
    fontSize: 13,
    textAlign: "center",
  },
  list: {
    maxHeight: 280,
  },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  resultRowPressed: {
    backgroundColor: "rgba(255, 255, 255, 0.1)",
  },
  resultCopy: {
    flex: 1,
    gap: 2,
  },
  resultName: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 13,
    fontWeight: "500",
  },
  resultMeta: {
    color: PLAYER_THEME.TEXT_MUTED,
    fontSize: 11,
  },
});
