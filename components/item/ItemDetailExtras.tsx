import { Ionicons } from "@expo/vector-icons";
import type {
  BaseItemDto,
  MediaSourceInfo,
} from "@jellyfin/sdk/lib/generated-client/models";
import type React from "react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  Linking,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
  type ViewProps,
} from "react-native";
import { SectionHeader } from "@/components/common/SectionHeader";
import { Text } from "@/components/common/Text";
import { HillsTheme } from "@/constants/Colors";
import useRouter from "@/hooks/useAppRouter";
import { useOfflineMode } from "@/providers/OfflineModeProvider";
import { formatBitrate } from "@/utils/bitrate";
import { ItemGallerySection } from "./ItemGallerySection";

export interface ExternalLinkEntry {
  name: string;
  url: string;
  accentColor: string;
  iconName: React.ComponentProps<typeof Ionicons>["name"];
}

interface MediaInfoRow {
  key: string;
  label: string;
  value: string;
  selectable?: boolean;
}

function resolveBrandStyle(
  name: string,
  url: string,
): {
  accentColor: string;
  iconName: React.ComponentProps<typeof Ionicons>["name"];
} {
  const normalized = `${name} ${url}`.toLowerCase();
  if (normalized.includes("imdb")) {
    return { accentColor: "#F5C518", iconName: "film-outline" };
  }
  if (normalized.includes("themoviedb") || normalized.includes("tmdb")) {
    return { accentColor: "#01B4E4", iconName: "videocam-outline" };
  }
  if (normalized.includes("trakt")) {
    return { accentColor: "#ED1C24", iconName: "tv-outline" };
  }
  if (normalized.includes("thetvdb") || normalized.includes("tvdb")) {
    return { accentColor: "#6CD591", iconName: "albums-outline" };
  }
  if (normalized.includes("douban")) {
    return { accentColor: "#42BD56", iconName: "book-outline" };
  }
  return { accentColor: HillsTheme.textSecondary, iconName: "open-outline" };
}

export function buildExternalLinks(item: BaseItemDto): ExternalLinkEntry[] {
  const links: ExternalLinkEntry[] = [];
  const seenUrls = new Set<string>();

  const pushLink = (
    name: string | null | undefined,
    url: string | null | undefined,
  ) => {
    const cleanUrl = url?.trim();
    if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) return;
    const dedupeKey = cleanUrl.toLowerCase();
    if (seenUrls.has(dedupeKey)) return;
    seenUrls.add(dedupeKey);
    const label =
      name?.trim() ||
      cleanUrl.replace(/^https?:\/\/(www\.)?/i, "").split("/")[0] ||
      "Link";
    const brand = resolveBrandStyle(label, cleanUrl);
    links.push({
      name: label,
      url: cleanUrl,
      ...brand,
    });
  };

  for (const entry of item.ExternalUrls ?? []) {
    pushLink(entry.Name, entry.Url);
  }

  const providerIds = item.ProviderIds ?? {};
  const imdbId = providerIds.Imdb ?? providerIds.IMDB;
  if (imdbId && !links.some((l) => l.url.toLowerCase().includes("imdb.com"))) {
    pushLink("IMDb", `https://www.imdb.com/title/${imdbId}`);
  }

  const tmdbId = providerIds.Tmdb ?? providerIds.TMDB;
  if (
    tmdbId &&
    !links.some((l) => l.url.toLowerCase().includes("themoviedb.org"))
  ) {
    const tmdbPath =
      item.Type === "Series" ||
      item.Type === "Season" ||
      item.Type === "Episode"
        ? "tv"
        : "movie";
    pushLink("TMDB", `https://www.themoviedb.org/${tmdbPath}/${tmdbId}`);
  }

  const tvdbId = providerIds.Tvdb ?? providerIds.TVDB;
  if (
    tvdbId &&
    !links.some((l) => l.url.toLowerCase().includes("thetvdb.com"))
  ) {
    const tvdbPath = item.Type === "Movie" ? "movies" : "series";
    pushLink(
      "TheTVDB",
      `https://www.thetvdb.com/dereferrer/${tvdbPath}/${tvdbId}`,
    );
  }

  return links;
}

function formatFileSize(bytes?: number | null): string | null {
  if (!bytes || bytes <= 0) return null;
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(
    units.length - 1,
    Math.floor(Math.log(bytes) / Math.log(1024)),
  );
  const value = bytes / 1024 ** index;
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}

function formatIsoDate(raw?: string | null): string | null {
  if (!raw) return null;
  const datePart = raw.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null;
  return datePart.replace(/-/g, "/");
}

interface Props extends ViewProps {
  item: BaseItemDto;
  mediaSource?: MediaSourceInfo | null;
}

export const ItemDetailExtras: React.FC<Props> = ({
  item,
  mediaSource,
  ...props
}) => {
  const { t } = useTranslation();
  const router = useRouter();
  const isOffline = useOfflineMode();

  const studios = useMemo(() => {
    const seen = new Set<string>();
    return (item.Studios ?? []).filter((studio) => {
      const key = studio.Id ?? studio.Name;
      if (!key || !studio.Name?.trim() || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [item.Studios]);

  const externalLinks = useMemo(() => buildExternalLinks(item), [item]);

  const tags = useMemo(
    () =>
      Array.from(
        new Set(
          (item.Tags ?? [])
            .map((tag) => tag?.trim())
            .filter((tag): tag is string => Boolean(tag)),
        ),
      ),
    [item.Tags],
  );

  const effectiveSource = mediaSource ?? item.MediaSources?.[0] ?? null;

  const mediaInfoRows = useMemo<MediaInfoRow[]>(() => {
    const rows: MediaInfoRow[] = [];
    const streams = effectiveSource?.MediaStreams ?? [];
    const videoStream = streams.find((s) => s.Type === "Video");
    const audioStreams = streams.filter((s) => s.Type === "Audio");
    const subtitleStreams = streams.filter((s) => s.Type === "Subtitle");

    if (effectiveSource?.Name) {
      rows.push({
        key: "file_name",
        label: t("item_card.details.file_name"),
        value: effectiveSource.Name,
        selectable: true,
      });
    }

    const container = effectiveSource?.Container ?? item.Container;
    if (container) {
      rows.push({
        key: "container",
        label: t("item_card.details.container"),
        value: container.toUpperCase(),
      });
    }

    const sizeText = formatFileSize(effectiveSource?.Size);
    if (sizeText) {
      rows.push({
        key: "file_size",
        label: t("item_card.details.file_size"),
        value: sizeText,
      });
    }

    const rawBitrate = effectiveSource?.Bitrate ?? videoStream?.BitRate;
    const bitrateText =
      rawBitrate && rawBitrate > 0 ? formatBitrate(rawBitrate) : null;
    if (bitrateText && bitrateText !== "N/A") {
      rows.push({
        key: "bitrate",
        label: t("item_card.details.bitrate"),
        value: bitrateText,
      });
    }

    if (videoStream?.Width && videoStream?.Height) {
      rows.push({
        key: "resolution",
        label: t("item_card.details.resolution"),
        value: `${videoStream.Width} × ${videoStream.Height}`,
      });
    }

    if (videoStream) {
      const videoLabel =
        videoStream.DisplayTitle ||
        [
          videoStream.Codec?.toUpperCase(),
          videoStream.VideoRangeType || videoStream.VideoRange,
        ]
          .filter(Boolean)
          .join(" · ");
      if (videoLabel) {
        rows.push({
          key: "video_codec",
          label: t("item_card.details.video_codec"),
          value: videoLabel,
        });
      }
    }

    if (audioStreams.length > 0) {
      const audioSummary = audioStreams
        .slice(0, 3)
        .map(
          (stream) =>
            stream.DisplayTitle ||
            [
              stream.Language?.toUpperCase(),
              stream.Codec?.toUpperCase(),
              stream.ChannelLayout,
            ]
              .filter(Boolean)
              .join(" "),
        )
        .filter(Boolean)
        .join(" / ");
      if (audioSummary) {
        rows.push({
          key: "audio_tracks",
          label: t("item_card.details.audio_tracks"),
          value: audioSummary,
        });
      }
    }

    if (subtitleStreams.length > 0) {
      const languages = Array.from(
        new Set(
          subtitleStreams
            .map((stream) => stream.Language || stream.DisplayTitle)
            .filter((lang): lang is string => Boolean(lang)),
        ),
      );
      const subtitleValue =
        languages.length > 0
          ? `${subtitleStreams.length} (${languages.slice(0, 4).join(", ")}${languages.length > 4 ? "…" : ""})`
          : String(subtitleStreams.length);
      rows.push({
        key: "subtitle_tracks",
        label: t("item_card.details.subtitle_tracks"),
        value: subtitleValue,
      });
    }

    const releaseDate = formatIsoDate(item.PremiereDate);
    if (releaseDate) {
      rows.push({
        key: "release_date",
        label: t("item_card.details.release_date"),
        value: releaseDate,
      });
    }

    const dateAdded = formatIsoDate(item.DateCreated);
    if (dateAdded) {
      rows.push({
        key: "date_added",
        label: t("item_card.details.date_added"),
        value: dateAdded,
      });
    }

    const locations = (item.ProductionLocations ?? []).filter(Boolean);
    if (locations.length > 0) {
      rows.push({
        key: "production_location",
        label: t("item_card.details.production_location"),
        value: locations.join(", "),
      });
    }

    const filePath = effectiveSource?.Path ?? item.Path;
    if (filePath) {
      rows.push({
        key: "file_path",
        label: t("item_card.details.file_path"),
        value: filePath,
        selectable: true,
      });
    }

    return rows;
  }, [effectiveSource, item, t]);

  const openUrl = (url: string) => {
    void Linking.openURL(url).catch(() => {});
  };

  return (
    <View {...props}>
      <ItemGallerySection item={item} />

      {studios.length > 0 ? (
        <View testID='item-studios-section' style={styles.section}>
          <SectionHeader title={t("item_card.details.studios")} />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalRow}
          >
            {studios.map((studio) => {
              const canNavigate = Boolean(studio.Id && !isOffline);
              return (
                <TouchableOpacity
                  key={studio.Id ?? studio.Name}
                  testID={`item-studio-${studio.Id ?? studio.Name}`}
                  disabled={!canNavigate}
                  activeOpacity={0.78}
                  onPress={() => {
                    if (!studio.Id) return;
                    router.push({
                      pathname: "/studios/[studioId]",
                      params: { studioId: studio.Id },
                    });
                  }}
                  style={styles.pillCard}
                >
                  <Ionicons
                    name='business-outline'
                    size={15}
                    color={HillsTheme.textSecondary}
                  />
                  <Text numberOfLines={1} style={styles.pillLabel}>
                    {studio.Name}
                  </Text>
                  {canNavigate ? (
                    <Ionicons
                      name='chevron-forward'
                      size={13}
                      color={HillsTheme.textMuted}
                    />
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {externalLinks.length > 0 ? (
        <View testID='item-external-links-section' style={styles.section}>
          <SectionHeader title={t("item_card.details.external_links")} />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalRow}
          >
            {externalLinks.map((link) => (
              <TouchableOpacity
                key={link.url}
                testID={`item-external-link-${link.name}`}
                activeOpacity={0.78}
                onPress={() => openUrl(link.url)}
                style={styles.pillCard}
              >
                <Ionicons
                  name={link.iconName}
                  size={15}
                  color={link.accentColor}
                />
                <Text numberOfLines={1} style={styles.pillLabel}>
                  {link.name}
                </Text>
                <Ionicons
                  name='open-outline'
                  size={13}
                  color={HillsTheme.textMuted}
                />
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {tags.length > 0 ? (
        <View testID='item-tags-section' style={styles.section}>
          <SectionHeader title={t("item_card.details.tags")} />
          <View style={styles.tagsWrap}>
            {tags.map((tag) => (
              <View key={tag} style={styles.tagChip}>
                <Text style={styles.tagText}>{tag}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {mediaInfoRows.length > 0 ? (
        <View testID='item-media-info-section' style={styles.section}>
          <SectionHeader title={t("item_card.details.media_info")} />
          <View style={styles.infoCardWrap}>
            <View style={styles.infoCard}>
              {mediaInfoRows.map((row, index) => (
                <View
                  key={row.key}
                  style={[styles.infoRow, index > 0 && styles.infoRowDivider]}
                >
                  <Text style={styles.infoLabel}>{row.label}</Text>
                  <Text
                    selectable={row.selectable}
                    style={styles.infoValue}
                    numberOfLines={row.key === "file_path" ? 3 : 2}
                  >
                    {row.value}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  section: {
    marginTop: 14,
  },
  horizontalRow: {
    paddingHorizontal: 16,
    gap: 8,
  },
  pillCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255, 255, 255, 0.07)",
    borderColor: HillsTheme.border,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  pillLabel: {
    color: HillsTheme.textPrimary,
    fontSize: 13,
    fontWeight: "600",
    maxWidth: 180,
  },
  tagsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 16,
  },
  tagChip: {
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderColor: HillsTheme.borderSubtle,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  tagText: {
    color: HillsTheme.textSecondary,
    fontSize: 12,
    fontWeight: "500",
  },
  infoCardWrap: {
    paddingHorizontal: 16,
  },
  infoCard: {
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderColor: HillsTheme.borderSubtle,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: 10,
    gap: 12,
  },
  infoRowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255, 255, 255, 0.07)",
  },
  infoLabel: {
    width: 78,
    color: HillsTheme.textMuted,
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 17,
  },
  infoValue: {
    flex: 1,
    color: HillsTheme.textPrimary,
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 18,
    fontVariant: ["tabular-nums"],
  },
});
