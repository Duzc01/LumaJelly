import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { extractItemMediaBadges } from "./mediaBadges";

describe("extractItemMediaBadges", () => {
  test("returns 4K and DV for 2160p Dolby Vision streams", () => {
    const item: BaseItemDto = {
      Id: "1",
      Type: "Movie",
      MediaSources: [
        {
          MediaStreams: [
            {
              Type: "Video",
              Width: 3840,
              Height: 2160,
              VideoRangeType: "DOVIWithHDR10",
            },
          ],
        },
      ],
    };
    expect(extractItemMediaBadges(item)).toEqual(["4K", "DV"]);
  });

  test("returns 1080P and HDR for 1080p HDR10 streams", () => {
    const item: BaseItemDto = {
      Id: "2",
      Type: "Movie",
      MediaStreams: [
        {
          Type: "Video",
          Width: 1920,
          Height: 1080,
          VideoRangeType: "HDR10",
        },
      ],
    };
    expect(extractItemMediaBadges(item)).toEqual(["1080P", "HDR"]);
  });

  test("falls back to top-level item Width/Height when streams are absent", () => {
    const item: BaseItemDto = {
      Id: "3",
      Type: "Episode",
      Width: 1280,
      Height: 720,
    };
    expect(extractItemMediaBadges(item)).toEqual(["720P"]);
  });

  test("returns empty array for low-res or metadata-less items", () => {
    expect(extractItemMediaBadges({ Id: "4", Type: "Series" })).toEqual([]);
    expect(
      extractItemMediaBadges({
        Id: "5",
        Type: "Movie",
        Width: 640,
        Height: 480,
      }),
    ).toEqual([]);
  });
});
