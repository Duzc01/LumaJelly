import { Ionicons } from "@expo/vector-icons";
import {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetScrollView,
} from "@gorhom/bottom-sheet";
import type {
  MediaSourceInfo,
  MediaStream,
} from "@jellyfin/sdk/lib/generated-client";
import type React from "react";
import { useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { HillsTheme } from "@/constants/Colors";
import { formatBitrate } from "@/utils/bitrate";
import { getStreamFrameRate } from "@/utils/jellyfin/media/getStreamFrameRate";
import { Badge } from "./Badge";
import { Text } from "./common/Text";

interface Props {
  source?: MediaSourceInfo;
  loading?: boolean;
  selectedAudioIndex?: number;
  selectedSubtitleIndex?: number;
}

const formatResolutionLabel = (stream?: MediaStream): string | null => {
  if (!stream) return null;
  const height = stream.Height ?? 0;
  const width = stream.Width ?? 0;
  if (width >= 3800 || height >= 2100) return "4K";
  if (height >= 1400) return "1440p";
  if (height >= 1000) return "1080p";
  if (height >= 700) return "720p";
  if (height > 0 && width > 0) return `${width}×${height}`;
  return null;
};

export const ItemTechnicalDetails: React.FC<Props> = ({
  source,
  loading = false,
  selectedAudioIndex,
}) => {
  const bottomSheetModalRef = useRef<BottomSheetModal>(null);
  const { t } = useTranslation();

  const videoStream = useMemo(
    () => source?.MediaStreams?.find((stream) => stream.Type === "Video"),
    [source?.MediaStreams],
  );
  const audioStreams = useMemo(
    () =>
      source?.MediaStreams?.filter((stream) => stream.Type === "Audio") ?? [],
    [source?.MediaStreams],
  );
  const activeAudio = useMemo(() => {
    if (selectedAudioIndex !== undefined) {
      const matched = audioStreams.find((s) => s.Index === selectedAudioIndex);
      if (matched) return matched;
    }
    return audioStreams.find((s) => s.IsDefault) ?? audioStreams[0];
  }, [audioStreams, selectedAudioIndex]);

  const frameRate = videoStream ? getStreamFrameRate(videoStream) : null;
  const isDolbyVision = Boolean(
    videoStream &&
      (videoStream.VideoRangeType === "DOVI" ||
        videoStream.DvVersionMajor != null ||
        videoStream.DvVersionMinor != null),
  );
  const resolution = formatResolutionLabel(videoStream);
  const videoSummaryParts = [
    resolution,
    videoStream?.Codec?.toUpperCase(),
    isDolbyVision ? "DV" : videoStream?.VideoRange,
  ].filter(Boolean);
  const audioSummary = activeAudio
    ? activeAudio.DisplayTitle ||
      [activeAudio.Codec?.toUpperCase(), activeAudio.ChannelLayout]
        .filter(Boolean)
        .join(" ")
    : null;
  const bitrateText = formatBitrate(source?.Bitrate ?? videoStream?.BitRate);
  const sizeText = source?.Size ? formatFileSize(source.Size) : null;

  const hasStreams = Boolean(source?.MediaStreams?.length);
  const pending = loading && !hasStreams;
  if (!pending && !hasStreams) return null;

  return (
    <View className='px-4 mb-3'>
      <TouchableOpacity
        disabled={pending}
        accessibilityState={{ busy: pending }}
        activeOpacity={0.8}
        onPress={() => bottomSheetModalRef.current?.present()}
        style={styles.card}
      >
        {pending || source?.Name ? (
          <View style={styles.specRow}>
            <Text style={styles.specLabel}>Version</Text>
            <View style={styles.specValueWrap}>
              {pending ? (
                <View style={[styles.placeholder, { width: "85%" }]} />
              ) : (
                <Text style={styles.specValue} numberOfLines={1}>
                  {source?.Name}
                </Text>
              )}
              {pending ? (
                <View
                  style={[styles.placeholder, { width: "65%", height: 10 }]}
                />
              ) : (
                (sizeText || bitrateText) && (
                  <Text style={styles.specSubValue} numberOfLines={1}>
                    {[
                      sizeText ? `Size: ${sizeText}` : null,
                      bitrateText ? `Bitrate: ${bitrateText}` : null,
                    ]
                      .filter(Boolean)
                      .join("   ")}
                  </Text>
                )
              )}
            </View>
          </View>
        ) : null}

        {(pending || videoStream) && (
          <View style={styles.specRow}>
            <Text style={styles.specLabel}>{t("item_card.video")}</Text>
            <View style={styles.specChips}>
              {pending && (
                <View style={[styles.placeholder, { width: "58%" }]} />
              )}
              {videoSummaryParts.length > 0 && (
                <Text style={styles.specValue} numberOfLines={1}>
                  {videoSummaryParts.join(" · ")}
                </Text>
              )}
              {frameRate != null && (
                <View style={styles.miniPill}>
                  <Text style={styles.miniPillText}>
                    {`${frameRate.toFixed(0)} fps`}
                  </Text>
                </View>
              )}
            </View>
          </View>
        )}

        {pending || audioSummary ? (
          <View style={styles.specRow}>
            <Text style={styles.specLabel}>{t("item_card.audio")}</Text>
            {pending ? (
              <View style={[styles.placeholder, { width: "40%" }]} />
            ) : (
              <Text style={styles.specValue} numberOfLines={1}>
                {audioSummary}
              </Text>
            )}
          </View>
        ) : null}

        <View style={styles.cardFooter}>
          <Text style={styles.moreDetailsText}>
            {t("item_card.more_details")}
          </Text>
          <Ionicons
            name='chevron-forward'
            size={14}
            color={HillsTheme.accent}
          />
        </View>
      </TouchableOpacity>
      {pending ? null : (
        <BottomSheetModal
          ref={bottomSheetModalRef}
          snapPoints={["80%"]}
          handleIndicatorStyle={{
            backgroundColor: "white",
          }}
          backgroundStyle={{
            backgroundColor: "#171717",
          }}
          backdropComponent={(props: BottomSheetBackdropProps) => (
            <BottomSheetBackdrop
              {...props}
              disappearsOnIndex={-1}
              appearsOnIndex={0}
            />
          )}
        >
          <BottomSheetScrollView>
            <View className='flex flex-col space-y-2 p-4 mb-4'>
              <View>
                <Text className='text-lg font-bold mb-4'>
                  {t("item_card.video")}
                </Text>
                <View className='flex flex-row space-x-2'>
                  <VideoStreamInfo source={source} />
                </View>
              </View>

              <View>
                <Text className='text-lg font-bold mb-2'>
                  {t("item_card.audio")}
                </Text>
                <AudioStreamInfo
                  audioStreams={
                    source?.MediaStreams?.filter(
                      (stream) => stream.Type === "Audio",
                    ) || []
                  }
                />
              </View>

              <View>
                <Text className='text-lg font-bold mb-2'>
                  {t("item_card.subtitles.label")}
                </Text>
                <SubtitleStreamInfo
                  subtitleStreams={
                    source?.MediaStreams?.filter(
                      (stream) => stream.Type === "Subtitle",
                    ) || []
                  }
                />
              </View>
            </View>
          </BottomSheetScrollView>
        </BottomSheetModal>
      )}
    </View>
  );
};

const SubtitleStreamInfo = ({
  subtitleStreams,
}: {
  subtitleStreams: MediaStream[];
}) => {
  return (
    <View className='flex flex-col'>
      {subtitleStreams.map((stream, _index) => (
        <View key={stream.Index} className='flex flex-col'>
          <Text className='text-xs mb-3 text-neutral-400'>
            {stream.DisplayTitle}
          </Text>
          <View className='flex flex-row flex-wrap gap-2'>
            <Badge
              variant='gray'
              iconLeft={
                <Ionicons name='language-outline' size={16} color='white' />
              }
              text={stream.Language}
            />
            <Badge
              variant='gray'
              text={stream.Codec}
              iconLeft={
                <Ionicons name='layers-outline' size={16} color='white' />
              }
            />
          </View>
        </View>
      ))}
    </View>
  );
};

const AudioStreamInfo = ({ audioStreams }: { audioStreams: MediaStream[] }) => {
  return (
    <View className='flex flex-col'>
      {audioStreams.map((audioStreams, index) => (
        <View key={index} className='flex flex-col'>
          <Text className='mb-3 text-neutral-400 text-xs'>
            {audioStreams.DisplayTitle}
          </Text>
          <View className='flex-row flex-wrap gap-2'>
            <Badge
              variant='gray'
              iconLeft={
                <Ionicons name='language-outline' size={16} color='white' />
              }
              text={audioStreams.Language}
            />
            <Badge
              variant='gray'
              iconLeft={
                <Ionicons
                  name='musical-notes-outline'
                  size={16}
                  color='white'
                />
              }
              text={audioStreams.Codec}
            />
            <Badge
              variant='gray'
              iconLeft={<Ionicons name='mic-outline' size={16} color='white' />}
              text={audioStreams.ChannelLayout}
            />
            <Badge
              variant='gray'
              iconLeft={
                <Ionicons name='speedometer-outline' size={16} color='white' />
              }
              text={formatBitrate(audioStreams.BitRate)}
            />
          </View>
        </View>
      ))}
    </View>
  );
};

const VideoStreamInfo = ({ source }: { source?: MediaSourceInfo }) => {
  const videoStream = useMemo(() => {
    return source?.MediaStreams?.find((stream) => stream.Type === "Video") as
      | MediaStream
      | undefined;
  }, [source?.MediaStreams]);

  if (!source || !videoStream) return null;

  const frameRate = getStreamFrameRate(videoStream);

  // Dolby Vision video check
  const isDolbyVision =
    videoStream.VideoRangeType === "DOVI" ||
    videoStream.DvVersionMajor != null ||
    videoStream.DvVersionMinor != null;

  return (
    <View className='flex-row flex-wrap gap-2'>
      <Badge
        variant='gray'
        iconLeft={<Ionicons name='film-outline' size={16} color='white' />}
        text={formatFileSize(source.Size)}
      />
      <Badge
        variant='gray'
        iconLeft={<Ionicons name='film-outline' size={16} color='white' />}
        text={`${videoStream.Width}x${videoStream.Height}`}
      />
      {isDolbyVision && (
        <Badge
          variant='gray'
          iconLeft={
            <Ionicons name='sparkles-outline' size={16} color='white' />
          }
          text={"DV"}
        />
      )}
      <Badge
        variant='gray'
        iconLeft={
          <Ionicons name='color-palette-outline' size={16} color='white' />
        }
        text={videoStream.VideoRange}
      />
      <Badge
        variant='gray'
        iconLeft={
          <Ionicons name='code-working-outline' size={16} color='white' />
        }
        text={videoStream.Codec}
      />
      <Badge
        variant='gray'
        iconLeft={
          <Ionicons name='speedometer-outline' size={16} color='white' />
        }
        text={formatBitrate(videoStream.BitRate)}
      />
      <Badge
        variant='gray'
        iconLeft={<Ionicons name='play-outline' size={16} color='white' />}
        text={frameRate != null ? `${frameRate.toFixed(0)} fps` : ""}
      />
    </View>
  );
};

const formatFileSize = (bytes?: number | null) => {
  if (!bytes) return "N/A";

  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  if (bytes === 0) return "0 Byte";
  const i = Number.parseInt(
    Math.floor(Math.log(bytes) / Math.log(1024)).toString(),
    10,
  );
  return `${Math.round((bytes / 1024 ** i) * 100) / 100} ${sizes[i]}`;
};

const styles = StyleSheet.create({
  placeholder: {
    backgroundColor: HillsTheme.surfaceSubtle,
    borderRadius: 4,
    height: 12,
    marginVertical: 2,
  },
  card: {
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderColor: "rgba(255, 255, 255, 0.1)",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  specRow: {
    minHeight: 18,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  specLabel: {
    width: 62,
    color: HillsTheme.textMuted,
    fontSize: 12,
    fontWeight: "600",
    paddingTop: 1,
  },
  specValueWrap: {
    flex: 1,
    gap: 2,
  },
  specValue: {
    flexShrink: 1,
    color: HillsTheme.textPrimary,
    fontSize: 13,
    fontWeight: "500",
  },
  specSubValue: {
    color: HillsTheme.textSecondary,
    fontSize: 11,
    fontVariant: ["tabular-nums"],
  },
  specChips: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  miniPill: {
    backgroundColor: HillsTheme.surfaceSubtle,
    borderColor: HillsTheme.border,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  miniPillText: {
    color: HillsTheme.textSecondary,
    fontSize: 11,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 2,
    marginTop: 2,
  },
  moreDetailsText: {
    color: HillsTheme.accent,
    fontSize: 12,
    fontWeight: "600",
  },
});
