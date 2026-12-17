import { Ionicons } from "@expo/vector-icons";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import type { RefObject } from "react";
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Card } from "@/components/cards/Card";
import type { CardData } from "@/components/cards/CardData";
import { useItemCardBehavior } from "@/components/cards/useItemCardBehavior";
import { Text } from "@/components/common/Text";
import { Loader } from "@/components/Loader";
import { HillsTheme } from "@/constants/Colors";
import { useSettings } from "@/utils/atoms/settings";

interface Props {
  testID?: string;
  listRef: RefObject<FlatList<CardData> | null>;
  items: BaseItemDto[];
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
const ROW_GAP = 12;
const WIDE_THREE_COLUMN_MIN_WIDTH = 900;

export const WatchingMediaList: React.FC<Props> = ({
  testID,
  listRef,
  items,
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
  const numColumns = windowWidth >= WIDE_THREE_COLUMN_MIN_WIDTH ? 3 : 2;
  const usableWidth = Math.max(
    240,
    windowWidth - paddingLeft - paddingRight - HORIZONTAL_PADDING * 2,
  );
  const cardWidth = (usableWidth - COLUMN_GAP * (numColumns - 1)) / numColumns;

  const { cards, handlePress, handleLongPress, actionSheet } =
    useItemCardBehavior({
      items,
      kind: "wide",
      cardWidth,
      useEpisodePoster: settings?.useEpisodeImagesForNextUp,
      enableActionSheet: true,
    });

  if (isLoading && items.length === 0) {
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
      {actionSheet}
    </>
  );
};

const styles = StyleSheet.create({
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
