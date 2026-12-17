import { View } from "react-native";
import {
  CARD_BELOW_TEXT_HEIGHT,
  CARD_LAYOUTS,
  type CardKind,
} from "./CardData";

/** Placeholder cards shown while a row loads, sized like the real ones. */
export const CardRowSkeleton: React.FC<{
  kind: CardKind;
  count?: number;
  textPlacement?: "over" | "below";
}> = ({ kind, count = 3, textPlacement = "below" }) => {
  const layout = CARD_LAYOUTS[kind];
  const showBelowLines = textPlacement === "below";

  return (
    <View
      style={{
        flexDirection: "row",
        gap: layout.spacing,
        paddingHorizontal: layout.contentInset,
        paddingVertical: layout.verticalPadding,
      }}
    >
      {Array.from({ length: count }, (_, i) => i).map((i) => (
        <View key={i} style={{ width: layout.cardWidth }}>
          <View
            style={{
              width: layout.cardWidth,
              height: layout.cardWidth / layout.aspectRatio,
              borderRadius: layout.cornerRadius,
              backgroundColor: "#171717",
            }}
          />
          {showBelowLines && (
            <View
              style={{
                height: CARD_BELOW_TEXT_HEIGHT,
                paddingTop: 7,
                paddingHorizontal: 2,
              }}
            >
              <View
                style={{
                  width: "78%",
                  height: 12,
                  borderRadius: 4,
                  backgroundColor: "#171717",
                }}
              />
              <View
                style={{
                  width: "48%",
                  height: 10,
                  marginTop: 5,
                  borderRadius: 4,
                  backgroundColor: "#171717",
                }}
              />
            </View>
          )}
        </View>
      ))}
    </View>
  );
};
