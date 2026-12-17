import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { Image } from "@/components/common/ServerImage";
import { Text } from "@/components/common/Text";
import { Colors, HillsTheme } from "@/constants/Colors";
import { POSTER_IMAGE_TRANSITION } from "@/constants/Values";
import type { CardData } from "./CardData";

/** What a card shows where its artwork goes: none, or one still loading. */
const ARTWORK_PLACEHOLDER_COLOR = HillsTheme.surface;

type Props = {
  card: CardData;
  width: number;
  height: number;
  cornerRadius: number;
  /**
   * Draws the progress bar along the artwork's bottom edge. A poster card
   * draws its own under the title instead, inside the frosted band.
   */
  edgeProgress?: boolean;
  /** Full-bleed layer over the artwork — a play glyph, a status icon. */
  overlay?: React.ReactNode;
};

/**
 * The artwork rectangle every card is built on: the image, the placeholder
 * when there is none, the corner badge, and whatever the screen layers on top.
 *
 * `imageUrl` may be a server URL or a `data:` URI — ServerImage resolves auth
 * headers by host, so a hostless source passes straight through.
 */
export const CardArtwork: React.FC<Props> = ({
  card,
  width,
  height,
  cornerRadius,
  edgeProgress = false,
  overlay,
}) => {
  const { t } = useTranslation();
  const progress = Math.min(Math.max(card.progress ?? 0, 0), 1);
  const unplayed = card.unplayedCount ?? 0;
  // A live program has no unplayed count to show, so LIVE takes the corner.
  const badgeLabel = card.live
    ? t("player.live")
    : (card.badgeLabel ??
      (unplayed > 0 ? (unplayed >= 1000 ? "1k+" : `${unplayed}`) : null));

  return (
    <View
      style={{
        width,
        height,
        borderRadius: cornerRadius,
        overflow: "hidden",
        borderWidth: 0.5,
        borderColor: "rgba(255,255,255,0.12)",
        // A reused cell drops the previous artwork, and the new one fades in
        // over this rather than over the screen behind the card.
        backgroundColor: ARTWORK_PLACEHOLDER_COLOR,
      }}
    >
      {card.imageUrl ? (
        <Image
          id={card.id}
          recyclingKey={card.id}
          transition={POSTER_IMAGE_TRANSITION}
          source={{ uri: card.imageUrl }}
          cachePolicy='memory-disk'
          contentFit='cover'
          style={{ width: "100%", height: "100%" }}
        />
      ) : (
        <View style={{ flex: 1, backgroundColor: ARTWORK_PLACEHOLDER_COLOR }} />
      )}

      {overlay}

      {edgeProgress && progress > 0 && (
        <View
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: 3.5,
            backgroundColor: "rgba(255,255,255,0.2)",
          }}
        >
          <View
            style={{
              height: 3.5,
              borderTopRightRadius: 999,
              borderBottomRightRadius: 999,
              width: `${progress * 100}%`,
              backgroundColor: HillsTheme.accent,
            }}
          />
        </View>
      )}

      {card.mediaBadges && card.mediaBadges.length > 0 && (
        <View
          pointerEvents='none'
          style={{
            position: "absolute",
            top: 6,
            left: 6,
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
          }}
        >
          {card.mediaBadges.map((badge) => (
            <View
              key={badge}
              style={{
                paddingHorizontal: 5,
                paddingVertical: 1.5,
                borderRadius: 5,
                backgroundColor: HillsTheme.badgeBg,
                borderWidth: 0.5,
                borderColor: "rgba(255, 255, 255, 0.16)",
              }}
            >
              <Text
                style={{
                  fontSize: 9.5,
                  fontWeight: "700",
                  letterSpacing: 0.3,
                  color: HillsTheme.textPrimary,
                }}
              >
                {badge}
              </Text>
            </View>
          ))}
        </View>
      )}

      {badgeLabel ? (
        <View
          style={{
            position: "absolute",
            top: 6,
            right: 6,
            minWidth: 20,
            height: 20,
            paddingHorizontal: 5,
            borderRadius: 10,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: card.live ? Colors.live : HillsTheme.accentSolid,
          }}
        >
          <Text style={{ fontSize: 11, fontWeight: "700" }}>{badgeLabel}</Text>
        </View>
      ) : card.watched ? (
        <View
          testID='card-watched-badge'
          style={{
            position: "absolute",
            top: 6,
            right: 6,
            width: 20,
            height: 20,
            borderRadius: 10,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: HillsTheme.accentSolid,
          }}
        >
          <Ionicons name='checkmark' size={12} color='#FFFFFF' />
        </View>
      ) : (
        card.unwatched && (
          <View
            style={{
              position: "absolute",
              top: 8,
              right: 8,
              width: 9,
              height: 9,
              borderRadius: 4.5,
              backgroundColor: HillsTheme.accent,
            }}
          />
        )
      )}
    </View>
  );
};
