import type {
  BaseItemDto,
  MediaStream,
} from "@jellyfin/sdk/lib/generated-client/models";

const pickPrimaryVideoStream = (item: BaseItemDto): MediaStream | undefined => {
  const sources = item.MediaSources;
  if (sources && sources.length > 0) {
    for (const source of sources) {
      const stream = source.MediaStreams?.find((s) => s.Type === "Video");
      if (stream) return stream;
    }
  }
  return item.MediaStreams?.find((s) => s.Type === "Video");
};

const resolutionBadge = (
  width?: number | null,
  height?: number | null,
): string | null => {
  const w = width ?? 0;
  const h = height ?? 0;
  if (w >= 3800 || h >= 2100) return "4K";
  if (h >= 1400 || w >= 2500) return "1440P";
  if (h >= 1000 || w >= 1900) return "1080P";
  if (h >= 700 || w >= 1200) return "720P";
  return null;
};

const hdrBadge = (stream?: MediaStream): string | null => {
  if (!stream) return null;
  const rangeType = (stream.VideoRangeType ?? "").toUpperCase();
  const range = (stream.VideoRange ?? "").toUpperCase();
  const title = (stream.DisplayTitle ?? "").toUpperCase();

  if (
    rangeType.includes("DOVI") ||
    rangeType.includes("DOLBY") ||
    title.includes("DOLBY VISION") ||
    /\bDV\b/.test(title)
  ) {
    return "DV";
  }
  if (
    rangeType.includes("HDR") ||
    rangeType.includes("HLG") ||
    range === "HDR" ||
    title.includes("HDR")
  ) {
    return "HDR";
  }
  return null;
};

/**
 * Extracts compact Hills-style media quality micro-badges (e.g. ["4K", "DV"])
 * from a Jellyfin BaseItemDto when video stream or dimensions are present.
 * Capped at 2 badges to keep poster overlays uncluttered.
 */
export const extractItemMediaBadges = (item: BaseItemDto): string[] => {
  const videoStream = pickPrimaryVideoStream(item);
  const res = resolutionBadge(
    videoStream?.Width ?? item.Width,
    videoStream?.Height ?? item.Height,
  );
  const hdr = hdrBadge(videoStream);

  const badges: string[] = [];
  if (res) badges.push(res);
  if (hdr) badges.push(hdr);
  return badges;
};
