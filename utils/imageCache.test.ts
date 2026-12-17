import { Image } from "@/components/common/ServerImage";
import { clearHeroImageCache } from "@/modules/hero-carousel";
import { clearAllImageCaches, prefetchImageUrls } from "./imageCache";

jest.mock("@/components/common/ServerImage", () => ({
  Image: {
    clearDiskCache: jest.fn(() => Promise.resolve(true)),
    clearMemoryCache: jest.fn(() => Promise.resolve(true)),
    prefetch: jest.fn(() => Promise.resolve(true)),
  },
}));

jest.mock("@/modules/hero-carousel", () => ({
  clearHeroImageCache: jest.fn(() => Promise.resolve()),
}));

describe("clearAllImageCaches", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("clears expo-image memory/disk caches and native HeroCarousel cache", async () => {
    await clearAllImageCaches();

    expect(Image.clearDiskCache).toHaveBeenCalledTimes(1);
    expect(Image.clearMemoryCache).toHaveBeenCalledTimes(1);
    expect(clearHeroImageCache).toHaveBeenCalledTimes(1);
  });

  it("deduplicates bounded prefetches by canonical URL and resets after clearing cache", async () => {
    await clearAllImageCaches();
    jest.clearAllMocks();

    const urlA =
      "https://media.example.com/Items/1/Images/Primary?width=300&tag=a";
    const urlASameKey =
      "https://media.example.com/Items/1/Images/Primary?tag=a&width=300&api_key=temp";
    const urlB =
      "https://media.example.com/Items/2/Images/Primary?width=300&tag=b";
    const urlC =
      "https://media.example.com/Items/3/Images/Primary?width=300&tag=c";

    prefetchImageUrls([urlA, urlASameKey, urlB, urlC], 2);
    expect(Image.prefetch).toHaveBeenCalledTimes(1);
    expect(Image.prefetch).toHaveBeenCalledWith([urlA, urlB], {
      cachePolicy: "memory-disk",
    });

    // Calling again with already-prefetched URLs only prefetches the remaining one.
    prefetchImageUrls([urlA, urlB, urlC], 2);
    expect(Image.prefetch).toHaveBeenCalledTimes(2);
    expect(Image.prefetch).toHaveBeenLastCalledWith([urlC], {
      cachePolicy: "memory-disk",
    });

    // Clearing caches allows previously prefetched URLs to warm again.
    await clearAllImageCaches();
    prefetchImageUrls([urlA], 2);
    expect(Image.prefetch).toHaveBeenCalledTimes(3);
    expect(Image.prefetch).toHaveBeenLastCalledWith([urlA], {
      cachePolicy: "memory-disk",
    });
  });
});
