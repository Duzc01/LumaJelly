import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { apiAtom } from "@/providers/JellyfinProvider";
import { makeApi } from "@/test-utils/jellyfinApi";
import { createPerfWrapper } from "@/test-utils/queryWrapper";
import { TVEpisodeShelfOverlay } from "./TVEpisodeShelfOverlay";

jest.mock(
  "@/providers/JellyfinProvider",
  () =>
    jest.requireActual("@/test-utils/jellyfinProvider").jellyfinProviderModule,
);
jest.mock(
  "@/providers/DownloadProvider",
  () => jest.requireActual("@/test-utils/appProviders").downloadModule,
);
jest.mock("@/providers/OfflineModeProvider", () => ({
  useOfflineMode: () => false,
}));
jest.mock("@/components/common/ServerImage", () => ({ Image: "Image" }));

const episodes = Array.from(
  { length: 24 },
  (_, index): BaseItemDto => ({
    Id: `episode-${index + 1}`,
    Name: `Episode ${index + 1}`,
    Type: "Episode",
    SeriesId: "series",
    SeasonId: "season-2",
    ParentIndexNumber: 2,
    IndexNumber: index + 1,
  }),
);
const current = episodes[18]!;

test("opens the list at the current episode and stays clipped inside the shelf", async () => {
  const api = makeApi();
  api.mock.onGet(/\/Shows\/series\/Seasons(?:\?|$)/).reply(200, {
    Items: [
      { Id: "season-1", IndexNumber: 1 },
      { Id: "season-2", IndexNumber: 2 },
    ],
  });
  api.mock.onGet(/\/Shows\/series\/Episodes(?:\?|$)/).reply((request) => [
    200,
    {
      Items:
        (request.params?.seasonId ??
          new URL(request.url ?? "", api.basePath).searchParams.get(
            "seasonId",
          )) === "season-2"
          ? episodes
          : [
              {
                Id: "other-episode",
                Name: "Other season episode",
                Type: "Episode",
              },
            ],
    },
  ]);
  const selectEpisode = jest.fn();
  const { Wrapper } = createPerfWrapper((store) => store.set(apiAtom, api));

  await render(
    <TVEpisodeShelfOverlay
      item={current}
      onClose={jest.fn()}
      onSelectEpisode={selectEpisode}
    />,
    { wrapper: Wrapper },
  );

  expect(await screen.findByText("Episode 19")).toBeTruthy();
  expect(screen.queryByText("Episode 1")).toBeNull();
  expect(screen.getByTestId("tv-episode-shelf-list")).toHaveStyle({
    overflow: "hidden",
  });

  const firstSeasonTab = await screen.findByTestId("tv-player-season-1");
  const title = screen.getByText("common.episodes");
  const close = screen.getByRole("button", { name: "common.close" });
  const headerChildren = title.parent?.children ?? [];
  expect(headerChildren.indexOf(close)).toBe(headerChildren.indexOf(title) + 1);

  await fireEvent.press(firstSeasonTab);
  await fireEvent.press(await screen.findByText("Other season episode"));
  expect(selectEpisode).toHaveBeenCalledWith(
    expect.objectContaining({ Id: "other-episode" }),
  );
});
