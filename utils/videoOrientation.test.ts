import type {
  BaseItemDto,
  MediaSourceInfo,
} from "@jellyfin/sdk/lib/generated-client/models";
import { OrientationLock } from "@/packages/expo-screen-orientation";
import {
  extractVideoAspectRatio,
  parseAspectRatio,
  resolveVideoOrientationLock,
  toNativeOrientationLock,
} from "./videoOrientation";

describe("videoOrientation", () => {
  test("parseAspectRatio handles colon and decimal strings", () => {
    expect(parseAspectRatio("16:9")).toBeCloseTo(16 / 9);
    expect(parseAspectRatio("9:16")).toBeCloseTo(9 / 16);
    expect(parseAspectRatio("2.39:1")).toBeCloseTo(2.39);
    expect(parseAspectRatio("1.78")).toBeCloseTo(1.78);
    expect(parseAspectRatio("")).toBeNull();
    expect(parseAspectRatio("invalid")).toBeNull();
  });

  test("prefers explicit MediaSource video stream dimensions", () => {
    const mediaSource: MediaSourceInfo = {
      Id: "src-1",
      MediaStreams: [
        { Type: "Audio", Index: 1 },
        { Type: "Video", Index: 0, Width: 1080, Height: 1920 },
      ],
    };
    const item: BaseItemDto = { Id: "item-1", Width: 1920, Height: 1080 };

    expect(extractVideoAspectRatio(item, mediaSource)).toBeCloseTo(9 / 16);
    expect(
      resolveVideoOrientationLock(OrientationLock.DEFAULT, item, mediaSource),
    ).toBe(OrientationLock.PORTRAIT_UP);
  });

  test("swaps dimensions when video stream carries 90° rotation metadata", () => {
    const mediaSource: MediaSourceInfo = {
      Id: "src-rot",
      MediaStreams: [
        {
          Type: "Video",
          Index: 0,
          Width: 1920,
          Height: 1080,
          Rotation: 90,
        } as NonNullable<MediaSourceInfo["MediaStreams"]>[number],
      ],
    };

    expect(
      resolveVideoOrientationLock(OrientationLock.DEFAULT, null, mediaSource),
    ).toBe(OrientationLock.PORTRAIT_UP);
  });

  test("falls back to item MediaSources and item-level dimensions/aspect ratio", () => {
    const verticalByItem: BaseItemDto = {
      Id: "v-1",
      Width: 720,
      Height: 1280,
    };
    const verticalByAspect: BaseItemDto = {
      Id: "v-2",
      AspectRatio: "9:16",
    };
    const horizontalByItem: BaseItemDto = {
      Id: "h-1",
      Width: 3840,
      Height: 2160,
    };

    expect(
      resolveVideoOrientationLock(OrientationLock.DEFAULT, verticalByItem),
    ).toBe(OrientationLock.PORTRAIT_UP);
    expect(
      resolveVideoOrientationLock(OrientationLock.DEFAULT, verticalByAspect),
    ).toBe(OrientationLock.PORTRAIT_UP);
    expect(
      resolveVideoOrientationLock(OrientationLock.DEFAULT, horizontalByItem),
    ).toBe(OrientationLock.LANDSCAPE);
  });

  test("defaults to landscape when dimensions are unknown in auto mode", () => {
    expect(resolveVideoOrientationLock(OrientationLock.DEFAULT)).toBe(
      OrientationLock.LANDSCAPE,
    );
    expect(resolveVideoOrientationLock(undefined, { Id: "movie-1" })).toBe(
      OrientationLock.LANDSCAPE,
    );
  });

  test("respects explicit user orientation settings over video ratio", () => {
    const verticalItem: BaseItemDto = { Id: "v-1", Width: 1080, Height: 1920 };
    const horizontalItem: BaseItemDto = {
      Id: "h-1",
      Width: 1920,
      Height: 1080,
    };

    expect(
      resolveVideoOrientationLock(OrientationLock.LANDSCAPE, verticalItem),
    ).toBe(OrientationLock.LANDSCAPE);
    expect(
      resolveVideoOrientationLock(OrientationLock.PORTRAIT_UP, horizontalItem),
    ).toBe(OrientationLock.PORTRAIT_UP);
  });

  test("maps resolved locks to native orientation lock strings", () => {
    expect(toNativeOrientationLock(OrientationLock.LANDSCAPE)).toBe(
      "landscape",
    );
    expect(toNativeOrientationLock(OrientationLock.LANDSCAPE_LEFT)).toBe(
      "landscape",
    );
    expect(toNativeOrientationLock(OrientationLock.PORTRAIT_UP)).toBe(
      "portrait",
    );
    expect(toNativeOrientationLock(OrientationLock.DEFAULT)).toBe("none");
  });
});
