import { getImageCacheKey, isRemoteImageUrl } from "./imageCacheKey";

describe("isRemoteImageUrl", () => {
  it("matches http and https URLs", () => {
    expect(isRemoteImageUrl("https://example.com/img.jpg")).toBe(true);
    expect(
      isRemoteImageUrl("HTTP://192.168.1.2:8096/Items/1/Images/Primary"),
    ).toBe(true);
  });

  it("rejects non-remote and empty URIs", () => {
    expect(isRemoteImageUrl(null)).toBe(false);
    expect(isRemoteImageUrl(undefined)).toBe(false);
    expect(isRemoteImageUrl("")).toBe(false);
    expect(isRemoteImageUrl("data:image/jpeg;base64,abc")).toBe(false);
    expect(isRemoteImageUrl("file:///var/mobile/poster.jpg")).toBe(false);
    expect(isRemoteImageUrl("blurhash:/LEHV6nWB2yk8")).toBe(false);
  });
});

describe("getImageCacheKey", () => {
  it("produces identical keys regardless of query parameter order", () => {
    const first = getImageCacheKey(
      "https://media.example.com/Items/42/Images/Primary?tag=abc123&fillWidth=400&quality=90",
    );
    const second = getImageCacheKey(
      "https://media.example.com/Items/42/Images/Primary?quality=90&fillWidth=400&tag=abc123",
    );

    expect(first).toBe(second);
    expect(first).toBe(
      "https://media.example.com/Items/42/Images/Primary?fillWidth=400&quality=90&tag=abc123",
    );
  });

  it("matches itemImageUrl canonical parameter ordering so prefetch hits the same key", () => {
    const jellyfinUrl =
      "https://media.example.com/Items/42/Images/Primary?width=400&quality=90&tag=abc123";
    expect(getImageCacheKey(jellyfinUrl)).toBe(jellyfinUrl);
  });

  it("strips volatile auth query params and fragments", () => {
    const withToken = getImageCacheKey(
      "https://MEDIA.EXAMPLE.COM:443/Items/42/Images/Primary?tag=v1&api_key=secret1&Token=tok1#hero",
    );
    const rotatedToken = getImageCacheKey(
      "https://media.example.com/Items/42/Images/Primary?tag=v1&api_key=secret2",
    );

    expect(withToken).toBe(rotatedToken);
    expect(withToken).toBe(
      "https://media.example.com/Items/42/Images/Primary?tag=v1",
    );
  });

  it("keeps non-default ports and distinct tags separate", () => {
    const tagA = getImageCacheKey(
      "http://192.168.1.10:8096/Items/42/Images/Primary?tag=aaa",
    );
    const tagB = getImageCacheKey(
      "http://192.168.1.10:8096/Items/42/Images/Primary?tag=bbb",
    );

    expect(tagA).not.toBe(tagB);
    expect(tagA).toContain(":8096/");
  });

  it("returns undefined for non-http URIs", () => {
    expect(getImageCacheKey("data:image/png;base64,123")).toBeUndefined();
    expect(getImageCacheKey("file:///tmp/a.jpg")).toBeUndefined();
    expect(getImageCacheKey(undefined)).toBeUndefined();
  });
});
