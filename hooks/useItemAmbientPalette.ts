import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { useAtomValue } from "jotai";
import { useEffect, useMemo, useState } from "react";
import { Platform } from "react-native";
import { apiAtom } from "@/providers/JellyfinProvider";
import {
  DEFAULT_HOME_AMBIENT_PALETTE,
  deriveHomeAmbientPalette,
  type HomeAmbientPalette,
} from "@/utils/ambientColor";
import { getJellyfinHeadersForUrl } from "@/utils/customHeaders";
import { extractImageColor } from "@/utils/imageColors";
import { getItemImageUrl } from "@/utils/jellyfin/image/getItemImageUrl";
import { storage } from "@/utils/mmkv";

const AMBIENT_SEED_CACHE_PREFIX = "item-ambient-seed:";

interface UseItemAmbientPaletteOptions {
  item?: BaseItemDto | null;
  imageUrl?: string | null;
  preferBackdrop?: boolean;
  disabled?: boolean;
}

/**
 * Extracts and caches a dominant seed color from an item's artwork and derives
 * the same Hills-style dark tonal ambient palette used on the Home screen.
 */
export const useItemAmbientPalette = ({
  item,
  imageUrl,
  preferBackdrop = true,
  disabled = false,
}: UseItemAmbientPaletteOptions): HomeAmbientPalette => {
  const api = useAtomValue(apiAtom);
  const [palette, setPalette] = useState<HomeAmbientPalette>(
    DEFAULT_HOME_AMBIENT_PALETTE,
  );

  const sampleUrl = useMemo(() => {
    if (imageUrl) return imageUrl;
    if (!api || !item) return null;
    if (preferBackdrop) {
      return (
        getItemImageUrl(api, item, "backdrop", { width: 400 }) ??
        getItemImageUrl(api, item, "primary", { width: 300 })
      );
    }
    return (
      getItemImageUrl(api, item, "primary", { width: 300 }) ??
      getItemImageUrl(api, item, "backdrop", { width: 400 })
    );
  }, [api, imageUrl, item, preferBackdrop]);

  useEffect(() => {
    if (Platform.isTV || disabled || !sampleUrl) {
      setPalette(DEFAULT_HOME_AMBIENT_PALETTE);
      return;
    }

    const cacheKey = `${AMBIENT_SEED_CACHE_PREFIX}${sampleUrl}`;
    const cachedSeed = storage.getString(cacheKey);
    if (cachedSeed) {
      setPalette(deriveHomeAmbientPalette(cachedSeed));
      return;
    }

    let cancelled = false;
    const headers = getJellyfinHeadersForUrl(sampleUrl, api?.basePath);
    extractImageColor(sampleUrl, headers)
      .then((seedColor) => {
        if (cancelled) return;
        if (seedColor) {
          storage.set(cacheKey, seedColor);
        }
        setPalette(deriveHomeAmbientPalette(seedColor));
      })
      .catch(() => {
        if (!cancelled) {
          setPalette(DEFAULT_HOME_AMBIENT_PALETTE);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [api?.basePath, disabled, sampleUrl]);

  return palette;
};
