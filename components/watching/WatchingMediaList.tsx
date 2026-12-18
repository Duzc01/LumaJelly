import { Ionicons } from "@expo/vector-icons";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { type RefObject, useCallback, useMemo, useState } from "react";
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Card } from "@/components/cards/Card";
import { buildItemCards, type CardData } from "@/components/cards/CardData";
import { ItemActionSheetHost } from "@/components/common/ItemActionSheetHost";
import { Text } from "@/components/common/Text";
import { Loader } from "@/components/Loader";
import { DARK_REFRESH_CONTROL_PROPS, HillsTheme } from "@/constants/Colors";
import { useSettings } from "@/utils/atoms/settings";
import type { FederatedItem } from "@/utils/multiServer";

interface Props {
  testID?: string;
  listRef: RefObject<FlatList<CardData> | null>;
  entries: FederatedItem[];
  showServerBadge?: boolean;
  onPressEntry: (entry: FederatedItem) => void;
  isLoading: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  emptyIcon: React.ComponentProps<typeof Ionicons>["name"];
  emptyTitle: string;
  emptySubtitle: string;
  paddingTop: number;
  paddingBottom: number;
  paddingLeft: number;
  paddingRight: number;
}

const HORIZONTAL_PADDING = 16;
const COLUMN_GAP = 10;
const ROW_GAP = 14;
const WIDE_THREE_COLUMN_MIN_WIDTH = 900;

export const WatchingMediaList: React.FC<Props> = ({
  testID,
  listRef,
  entries,
  showServerBadge = false,
  onPressEntry,
  isLoading,
  refreshing,
  onRefresh,
  emptyIcon,
  emptyTitle,
  emptySubtitle,
  paddingTop,
  paddingBottom,
  paddingLeft,
  paddingRight,
}) => {
  const { width: windowWidth } = useWindowDimensions();
  const { settings } = useSettings();
  const [actionSheetItem, setActionSheetItem] = useState<BaseItemDto | null>(
    null,
  );
  const numColumns = windowWidth >= WIDE_THREE_COLUMN_MIN_WIDTH ? 3 : 2;
  const usableWidth = Math.max(
    240,
    windowWidth - paddingLeft - paddingRight - HORIZONTAL_PADDING * 2,
  );
  const cardWidth = (usableWidth - COLUMN_GAP * (numColumns - 1)) / numColumns;

  const { cards, entryById } = useMemo(() => {
    const nextCards: CardData[] = [];
    const map = new Map<string, FederatedItem>();
    for (const entry of entries) {
      const [card] = buildItemCards([entry.item], {
        api: entry.server.api,
        kind: "wide",
        cardWidth,
        useEpisodePoster: settings?.useEpisodeImagesForNextUp,
      });
      if (!card) continue;
      nextCards.push({ ...card, id: entry.compositeId });
      map.set(entry.compositeId, entry);
    }
    return { cards: nextCards, entryById: map };
  }, [cardWidth, entries, settings?.useEpisodeImagesForNextUp]);

  const handlePress = useCallback(
    (id: string) => {
      const entry = entryById.get(id);
      if (!entry) return;
      onPressEntry(entry);
    },
    [entryById, onPressEntry],
  );

  const handleLongPress = useCallback(
    (id: string) => {
      const entry = entryById.get(id);
      if (!entry?.server.isCurrent) return;
      setActionSheetItem(entry.item);
    },
    [entryById],
  );

  const cardSlots = useMemo(() => {
    if (!showServerBadge) return undefined;
    return {
      overlay: (card: CardData) => {
        const entry = entryById.get(card.id);
        if (!entry) return null;
        const topOffset =
          card.mediaBadges && card.mediaBadges.length > 0 ? 26 : 6;
        return (
          <View
            pointerEvents='none'
            testID={`watching-server-badge-${card.id}`}
            style={[styles.serverBadge, { top: topOffset }]}
          >
            <Ionicons
              name='server-outline'
              size={9.5}
              color={HillsTheme.textPrimary}
            />
            <Text style={styles.serverBadgeText} numberOfLines={1}>
              {entry.server.serverName}
            </Text>
          </View>
        );
      },
    };
  }, [entryById, showServerBadge]);

  const closeActionSheet = useCallback(() => setActionSheetItem(null), []);

  if (isLoading && entries.length === 0) {
    return (
      <View style={[styles.centerState, { paddingTop, paddingBottom }]}>
        <Loader />
      </View>
    );
  }

  return (
    <>
      <FlatList
        ref={listRef}
        testID={testID}
        key={`watching-cols-${numColumns}`}
        data={cards}
        numColumns={numColumns}
        keyExtractor={(card) => card.id}
        contentInsetAdjustmentBehavior='never'
        refreshControl={
          <RefreshControl
            {...DARK_REFRESH_CONTROL_PROPS}
            refreshing={refreshing}
            onRefresh={onRefresh}
            progressViewOffset={paddingTop}
          />
        }
        columnWrapperStyle={{ gap: COLUMN_GAP, marginBottom: ROW_GAP }}
        contentContainerStyle={{
          paddingTop,
          paddingBottom,
          paddingLeft: paddingLeft + HORIZONTAL_PADDING,
          paddingRight: paddingRight + HORIZONTAL_PADDING,
          flexGrow: cards.length === 0 ? 1 : undefined,
        }}
        renderItem={({ item }) => (
          <Card
            card={item}
            kind='wide'
            width={cardWidth}
            slots={cardSlots}
            onPress={handlePress}
            onLongPress={handleLongPress}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <View style={styles.emptyIconWrap}>
              <Ionicons name={emptyIcon} size={28} color={HillsTheme.accent} />
            </View>
            <Text style={styles.emptyTitle}>{emptyTitle}</Text>
            <Text style={styles.emptySubtitle}>{emptySubtitle}</Text>
          </View>
        }
      />
      {actionSheetItem ? (
        <ItemActionSheetHost
          key={actionSheetItem.Id}
          item={actionSheetItem}
          onClose={closeActionSheet}
        />
      ) : null}
    </>
  );
};

const styles = StyleSheet.create({
  serverBadge: {
    position: "absolute",
    left: 6,
    maxWidth: "74%",
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: "rgba(16, 17, 20, 0.78)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255, 255, 255, 0.18)",
  },
  serverBadgeText: {
    fontSize: 9.5,
    fontWeight: "600",
    color: HillsTheme.textPrimary,
    flexShrink: 1,
  },
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    paddingVertical: 48,
  },
  emptyIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: HillsTheme.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: HillsTheme.border,
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "600",
    color: HillsTheme.textPrimary,
    textAlign: "center",
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 14,
    color: HillsTheme.textSecondary,
    textAlign: "center",
    lineHeight: 20,
  },
});
