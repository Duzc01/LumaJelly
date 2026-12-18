import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { SegmentSkipMode } from "@/utils/atoms/settings";
import { storage } from "@/utils/mmkv";
import type { SegmentBuckets } from "@/utils/segments";

export type ManualSkipMode = "ask" | "auto";

export interface SeriesSkipIntroOutroConfig {
  skipIntro: boolean;
  introStartSec: number;
  introEndSec: number;
  skipOutro: boolean;
  outroDurationSec: number;
  skipMode: ManualSkipMode;
  updatedAt: number;
}

export type SeriesSkipIntroOutroInput = Omit<
  SeriesSkipIntroOutroConfig,
  "updatedAt"
>;

export const SKIP_INTRO_MAX_SECONDS = 600;
export const SKIP_OUTRO_MAX_SECONDS = 300;

export const DEFAULT_SKIP_INTRO_OUTRO: SeriesSkipIntroOutroInput = {
  skipIntro: false,
  introStartSec: 0,
  introEndSec: 90,
  skipOutro: false,
  outroDurationSec: 90,
  skipMode: "ask",
};

const STORAGE_KEY = "seriesSkipIntroOutro.v1";
const MAX_ENTRIES = 200;

type ConfigMap = Record<string, SeriesSkipIntroOutroConfig>;

const listeners = new Set<() => void>();

const notifyListeners = () => {
  for (const listener of listeners) {
    listener();
  }
};

export const subscribeSkipIntroOutro = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const clampInt = (value: number, min: number, max: number): number => {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
};

export const sanitizeSkipIntroOutro = (
  input: Partial<SeriesSkipIntroOutroInput> | null | undefined,
): SeriesSkipIntroOutroInput => ({
  skipIntro: Boolean(input?.skipIntro),
  introStartSec: clampInt(
    input?.introStartSec ?? DEFAULT_SKIP_INTRO_OUTRO.introStartSec,
    0,
    SKIP_INTRO_MAX_SECONDS,
  ),
  introEndSec: clampInt(
    input?.introEndSec ?? DEFAULT_SKIP_INTRO_OUTRO.introEndSec,
    0,
    SKIP_INTRO_MAX_SECONDS,
  ),
  skipOutro: Boolean(input?.skipOutro),
  outroDurationSec: clampInt(
    input?.outroDurationSec ?? DEFAULT_SKIP_INTRO_OUTRO.outroDurationSec,
    0,
    SKIP_OUTRO_MAX_SECONDS,
  ),
  skipMode: input?.skipMode === "auto" ? "auto" : "ask",
});

/**
 * Resolves the primary persistence key for an item. Episodes scope per season
 * (mirroring Hills' `seasonId`/`seriesId` key) so configuring Episode 1 applies
 * to every episode in that season; standalone videos scope to `item.Id`.
 */
export const resolveSkipIntroOutroScopeKey = (
  item:
    | Pick<
        BaseItemDto,
        "Id" | "Type" | "SeriesId" | "SeasonId" | "ParentIndexNumber"
      >
    | null
    | undefined,
): string | null => {
  if (!item) return null;
  if (item.SeasonId) return `season:${item.SeasonId}`;
  if (item.SeriesId) {
    if (typeof item.ParentIndexNumber === "number") {
      return `series:${item.SeriesId}:s${item.ParentIndexNumber}`;
    }
    return `series:${item.SeriesId}`;
  }
  return item.Id ? `item:${item.Id}` : null;
};

const readAll = (): ConfigMap => {
  const raw = storage.getString(STORAGE_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as ConfigMap) : {};
  } catch {
    return {};
  }
};

const writeAll = (map: ConfigMap): void => {
  const keys = Object.keys(map);
  if (keys.length > MAX_ENTRIES) {
    const oldest = keys
      .sort(
        (left, right) =>
          (map[left]?.updatedAt ?? 0) - (map[right]?.updatedAt ?? 0),
      )
      .slice(0, keys.length - MAX_ENTRIES);
    for (const key of oldest) {
      delete map[key];
    }
  }
  storage.set(STORAGE_KEY, JSON.stringify(map));
  notifyListeners();
};

export const getSkipIntroOutroConfig = (
  item:
    | Pick<
        BaseItemDto,
        "Id" | "Type" | "SeriesId" | "SeasonId" | "ParentIndexNumber"
      >
    | null
    | undefined,
): SeriesSkipIntroOutroConfig | null => {
  const primaryKey = resolveSkipIntroOutroScopeKey(item);
  if (!primaryKey) return null;
  const map = readAll();
  if (map[primaryKey]) return map[primaryKey];
  if (item?.SeriesId) {
    const seriesFallback = map[`series:${item.SeriesId}`];
    if (seriesFallback) return seriesFallback;
  }
  return null;
};

export const saveSkipIntroOutroConfig = (
  item:
    | Pick<
        BaseItemDto,
        "Id" | "Type" | "SeriesId" | "SeasonId" | "ParentIndexNumber"
      >
    | null
    | undefined,
  input: Partial<SeriesSkipIntroOutroInput>,
): SeriesSkipIntroOutroConfig | null => {
  const key = resolveSkipIntroOutroScopeKey(item);
  if (!key) return null;
  const map = readAll();
  const next: SeriesSkipIntroOutroConfig = {
    ...sanitizeSkipIntroOutro(input),
    updatedAt: Date.now(),
  };
  map[key] = next;
  writeAll(map);
  return next;
};

export const clearSkipIntroOutroConfig = (
  item:
    | Pick<
        BaseItemDto,
        "Id" | "Type" | "SeriesId" | "SeasonId" | "ParentIndexNumber"
      >
    | null
    | undefined,
): void => {
  const key = resolveSkipIntroOutroScopeKey(item);
  if (!key) return;
  const map = readAll();
  if (!(key in map)) return;
  delete map[key];
  writeAll(map);
};

export const isIntroRangeValid = (
  config: Pick<SeriesSkipIntroOutroInput, "introStartSec" | "introEndSec">,
): boolean => config.introEndSec > config.introStartSec;

export const hasActiveManualSkip = (
  config:
    | Pick<
        SeriesSkipIntroOutroInput,
        | "skipIntro"
        | "introStartSec"
        | "introEndSec"
        | "skipOutro"
        | "outroDurationSec"
      >
    | null
    | undefined,
): boolean => {
  if (!config) return false;
  const introActive = config.skipIntro && isIntroRangeValid(config);
  const outroActive = config.skipOutro && config.outroDurationSec > 0;
  return introActive || outroActive;
};

export const formatSkipClock = (seconds: number): string => {
  const clamped = Math.max(
    0,
    Math.round(Number.isFinite(seconds) ? seconds : 0),
  );
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
};

export interface MergedSkipSegments {
  segments: SegmentBuckets;
  introSkipModeOverride?: SegmentSkipMode;
  outroSkipModeOverride?: SegmentSkipMode;
}

/**
 * Combines server-reported MediaSegments with any user-configured manual
 * per-series/season intro/outro timestamps. Manual ranges override only the
 * enabled type(s) so server recap/commercial/preview segments remain intact.
 */
export const mergeSegmentsWithManualSkip = (
  serverSegments: SegmentBuckets | undefined,
  manualConfig: SeriesSkipIntroOutroInput | null | undefined,
  durationSec: number | undefined,
): MergedSkipSegments => {
  const base: SegmentBuckets = {
    introSegments: serverSegments?.introSegments ?? [],
    creditSegments: serverSegments?.creditSegments ?? [],
    recapSegments: serverSegments?.recapSegments ?? [],
    commercialSegments: serverSegments?.commercialSegments ?? [],
    previewSegments: serverSegments?.previewSegments ?? [],
  };

  if (!manualConfig) {
    return { segments: base };
  }

  const merged: SegmentBuckets = { ...base };
  let introSkipModeOverride: SegmentSkipMode | undefined;
  let outroSkipModeOverride: SegmentSkipMode | undefined;

  if (manualConfig.skipIntro && isIntroRangeValid(manualConfig)) {
    merged.introSegments = [
      {
        startTime: manualConfig.introStartSec,
        endTime: manualConfig.introEndSec,
        text: "Intro",
      },
    ];
    introSkipModeOverride = manualConfig.skipMode;
  }

  if (
    manualConfig.skipOutro &&
    manualConfig.outroDurationSec > 0 &&
    durationSec !== undefined &&
    Number.isFinite(durationSec) &&
    durationSec > manualConfig.outroDurationSec
  ) {
    const outroStart = Math.max(0, durationSec - manualConfig.outroDurationSec);
    merged.creditSegments = [
      {
        startTime: outroStart,
        endTime: durationSec,
        text: "Outro",
      },
    ];
    outroSkipModeOverride = manualConfig.skipMode;
  }

  return {
    segments: merged,
    introSkipModeOverride,
    outroSkipModeOverride,
  };
};

/**
 * Subscribes a player component to the active item's persisted manual Skip
 * Intro/Outro configuration so changes made inside the drawer take effect
 * immediately without remounting playback.
 */
export const useSkipIntroOutroConfig = (
  item:
    | Pick<
        BaseItemDto,
        "Id" | "Type" | "SeriesId" | "SeasonId" | "ParentIndexNumber"
      >
    | null
    | undefined,
) => {
  const scopeKey = resolveSkipIntroOutroScopeKey(item);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    return subscribeSkipIntroOutro(() => {
      setRevision((value) => value + 1);
    });
  }, []);

  const storedConfig = useMemo(() => {
    void revision;
    return getSkipIntroOutroConfig(item);
  }, [item, revision, scopeKey]);

  const config = useMemo<SeriesSkipIntroOutroInput>(
    () =>
      storedConfig
        ? sanitizeSkipIntroOutro(storedConfig)
        : DEFAULT_SKIP_INTRO_OUTRO,
    [storedConfig],
  );

  const updateConfig = useCallback(
    (patch: Partial<SeriesSkipIntroOutroInput>) => {
      saveSkipIntroOutroConfig(item, {
        ...config,
        ...patch,
      });
    },
    [config, item],
  );

  const resetConfig = useCallback(() => {
    clearSkipIntroOutroConfig(item);
  }, [item]);

  return {
    config,
    hasSavedConfig: storedConfig !== null,
    isActive: hasActiveManualSkip(storedConfig),
    updateConfig,
    resetConfig,
  };
};
