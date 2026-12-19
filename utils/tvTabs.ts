import type { Settings } from "@/utils/atoms/settings";

type WatchlistSettings = Partial<
  Pick<Settings, "streamyStatsServerUrl" | "hideWatchlistsTab">
>;

/** Watchlists come from Streamystats, and the user can hide them. */
export const showsWatchlists = (settings?: WatchlistSettings | null) =>
  Boolean(settings?.streamyStatsServerUrl) && !settings?.hideWatchlistsTab;

// The phone bar has room for four tabs and gathers the rest in More. The TV
// bar runs along the top of the screen with room for every section, where More
// would only add a click, so favorites, watchlists and settings stay tabs.
// Their TV-only groups sort after `(home)`, as every tab group must: see
// .claude/learned-facts/shared-route-from-outside-tabs-lands-in-first-group.md.
const TV_TAB_GROUPS = [
  "(home)",
  "(libraries)",
  "(watching)",
  "(more)",
] as const;

export type TVTabGroup = (typeof TV_TAB_GROUPS)[number];

export const tvTabGroups = (_watchlists?: boolean): TVTabGroup[] => [
  ...TV_TAB_GROUPS,
];

export const isTVTabGone = (
  currentTab: string | undefined,
  watchlists?: boolean,
): boolean =>
  (TV_TAB_GROUPS as readonly string[]).includes(currentTab ?? "") &&
  !(tvTabGroups(watchlists) as string[]).includes(currentTab ?? "");
