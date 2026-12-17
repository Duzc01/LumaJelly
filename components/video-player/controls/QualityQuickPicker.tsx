import { MaterialIcons } from "@expo/vector-icons";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client";
import { useLocalSearchParams } from "expo-router";
import { type FC, useCallback, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Platform, StyleSheet, View } from "react-native";
import useRouter from "@/hooks/useAppRouter";
import { useOfflineMode } from "@/providers/OfflineModeProvider";
import { useSettings } from "@/utils/atoms/settings";
import { playerQualityOptions } from "@/utils/bitrate";
import { subtitleDelayQuery } from "@/utils/directPlayer/subtitleDelayParam";
import { ICON_SIZES, PLAYER_PILL, PLAYER_THEME } from "./constants";
import { usePlayerContext } from "./contexts/PlayerContext";
import { useVideoContext } from "./contexts/VideoContext";
import { type PlayerPopoverItem, PlayerPopoverMenu } from "./PlayerPopoverMenu";

interface QualityQuickPickerProps {
  item: BaseItemDto;
  subtitleDelay?: number;
}

export const QualityQuickPicker: FC<QualityQuickPickerProps> = ({
  item,
  subtitleDelay = 0,
}) => {
  const { t } = useTranslation();
  const router = useRouter();
  const isOffline = useOfflineMode();
  const { settings } = useSettings();
  const { mediaSource } = usePlayerContext();
  const { getSubtitleDelay } = useVideoContext();
  const { subtitleIndex, audioIndex, bitrateValue, playbackPosition } =
    useLocalSearchParams<{
      audioIndex: string;
      subtitleIndex: string;
      bitrateValue: string;
      playbackPosition: string;
    }>();

  const playbackPositionRef = useRef(playbackPosition);
  playbackPositionRef.current = playbackPosition;
  const itemIdRef = useRef(item.Id);
  const mediaSourceIdRef = useRef(mediaSource?.Id);
  itemIdRef.current = item.Id;
  mediaSourceIdRef.current = mediaSource?.Id;

  const changeBitrate = useCallback(
    (bitrate: string) => {
      const queryParams = new URLSearchParams({
        itemId: itemIdRef.current ?? "",
        audioIndex: audioIndex?.toString() ?? "",
        subtitleIndex: subtitleIndex?.toString() ?? "",
        mediaSourceId: mediaSourceIdRef.current ?? "",
        bitrateValue: bitrate.toString(),
        playbackPosition: playbackPositionRef.current ?? "",
        ...subtitleDelayQuery(getSubtitleDelay?.() ?? subtitleDelay),
      }).toString();
      router.replace(`player/direct-player?${queryParams}` as any);
    },
    [audioIndex, subtitleIndex, getSubtitleDelay, subtitleDelay, router],
  );

  const qualityItems = useMemo<PlayerPopoverItem[]>(() => {
    if (isOffline) return [];
    return playerQualityOptions(
      t,
      bitrateValue,
      settings.defaultBitrate,
      item,
    ).map((option) => ({
      type: "action" as const,
      id: `quality-${option.value}`,
      label: option.label,
      selected: option.selected,
      onPress: () => changeBitrate(option.value),
    }));
  }, [
    isOffline,
    t,
    bitrateValue,
    settings.defaultBitrate,
    item,
    changeBitrate,
  ]);

  if (Platform.isTV || isOffline || qualityItems.length === 0) return null;

  return (
    <PlayerPopoverMenu
      title={t("player.menu.quality")}
      items={qualityItems}
      placement='bottom-end'
      size='standard'
      accessibilityLabel={t("player.menu.quality")}
      testID='header-quality-picker'
      trigger={
        <View style={styles.button}>
          <MaterialIcons
            name='high-quality'
            size={ICON_SIZES.HEADER + 1}
            color={PLAYER_THEME.TEXT_PRIMARY}
          />
        </View>
      }
    />
  );
};

const styles = StyleSheet.create({
  button: {
    width: PLAYER_PILL.BUTTON_SIZE,
    height: PLAYER_PILL.BUTTON_SIZE,
    borderRadius: PLAYER_PILL.BUTTON_RADIUS,
    alignItems: "center",
    justifyContent: "center",
  },
});
