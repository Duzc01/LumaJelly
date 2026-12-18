import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { useCallback, useMemo, useState } from "react";
import type { SelectedOptions } from "@/components/ItemContent";
import type { DownloadedItem } from "@/providers/Downloads/types";
import type { Settings } from "@/utils/atoms/settings";
import useDefaultPlaySettings from "./useDefaultPlaySettings";

export function useDetailPlayOptions(
  item: BaseItemDto | null | undefined,
  settings: Settings | null,
  downloadedTracks?: DownloadedItem["userData"],
) {
  const {
    defaultAudioIndex,
    defaultBitrate,
    defaultMediaSource,
    defaultSubtitleIndex,
  } = useDefaultPlaySettings(item, settings);
  const audioIndex = downloadedTracks?.audioStreamIndex ?? defaultAudioIndex;
  const subtitleIndex =
    downloadedTracks?.subtitleStreamIndex ?? defaultSubtitleIndex ?? -1;
  const defaults = useMemo(
    () => ({
      itemId: item?.Id,
      options: {
        bitrate: defaultBitrate,
        mediaSource: defaultMediaSource ?? undefined,
        audioIndex,
        subtitleIndex,
      },
    }),
    [item?.Id, defaultBitrate, defaultMediaSource, audioIndex, subtitleIndex],
  );
  const [selection, setSelection] = useState<{
    defaults: typeof defaults;
    options: SelectedOptions;
  }>();
  const changeOptions = useCallback(
    (changes: Partial<SelectedOptions>) => {
      setSelection((previous) => ({
        defaults,
        options: {
          ...(previous?.defaults === defaults
            ? previous.options
            : defaults.options),
          ...changes,
        },
      }));
    },
    [defaults],
  );

  return {
    selectedOptions:
      selection?.defaults === defaults ? selection.options : defaults.options,
    changeOptions,
  };
}
