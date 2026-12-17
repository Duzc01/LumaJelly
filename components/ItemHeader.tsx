import { Ionicons } from "@expo/vector-icons";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { Image } from "expo-image";
import type React from "react";
import { StyleSheet, View, type ViewProps } from "react-native";
import { HillsTheme } from "@/constants/Colors";
import { AwardsBadge } from "./AwardsBadge";
import { Text } from "./common/Text";
import { EpisodeTitleHeader } from "./series/EpisodeTitleHeader";
import { ItemActions } from "./series/SeriesActions";

interface Props extends ViewProps {
  item?: BaseItemDto | null;
}

const formatRuntimeCompact = (ticks?: number | null): string | null => {
  if (!ticks || ticks <= 0) return null;
  const totalSec = Math.floor(ticks / 10_000_000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  const seconds = totalSec % 60;
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
};

export const ItemHeader: React.FC<Props> = ({ item, ...props }) => {
  if (!item)
    return (
      <View
        className='flex flex-col space-y-1.5 w-full items-start h-32'
        {...props}
      >
        <View className='w-1/3 h-6 bg-neutral-900 rounded' />
        <View className='w-2/3 h-8 bg-neutral-900 rounded' />
        <View className='w-2/3 h-4 bg-neutral-900 rounded' />
        <View className='w-1/4 h-4 bg-neutral-900 rounded' />
      </View>
    );

  const runtimeText = formatRuntimeCompact(item.RunTimeTicks);
  const releaseDate = item.PremiereDate
    ? item.PremiereDate.slice(0, 10).replace(/-/g, "/")
    : item.ProductionYear
      ? String(item.ProductionYear)
      : null;
  const genres = item.Genres?.filter(Boolean) ?? [];

  return (
    <View className='flex flex-col' {...props}>
      <View className='flex flex-row items-start justify-between gap-3'>
        <View className='flex-1'>
          {item.Type === "Episode" ? (
            <EpisodeTitleHeader item={item} />
          ) : (
            <Text selectable style={styles.title} numberOfLines={2}>
              {item.Name}
            </Text>
          )}
        </View>
        <ItemActions item={item} />
      </View>

      {/* Hills-style compact metadata row: ★ 6.4  2008/04/09  10m 34s  [G] */}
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
        {releaseDate && <Text style={styles.metaText}>{releaseDate}</Text>}
        {runtimeText && <Text style={styles.metaText}>{runtimeText}</Text>}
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
    </View>
  );
};

const styles = StyleSheet.create({
  title: {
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
});
