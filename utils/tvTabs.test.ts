import { isTVTabGone, showsWatchlists, tvTabGroups } from "./tvTabs";

describe("tvTabGroups", () => {
  test("matches the four primary phone tabs in order", () => {
    expect(tvTabGroups(true)).toEqual([
      "(home)",
      "(libraries)",
      "(watching)",
      "(more)",
    ]);
  });

  test("keeps the same four tabs regardless of watchlists visibility", () => {
    expect(tvTabGroups(false)).toEqual([
      "(home)",
      "(libraries)",
      "(watching)",
      "(more)",
    ]);
  });
});

describe("showsWatchlists", () => {
  test("needs a Streamystats server", () => {
    expect(showsWatchlists({ streamyStatsServerUrl: "https://stats" })).toBe(
      true,
    );
    expect(showsWatchlists({ streamyStatsServerUrl: "" })).toBe(false);
    expect(showsWatchlists(undefined)).toBe(false);
  });

  test("respects the setting that hides them", () => {
    expect(
      showsWatchlists({
        streamyStatsServerUrl: "https://stats",
        hideWatchlistsTab: true,
      }),
    ).toBe(false);
  });
});

describe("isTVTabGone", () => {
  test("is false for the tabs the bar always shows", () => {
    for (const tab of tvTabGroups(false)) {
      expect(isTVTabGone(tab, false)).toBe(false);
    }
  });

  test("ignores what is not one of the bar's groups", () => {
    expect(isTVTabGone("(tv-watchlists)", false)).toBe(false);
    expect(isTVTabGone(undefined, false)).toBe(false);
  });
});
