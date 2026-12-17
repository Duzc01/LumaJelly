import { Ionicons } from "@expo/vector-icons";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client";
import { Image } from "expo-image";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { HillsTheme } from "@/constants/Colors";
import { AwardsBadge } from "../AwardsBadge";
import { Text } from "../common/Text";
import { ItemCredits } from "../item/ItemCredits";
import { OverviewText } from "../OverviewText";
import { ItemActions } from "./SeriesActions";

interface Props {
  item: BaseItemDto;
  actionSlot?: React.ReactNode;
}

export const SeriesHeader = ({ item, actionSlot }: Props) => {
  const startYear = useMemo(() => {
    if (item?.StartDate) {
      return new Date(item.StartDate)
        .toLocaleDateString("sv-SE", {
          calendar: "gregory",
          year: "numeric",
        })
        .toString()
        .trim();
    }
    return item.ProductionYear?.toString().trim();
  }, [item]);

  const endYear = useMemo(() => {
    if (item.EndDate) {
      return new Date(item.EndDate)
        .toLocaleDateString("sv-SE", {
          calendar: "gregory",
          year: "numeric",
        })
        .toString()
        .trim();
    }
    return "";
  }, [item]);

  const yearString = useMemo(() => {
    if (startYear && endYear) {
      if (startYear === endYear) return startYear;
      return `${startYear} - ${endYear}`;
    }
    if (startYear) {
      return startYear;
    }
    if (endYear) {
      return endYear;
    }
    return "";
  }, [startYear, endYear]);

  const genres = item.Genres?.filter(Boolean) ?? [];

  return (
    <View style={styles.container}>
      <View style={styles.titleRow}>
        <Text selectable style={styles.title} numberOfLines={2}>
          {item?.Name}
        </Text>
        <ItemActions item={item} />
      </View>

      <View style={styles.metaRow}>
        {item.CommunityRating != null && (
          <View style={styles.ratingChip}>
            <Ionicons name='star' size={13} color={HillsTheme.ratingStar} />
            <Text style={styles.ratingText}>
              {item.CommunityRating.toFixed(1)}
            </Text>
          </View>
        )}
        {item.CriticRating != null && (
          <View style={styles.ratingChip}>
            <Image
              source={
                item.CriticRating < 60
                  ? require("@/assets/images/rt_rotten.svg")
                  : require("@/assets/images/rt_fresh.svg")
              }
              style={{ width: 13, height: 13 }}
            />
            <Text style={styles.metaText}>{item.CriticRating}%</Text>
          </View>
        )}
        {Boolean(yearString) && (
          <Text style={styles.metaText}>{yearString}</Text>
        )}
        {item.OfficialRating && (
          <View style={styles.ratingBox}>
            <Text style={styles.ratingBoxText}>{item.OfficialRating}</Text>
          </View>
        )}
        <AwardsBadge item={item} />
      </View>

      {genres.length > 0 && (
        <Text style={styles.genresText} numberOfLines={2}>
          {genres.join(", ")}
        </Text>
      )}

      {actionSlot ? <View style={styles.actionWrap}>{actionSlot}</View> : null}

      <OverviewText
        text={item?.Overview}
        characterLimit={140}
        showHeading={false}
        style={styles.overview}
      />
      <ItemCredits people={item.People} style={styles.credits} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 14,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  title: {
    flex: 1,
    color: HillsTheme.textPrimary,
    fontSize: 26,
    fontWeight: "700",
    letterSpacing: -0.35,
    lineHeight: 32,
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
    marginTop: 8,
  },
  ratingChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  ratingText: {
    color: HillsTheme.textPrimary,
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  metaText: {
    color: HillsTheme.textSecondary,
    fontSize: 13,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  ratingBox: {
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.28)",
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  ratingBoxText: {
    color: HillsTheme.textSecondary,
    fontSize: 11,
    fontWeight: "600",
  },
  genresText: {
    color: HillsTheme.textSecondary,
    fontSize: 13,
    fontWeight: "500",
    marginTop: 6,
    textDecorationLine: "underline",
  },
  actionWrap: {
    marginTop: 16,
  },
  overview: {
    marginTop: 14,
  },
  credits: {
    marginTop: 12,
  },
});
