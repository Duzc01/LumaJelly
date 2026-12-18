import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client";

export const hasInitialPlaybackData = (
  item: BaseItemDto | null | undefined,
): item is BaseItemDto =>
  Boolean(item?.Id && item.Type && (item.MediaSources?.length ?? 0) > 0);
