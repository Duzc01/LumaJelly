import { Ionicons } from "@expo/vector-icons";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "@/components/common/Text";
import { HillsTheme } from "@/constants/Colors";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";

const GRID_COLUMNS = 5;
const GRID_GAP = 10;
const SHEET_HORIZONTAL_PADDING = 18;
const CELL_HEIGHT = 46;

type EpisodeCell = {
  id: string;
  episode: BaseItemDto;
  numberLabel: string;
  played: boolean;
  inProgress: boolean;
  unavailable: boolean;
};

export type EpisodeGridSheetProps = {
  visible: boolean;
  onClose: () => void;
  seasonTitle?: string | null;
  episodes: BaseItemDto[];
  selectedEpisodeId?: string | null;
  isUnavailable?: (episode: BaseItemDto) => boolean;
  onSelectEpisode: (episode: BaseItemDto) => void;
};

const formatEpisodeNumber = (episode: BaseItemDto, index: number): string => {
  if (
    typeof episode.IndexNumber === "number" &&
    Number.isFinite(episode.IndexNumber)
  ) {
    return String(episode.IndexNumber);
  }
  return String(index + 1);
};

export const EpisodeGridSheet: React.FC<EpisodeGridSheetProps> = ({
  visible,
  onClose,
  seasonTitle,
  episodes,
  selectedEpisodeId,
  isUnavailable,
  onSelectEpisode,
}) => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  const cellWidth = useMemo(() => {
    const availableWidth =
      windowWidth -
      SHEET_HORIZONTAL_PADDING * 2 -
      GRID_GAP * (GRID_COLUMNS - 1);
    return Math.max(44, Math.floor(availableWidth / GRID_COLUMNS));
  }, [windowWidth]);

  const cells = useMemo<EpisodeCell[]>(
    () =>
      episodes.map((episode, index) => {
        const played = Boolean(episode.UserData?.Played);
        const progressTicks = episode.UserData?.PlaybackPositionTicks ?? 0;
        return {
          id: episode.Id ?? `ep-${index}`,
          episode,
          numberLabel: formatEpisodeNumber(episode, index),
          played,
          inProgress: !played && progressTicks > 0,
          unavailable: Boolean(isUnavailable?.(episode)),
        };
      }),
    [episodes, isUnavailable],
  );

  const handlePressCell = useCallback(
    (episode: BaseItemDto) => {
      onSelectEpisode(episode);
      onClose();
    },
    [onClose, onSelectEpisode],
  );

  const renderCell = useCallback(
    ({ item: cell }: { item: EpisodeCell }) => {
      const isSelected = Boolean(
        selectedEpisodeId && cell.episode.Id === selectedEpisodeId,
      );
      return (
        <Pressable
          testID={`episode-grid-cell-${cell.id}`}
          accessibilityRole='button'
          accessibilityLabel={t("item_card.episode_number", {
            episode_number: cell.numberLabel,
          })}
          accessibilityState={{ selected: isSelected }}
          onPress={() => handlePressCell(cell.episode)}
          style={({ pressed }) => [
            styles.cell,
            { width: cellWidth },
            isSelected && styles.cellSelected,
            cell.unavailable && !isSelected && styles.cellUnavailable,
            pressed && styles.cellPressed,
          ]}
        >
          <Text
            numberOfLines={1}
            style={[
              styles.cellText,
              cell.played && !isSelected && styles.cellTextPlayed,
              isSelected && styles.cellTextSelected,
            ]}
          >
            {cell.numberLabel}
          </Text>
          {cell.inProgress && !isSelected ? (
            <View style={styles.inProgressDot} />
          ) : null}
          {cell.played && !isSelected ? (
            <View style={styles.playedMark}>
              <Ionicons
                name='checkmark'
                size={10}
                color={HillsTheme.textMuted}
              />
            </View>
          ) : null}
        </Pressable>
      );
    },
    [cellWidth, handlePressCell, selectedEpisodeId, t],
  );

  if (!visible) return null;

  return (
    <Modal
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      visible={visible}
      animationType='slide'
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          testID='episode-grid-sheet-backdrop'
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel={t("common.close")}
        />
        <View
          testID='episode-grid-sheet'
          style={[
            styles.sheet,
            {
              maxHeight: Math.round(windowHeight * 0.68),
              paddingBottom: Math.max(insets.bottom, 16) + 10,
            },
          ]}
        >
          <View style={styles.handleBar} />
          <View style={styles.header}>
            <View style={styles.headerTitleWrap}>
              <Text numberOfLines={1} style={styles.title}>
                {seasonTitle || t("item_card.select_episode")}
              </Text>
              <Text style={styles.countBadge}>
                {t("item_card.episode_count", { count: cells.length })}
              </Text>
            </View>
            <Pressable
              testID='episode-grid-sheet-close'
              onPress={onClose}
              accessibilityRole='button'
              accessibilityLabel={t("common.close")}
              hitSlop={8}
              style={({ pressed }) => [
                styles.closeButton,
                pressed && styles.cellPressed,
              ]}
            >
              <Ionicons
                name='close'
                size={18}
                color={HillsTheme.textSecondary}
              />
            </Pressable>
          </View>
          <FlatList
            testID='episode-grid-list'
            data={cells}
            keyExtractor={(cell) => cell.id}
            numColumns={GRID_COLUMNS}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.gridContent}
            columnWrapperStyle={styles.gridRow}
            renderItem={renderCell}
          />
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.58)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: HillsTheme.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: HillsTheme.border,
    paddingTop: 10,
  },
  handleBar: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255, 255, 255, 0.22)",
    marginBottom: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SHEET_HORIZONTAL_PADDING,
    paddingBottom: 14,
    gap: 12,
  },
  headerTitleWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
  },
  title: {
    color: HillsTheme.textPrimary,
    fontSize: 17,
    fontWeight: "700",
    flexShrink: 1,
  },
  countBadge: {
    color: HillsTheme.textSecondary,
    fontSize: 12,
    fontWeight: "500",
  },
  closeButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  gridContent: {
    paddingHorizontal: SHEET_HORIZONTAL_PADDING,
    paddingTop: 2,
    paddingBottom: 6,
    gap: GRID_GAP,
  },
  gridRow: {
    gap: GRID_GAP,
  },
  cell: {
    height: CELL_HEIGHT,
    borderRadius: 12,
    backgroundColor: HillsTheme.surfaceElevated,
    borderWidth: 1,
    borderColor: HillsTheme.border,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  cellSelected: {
    backgroundColor: HillsTheme.accent,
    borderColor: HillsTheme.accent,
  },
  cellUnavailable: {
    opacity: 0.45,
  },
  cellPressed: {
    opacity: 0.72,
  },
  cellText: {
    color: HillsTheme.textPrimary,
    fontSize: 15,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  cellTextPlayed: {
    color: HillsTheme.textSecondary,
  },
  cellTextSelected: {
    color: HillsTheme.accentForeground,
    fontWeight: "700",
  },
  inProgressDot: {
    position: "absolute",
    bottom: 5,
    width: 14,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: HillsTheme.accent,
  },
  playedMark: {
    position: "absolute",
    top: 4,
    right: 5,
  },
});
