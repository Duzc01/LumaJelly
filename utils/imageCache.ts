import { Image } from "@/components/common/ServerImage";
import { clearHeroImageCache } from "@/modules/hero-carousel";
import { getImageCacheKey, isRemoteImageUrl } from "@/utils/imageCacheKey";

const MAX_TRACKED_PREFETCH_KEYS = 500;
const prefetchedCacheKeys = new Set<string>();

/**
 * Best-effort bounded prefetch for upcoming poster/cover URLs. Deduplicates by
 * canonical URL cache key across renders so scrolling or re-mounting rows never
 * re-triggers redundant native prefetch work.
 */
export function prefetchImageUrls(
  urls: readonly (string | null | undefined)[],
  limit = 8,
): void {
  if (limit <= 0 || urls.length === 0) return;
  const batch: string[] = [];
  for (const url of urls) {
    if (batch.length >= limit) break;
    if (!isRemoteImageUrl(url)) continue;
    const key = getImageCacheKey(url) ?? url;
    if (prefetchedCacheKeys.has(key)) continue;
    if (prefetchedCacheKeys.size >= MAX_TRACKED_PREFETCH_KEYS) {
      const oldestKey = prefetchedCacheKeys.values().next().value;
      if (oldestKey !== undefined) {
        prefetchedCacheKeys.delete(oldestKey);
      }
    }
    prefetchedCacheKeys.add(key);
    batch.push(url);
  }
  if (batch.length === 0) return;
  if (typeof Image.prefetch !== "function") return;
  void Image.prefetch(batch, { cachePolicy: "memory-disk" }).catch(() => {
    // Best-effort prefetch; swallow errors and allow future retry on failure.
    for (const url of batch) {
      const key = getImageCacheKey(url) ?? url;
      prefetchedCacheKeys.delete(key);
    }
  });
}

/**
 * Clears all URL-backed image caches across the app:
 * - `expo-image` L1 memory cache and L2 persistent disk cache (Glide / SDWebImage)
 * - Native `HeroCarousel` L1 memory cache and L2 persistent disk cache
 */
export async function clearAllImageCaches(): Promise<void> {
  prefetchedCacheKeys.clear();
  await Promise.all([
    typeof Image.clearDiskCache === "function"
      ? Promise.resolve(Image.clearDiskCache())
      : Promise.resolve(),
    typeof Image.clearMemoryCache === "function"
      ? Promise.resolve(Image.clearMemoryCache())
      : Promise.resolve(),
    clearHeroImageCache(),
  ]);
}
