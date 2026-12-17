import type {
  BaseItemDto,
  MediaSourceInfo,
  MediaStream,
} from "@jellyfin/sdk/lib/generated-client/models";
import type { OrientationLock as OrientationLockType } from "expo-screen-orientation";
import { OrientationLock } from "@/packages/expo-screen-orientation";

export type NativeOrientationLock = "landscape" | "portrait" | "none";

const PORTRAIT_ASPECT_THRESHOLD = 0.99;

/**
 * Parse Jellyfin's `AspectRatio` string ("16:9", "9:16", "2.39:1", "1.78")
 * into a positive width / height ratio.
 */
export const parseAspectRatio = (
  aspectRatio?: string | null,
): number | null => {
  if (!aspectRatio) return null;
  const trimmed = aspectRatio.trim();
  if (!trimmed) return null;

  if (trimmed.includes(":")) {
    const [rawWidth, rawHeight] = trimmed.split(":");
    const width = Number.parseFloat(rawWidth);
    const height = Number.parseFloat(rawHeight);
    if (
      Number.isFinite(width) &&
      Number.isFinite(height) &&
      width > 0 &&
      height > 0
    ) {
      return width / height;
    }
    return null;
  }

  const ratio = Number.parseFloat(trimmed);
  return Number.isFinite(ratio) && ratio > 0 ? ratio : null;
};

const ratioFromVideoStream = (stream?: MediaStream | null): number | null => {
  if (!stream) return null;

  const rawWidth = stream.Width;
  const rawHeight = stream.Height;
  if (
    typeof rawWidth === "number" &&
    typeof rawHeight === "number" &&
    rawWidth > 0 &&
    rawHeight > 0
  ) {
    // Some vertical phone recordings store landscape sensor dimensions with a
    // 90° / 270° rotation flag in container metadata.
    const rotation = (stream as MediaStream & { Rotation?: number | null })
      .Rotation;
    const quarterTurn =
      typeof rotation === "number" && Math.abs(rotation) % 180 === 90;
    const displayWidth = quarterTurn ? rawHeight : rawWidth;
    const displayHeight = quarterTurn ? rawWidth : rawHeight;
    return displayWidth / displayHeight;
  }

  return parseAspectRatio(stream.AspectRatio);
};

const ratioFromMediaSource = (
  mediaSource?: MediaSourceInfo | null,
): number | null => {
  const videoStream = mediaSource?.MediaStreams?.find(
    (stream) => stream.Type === "Video",
  );
  return ratioFromVideoStream(videoStream);
};

/**
 * Extract the display width / height ratio of a playable video from the best
 * available metadata: explicit MediaSource first, then the item's matching
 * MediaSource, then item-level Width/Height or AspectRatio.
 */
export const extractVideoAspectRatio = (
  item?: BaseItemDto | null,
  mediaSource?: MediaSourceInfo | null,
  mediaSourceId?: string,
): number | null => {
  const fromExplicitSource = ratioFromMediaSource(mediaSource);
  if (fromExplicitSource !== null) return fromExplicitSource;

  const itemSources = item?.MediaSources;
  if (itemSources && itemSources.length > 0) {
    const matchedSource = mediaSourceId
      ? itemSources.find((source) => source.Id === mediaSourceId)
      : undefined;
    const fromMatched = ratioFromMediaSource(matchedSource ?? itemSources[0]);
    if (fromMatched !== null) return fromMatched;
  }

  if (
    typeof item?.Width === "number" &&
    typeof item?.Height === "number" &&
    item.Width > 0 &&
    item.Height > 0
  ) {
    return item.Width / item.Height;
  }

  return parseAspectRatio(item?.AspectRatio);
};

/**
 * Choose portrait for vertical videos (height > width) and landscape for
 * horizontal/square videos or when dimensions are not yet known.
 */
export const resolveAutoVideoOrientationLock = (
  item?: BaseItemDto | null,
  mediaSource?: MediaSourceInfo | null,
  mediaSourceId?: string,
): OrientationLockType => {
  const ratio = extractVideoAspectRatio(item, mediaSource, mediaSourceId);
  if (ratio !== null && ratio < PORTRAIT_ASPECT_THRESHOLD) {
    return OrientationLock.PORTRAIT_UP;
  }
  return OrientationLock.LANDSCAPE;
};

/**
 * Resolve the effective screen orientation lock for video playback.
 * When the user leaves Default / All (auto), pick landscape or portrait based
 * on the video's aspect ratio; explicit user locks are always respected.
 */
export const resolveVideoOrientationLock = (
  settingLock?: OrientationLockType,
  item?: BaseItemDto | null,
  mediaSource?: MediaSourceInfo | null,
  mediaSourceId?: string,
): OrientationLockType => {
  if (
    settingLock === undefined ||
    settingLock === OrientationLock.DEFAULT ||
    settingLock === OrientationLock.ALL ||
    settingLock === OrientationLock.UNKNOWN ||
    settingLock === OrientationLock.OTHER
  ) {
    return resolveAutoVideoOrientationLock(item, mediaSource, mediaSourceId);
  }
  return settingLock;
};

export const toNativeOrientationLock = (
  lock: OrientationLockType,
): NativeOrientationLock => {
  switch (lock) {
    case OrientationLock.PORTRAIT:
    case OrientationLock.PORTRAIT_UP:
    case OrientationLock.PORTRAIT_DOWN:
      return "portrait";
    case OrientationLock.LANDSCAPE:
    case OrientationLock.LANDSCAPE_LEFT:
    case OrientationLock.LANDSCAPE_RIGHT:
      return "landscape";
    default:
      return "none";
  }
};
