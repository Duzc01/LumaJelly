import { storage } from "@/utils/mmkv";
import {
  clearSkipIntroOutroConfig,
  DEFAULT_SKIP_INTRO_OUTRO,
  formatSkipClock,
  getSkipIntroOutroConfig,
  hasActiveManualSkip,
  mergeSegmentsWithManualSkip,
  resolveSkipIntroOutroScopeKey,
  saveSkipIntroOutroConfig,
} from "./seriesSkipIntroOutro";

describe("seriesSkipIntroOutro", () => {
  beforeEach(() => {
    storage.remove("seriesSkipIntroOutro.v1");
  });

  test("scopes episodes by season so every episode in the season shares settings", () => {
    const ep1 = {
      Id: "ep-1",
      Type: "Episode" as const,
      SeriesId: "series-1",
      SeasonId: "season-1",
      ParentIndexNumber: 1,
    };
    const ep2 = {
      Id: "ep-2",
      Type: "Episode" as const,
      SeriesId: "series-1",
      SeasonId: "season-1",
      ParentIndexNumber: 1,
    };
    const season2Ep1 = {
      Id: "ep-s2-1",
      Type: "Episode" as const,
      SeriesId: "series-1",
      SeasonId: "season-2",
      ParentIndexNumber: 2,
    };

    expect(resolveSkipIntroOutroScopeKey(ep1)).toBe("season:season-1");
    saveSkipIntroOutroConfig(ep1, {
      skipIntro: true,
      introStartSec: 12,
      introEndSec: 105,
      skipOutro: true,
      outroDurationSec: 80,
      skipMode: "auto",
    });

    expect(getSkipIntroOutroConfig(ep2)).toMatchObject({
      skipIntro: true,
      introStartSec: 12,
      introEndSec: 105,
      skipOutro: true,
      outroDurationSec: 80,
      skipMode: "auto",
    });
    expect(getSkipIntroOutroConfig(season2Ep1)).toBeNull();

    clearSkipIntroOutroConfig(ep2);
    expect(getSkipIntroOutroConfig(ep1)).toBeNull();
  });

  test("clamps out-of-range durations and merges manual segments with server segments", () => {
    const movie = { Id: "movie-1", Type: "Movie" as const };
    const saved = saveSkipIntroOutroConfig(movie, {
      skipIntro: true,
      introStartSec: -10,
      introEndSec: 999,
      skipOutro: true,
      outroDurationSec: 500,
      skipMode: "auto",
    });

    expect(saved).toMatchObject({
      introStartSec: 0,
      introEndSec: 600,
      outroDurationSec: 300,
      skipMode: "auto",
    });

    const merged = mergeSegmentsWithManualSkip(
      {
        introSegments: [{ startTime: 5, endTime: 30, text: "Intro" }],
        creditSegments: [],
        recapSegments: [{ startTime: 0, endTime: 10, text: "Recap" }],
        commercialSegments: [],
        previewSegments: [],
      },
      saved,
      2400,
    );

    expect(merged.segments.introSegments).toEqual([
      { startTime: 0, endTime: 600, text: "Intro" },
    ]);
    expect(merged.segments.creditSegments).toEqual([
      { startTime: 2100, endTime: 2400, text: "Outro" },
    ]);
    expect(merged.segments.recapSegments).toEqual([
      { startTime: 0, endTime: 10, text: "Recap" },
    ]);
    expect(merged.introSkipModeOverride).toBe("auto");
    expect(merged.outroSkipModeOverride).toBe("auto");
  });

  test("ignores invalid intro range where start >= end and keeps server intro", () => {
    const invalid = {
      ...DEFAULT_SKIP_INTRO_OUTRO,
      skipIntro: true,
      introStartSec: 90,
      introEndSec: 90,
    };
    expect(hasActiveManualSkip(invalid)).toBe(false);

    const merged = mergeSegmentsWithManualSkip(
      {
        introSegments: [{ startTime: 10, endTime: 85, text: "Intro" }],
        creditSegments: [],
        recapSegments: [],
        commercialSegments: [],
        previewSegments: [],
      },
      invalid,
      1800,
    );

    expect(merged.segments.introSegments).toEqual([
      { startTime: 10, endTime: 85, text: "Intro" },
    ]);
    expect(merged.introSkipModeOverride).toBeUndefined();
  });

  test("formats skip clock as zero-padded MM:SS", () => {
    expect(formatSkipClock(0)).toBe("00:00");
    expect(formatSkipClock(90)).toBe("01:30");
    expect(formatSkipClock(600)).toBe("10:00");
  });
});
