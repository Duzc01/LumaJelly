import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client";
import { writeInfoLog } from "@/utils/log";
import { storage } from "@/utils/mmkv";
import type { TrackMenuRow } from "@/utils/subtitles/trackMenu";

/**
 * Per-series audio/subtitle preference, written when a track is deliberately
 * picked inside the player and read by getDefaultPlaySettings when a fresh
 * session of the same series starts. The language is the key, with the title,
 * index and same-language ordinal as tie-breakers: indexes differ between
 * episode files, and one language can name several tracks.
 */
export interface SeriesTrackMemory {
  /** ISO 639-2 code of the last audio track picked. */
  audioLang?: string;
  /** Stream title of the last audio track picked, for same-language variants. */
  audioTitle?: string;
  /** The picked audio stream's index on the episode it was chosen from. */
  audioIndex?: number;
  /** Position among same-language audio streams, in index order. */
  audioOrdinal?: number;
  /** ISO 639-2 code of the last subtitle picked, or "off" for subtitles off. */
  subtitleLang?: string;
  /** Stream title of the last subtitle picked, for same-language variants. */
  subtitleTitle?: string;
  /** The picked subtitle stream's index on the episode it was chosen from. */
  subtitleIndex?: number;
  /** Position among same-language subtitle streams, in index order. */
  subtitleOrdinal?: number;
  updatedAt: number;
}

const STORAGE_KEY = "seriesTrackMemory.v1";
const MAX_SERIES = 100;

type MemoryMap = Record<string, SeriesTrackMemory>;

function readAll(): MemoryMap {
  const raw = storage.getString(STORAGE_KEY);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as MemoryMap;
  } catch {
    return {};
  }
}

export function getSeriesTrackMemory(
  seriesId: string,
): SeriesTrackMemory | undefined {
  return readAll()[seriesId];
}

/** The two toggles that gate writing — a subset of Settings, so callers can
 * pass the settings object straight through. */
export interface RememberTrackSettings {
  rememberAudioSelections?: boolean;
  rememberSubtitleSelections?: boolean;
}

/**
 * Persist a deliberate track pick as the series preference.
 *
 * Takes the menu row the user actually pressed rather than an index plus a
 * stream list. That difference matters: the row carries its own language, so
 * the write cannot consult a list that was refetched since the menu was built —
 * which is how a just-downloaded subtitle used to store nothing at all. It also
 * makes the inert rows unrepresentable rather than something each call site has
 * to remember to skip.
 *
 * Shared by every surface that lets the user choose a track. Memory only some
 * of them write is memory the user can't trust: picking English on the details
 * page and having the next episode come back Turkish is indistinguishable from
 * the feature being broken.
 */
export function rememberSeriesTrackFromRow(options: {
  item: BaseItemDto | null | undefined;
  kind: "audio" | "subtitle";
  row: Pick<
    TrackMenuRow,
    "kind" | "language" | "title" | "streamIndex" | "languageOrdinal"
  >;
  settings: RememberTrackSettings | null | undefined;
}): void {
  const { item, kind, row, settings } = options;
  if (item?.Type !== "Episode" || !item.SeriesId) return;

  const enabled =
    kind === "audio"
      ? settings?.rememberAudioSelections
      : settings?.rememberSubtitleSelections;
  if (!enabled) return;

  // A sidecar has no server-side identity and a burned-in row is inert — there
  // is nothing about either that the next episode could act on.
  if (row.kind === "sidecar" || row.kind === "burnedIn") return;

  if (kind === "subtitle" && row.kind === "off") {
    // Clear the identity hints too, or a later episode that cannot match
    // "off" (impossible) would still consult a stale title/index.
    rememberSeriesTrack(item.SeriesId, {
      subtitleLang: "off",
      subtitleTitle: undefined,
      subtitleIndex: undefined,
      subtitleOrdinal: undefined,
    });
    return;
  }
  if (row.kind !== "server") return;

  if (!row.language && !row.title) {
    // Neither a language nor a title: nothing that can be matched in the next
    // episode. Logged because from the outside this is indistinguishable from
    // "not saved".
    writeInfoLog(
      "Series track memory: stream has no language or title, not stored",
      {
        seriesId: item.SeriesId,
        kind,
      },
    );
    return;
  }

  rememberSeriesTrack(
    item.SeriesId,
    kind === "audio"
      ? {
          audioLang: row.language,
          audioTitle: row.title,
          audioIndex: row.streamIndex,
          audioOrdinal: row.languageOrdinal,
        }
      : {
          subtitleLang: row.language,
          subtitleTitle: row.title,
          subtitleIndex: row.streamIndex,
          subtitleOrdinal: row.languageOrdinal,
        },
  );
}

export function rememberSeriesTrack(
  seriesId: string,
  patch: Partial<Omit<SeriesTrackMemory, "updatedAt">>,
): void {
  const all = readAll();
  all[seriesId] = { ...all[seriesId], ...patch, updatedAt: Date.now() };
  const ids = Object.keys(all);
  if (ids.length > MAX_SERIES) {
    const oldest = ids
      .sort((a, b) => (all[a].updatedAt ?? 0) - (all[b].updatedAt ?? 0))
      .slice(0, ids.length - MAX_SERIES);
    for (const id of oldest) {
      delete all[id];
    }
  }
  storage.set(STORAGE_KEY, JSON.stringify(all));
}
