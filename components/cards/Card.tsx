import { LinearGradient } from "expo-linear-gradient";
import isEqual from "lodash/isEqual";
import { memo, useCallback } from "react";
import { TouchableOpacity, View } from "react-native";
import { Text } from "@/components/common/Text";
import { HillsTheme } from "@/constants/Colors";
import { CardArtwork } from "./CardArtwork";
import {
  CARD_LAYOUTS,
  type CardData,
  type CardKind,
  type CardSlots,
} from "./CardData";

type CardProps = {
  card: CardData;
  kind: CardKind;
  /** Overrides the kind's card width — a grid sizes cards by its columns. */
  width?: number;
  /**
   * Where the title goes. Defaults to `"below"` (Hills style: clean rounded
   * artwork with title and subtitle stacked cleanly underneath). `"over"`
   * places the text on a frosted bottom gradient over the artwork.
   */
  textPlacement?: "over" | "below";
  slots?: Pick<CardSlots, "overlay" | "footer">;
  onPress: (id: string) => void;
  onLongPress?: (id: string) => void;
};

/**
 * A media card: rounded artwork with progress along its bottom edge and the
 * title and subtitle placed cleanly underneath (Hills style). Everything it
 * draws comes from `CardData` — see `buildItemCards`.
 */
const CardComponent: React.FC<CardProps> = ({
  card,
  kind,
  width,
  textPlacement = "below",
  slots,
  onPress,
  onLongPress,
}) => {
  const layout = CARD_LAYOUTS[kind];
  const cardWidth = width ?? layout.cardWidth;
  const height = cardWidth / (card.aspectRatio ?? layout.aspectRatio);
  const progress = Math.min(Math.max(card.progress ?? 0, 0), 1);
  const isOver = textPlacement === "over";

  const handlePress = useCallback(() => {
    onPress(card.id);
  }, [onPress, card.id]);

  const handleLongPress = useCallback(() => {
    onLongPress?.(card.id);
  }, [onLongPress, card.id]);

  const overProgressBar = isOver && progress > 0 && (
    <View
      style={{
        height: 3.5,
        borderRadius: 999,
        marginTop: 6,
        overflow: "hidden",
        backgroundColor: "rgba(255,255,255,0.2)",
      }}
    >
      <View
        style={{
          height: 3.5,
          borderRadius: 999,
          width: `${progress * 100}%`,
          backgroundColor: HillsTheme.accent,
        }}
      />
    </View>
  );

  return (
    <TouchableOpacity
      onPress={handlePress}
      onLongPress={onLongPress ? handleLongPress : undefined}
      style={{ width: cardWidth, opacity: card.dimmed ? 0.5 : 1 }}
    >
      <View>
        <CardArtwork
          card={card}
          width={cardWidth}
          height={height}
          cornerRadius={layout.cornerRadius}
          edgeProgress={!isOver}
          overlay={slots?.overlay?.(card)}
        />

        {isOver && (
          <>
            {/* Frosted band, faded in from nothing so the text stays readable. */}
            <LinearGradient
              colors={["transparent", "rgba(0,0,0,0.85)"]}
              pointerEvents='none'
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                height: height * layout.frostFraction,
                borderBottomLeftRadius: layout.cornerRadius,
                borderBottomRightRadius: layout.cornerRadius,
              }}
            />
            <View
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                paddingHorizontal: 10,
                paddingBottom: 9,
              }}
            >
              <Text
                numberOfLines={1}
                style={{ fontSize: 13, fontWeight: "600" }}
              >
                {card.title}
              </Text>
              {Boolean(card.subtitle) && (
                <Text
                  numberOfLines={1}
                  style={{ fontSize: 11, color: "rgba(255,255,255,0.7)" }}
                >
                  {card.subtitle}
                </Text>
              )}
              {overProgressBar}
            </View>
          </>
        )}
      </View>

      {!isOver && (
        <View style={{ paddingTop: 7, paddingHorizontal: 2 }}>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 13,
              lineHeight: 17,
              fontWeight: "600",
              color: HillsTheme.textPrimary,
            }}
          >
            {card.title}
          </Text>
          {Boolean(card.subtitle) && (
            <Text
              numberOfLines={1}
              style={{
                fontSize: 11.5,
                lineHeight: 15,
                marginTop: 2,
                color: HillsTheme.textSecondary,
              }}
            >
              {card.subtitle}
            </Text>
          )}
          {Boolean(card.detail) && (
            <Text
              numberOfLines={1}
              style={{
                fontSize: 11,
                lineHeight: 14,
                marginTop: 1,
                color: HillsTheme.textMuted,
              }}
            >
              {card.detail}
            </Text>
          )}
        </View>
      )}

      {slots?.footer?.(card)}
    </TouchableOpacity>
  );
};

export const Card = memo(CardComponent, isEqual);
