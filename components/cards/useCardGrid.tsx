import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { useCallback, useMemo } from "react";
import { useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { Card } from "./Card";
import {
  CARD_BELOW_TEXT_HEIGHT,
  CARD_LAYOUTS,
  type CardData,
  type CardKind,
} from "./CardData";
import { useItemCardBehavior } from "./useItemCardBehavior";

type Options = {
  items: BaseItemDto[];
  /** Cards per row, as the screen's own breakpoints decide. */
  columns: number;
  kind?: CardKind;
  textPlacement?: "over" | "below";
  /** Show a TV child's series name before its own name. */
  showParentTitle?: boolean;
  /** Replaces the default navigation. */
  onPressItem?: (item: BaseItemDto) => void;
  /** Replaces the long-press action sheet. */
  onLongPressItem?: (item: BaseItemDto) => void;
  enableActionSheet?: boolean;
};

/**
 * The grid counterpart to `CardRow` — the same cards, laid out in columns.
 *
 * It hands back the pieces a list needs rather than a list of its own, so a
 * screen keeps its header, filters, paging and empty state and only borrows
 * the cells. Card width comes from the column count, since a grid fills the
 * screen where a row's cards are a fixed size.
 */
export function useCardGrid({
  items,
  columns,
  kind = "portrait",
  textPlacement = "below",
  showParentTitle = false,
  onPressItem,
  onLongPressItem,
  enableActionSheet,
}: Options) {
  const { width: windowWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const layout = CARD_LAYOUTS[kind];
  const cardWidth = useMemo(() => {
    const safeColumns = Math.max(columns, 1);
    const available =
      windowWidth -
      insets.left -
      insets.right -
      layout.contentInset * 2 -
      layout.spacing * (safeColumns - 1);
    return Math.floor(available / safeColumns);
  }, [windowWidth, insets.left, insets.right, columns, layout]);

  // The artwork is requested for the column width, not the kind's row width.
  const { cards, handlePress, handleLongPress, actionSheet } =
    useItemCardBehavior({
      items,
      kind,
      cardWidth,
      showParentTitle,
      onPressItem,
      onLongPressItem,
      enableActionSheet,
    });

  // A library can mix poster art with square album art, and a grid row is as
  // tall as its tallest cell — so without a common height the short cards
  // leave ragged gaps. Reserve the tallest card's height (plus below-artwork
  // text space) for every cell and let shorter ones sit at the top of it.
  const cellHeight = useMemo(() => {
    const belowTextHeight =
      textPlacement === "below" ? CARD_BELOW_TEXT_HEIGHT : 0;
    if (cards.length === 0) {
      return cardWidth / layout.aspectRatio + belowTextHeight;
    }
    // A smaller ratio is a taller card.
    const tallest = cards.reduce(
      (min, card) => Math.min(min, card.aspectRatio ?? layout.aspectRatio),
      Number.POSITIVE_INFINITY,
    );
    return cardWidth / tallest + belowTextHeight;
  }, [cards, cardWidth, layout.aspectRatio, textPlacement]);

  // A column is wider than the card it holds, so each card is nudged within
  // its column to land on the row inset and keep even gutters. Doing it here
  // rather than padding the list keeps a header spanning the full width.
  const columnOffset = useCallback(
    (index: number) => {
      const safeColumns = Math.max(columns, 1);
      const column = index % safeColumns;
      return (
        layout.contentInset +
        (column * (layout.spacing - layout.contentInset * 2)) / safeColumns
      );
    },
    [columns, layout],
  );

  const renderItem = useCallback(
    ({ item, index }: { item: CardData; index: number }) => (
      <View
        style={{
          width: "100%",
          height: cellHeight,
          paddingLeft: columnOffset(index),
        }}
      >
        <Card
          card={item}
          kind={kind}
          width={cardWidth}
          textPlacement={textPlacement}
          onPress={handlePress}
          onLongPress={handleLongPress}
        />
      </View>
    ),
    [
      cardWidth,
      cellHeight,
      columnOffset,
      kind,
      textPlacement,
      handlePress,
      handleLongPress,
    ],
  );

  const keyExtractor = useCallback((card: CardData) => card.id, []);

  return {
    /** Feed the list these instead of the raw items. */
    data: cards,
    renderItem,
    keyExtractor,
    /** Vertical gap between rows. */
    rowGap:
      textPlacement === "below" ? Math.max(layout.spacing, 14) : layout.spacing,
    /** Mount alongside the list; renders nothing until a long press. */
    actionSheet,
  };
}
