import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { resumeCards } from "./continueWatching";

const episode: BaseItemDto = {
  Type: "Episode",
  Name: "Pilot",
  UserData: { Key: "episode", PlayedPercentage: 30 },
};

test("keeps the server's order on ties, one card per season without a series id, and each standalone file", () => {
  const entries = [
    { ...episode, SeasonId: "a", Id: "ep1" },
    { ...episode, SeasonId: "a", Id: "ep2" },
    { ...episode, SeasonId: "b", Id: "ep3" },
    { ...episode, Id: "solo1" },
    { ...episode, Id: "solo2" },
    { ...episode, Id: "solo1" },
  ];
  expect(resumeCards(entries).map((item) => item.Id)).toEqual([
    "ep1",
    "ep3",
    "solo1",
    "solo2",
  ]);
});

test("a finished or unstarted record does not hide a real resume point", () => {
  const item = { ...episode, SeriesId: "a" };
  const resume = { ...item, Id: "resume" };
  expect(
    resumeCards([
      {
        ...item,
        Id: "finished",
        UserData: { Key: "end", PlayedPercentage: 100 },
      },
      {
        ...item,
        Id: "unstarted",
        UserData: { Key: "new", PlayedPercentage: 0 },
      },
      { ...item, Id: "virtual", LocationType: "Virtual" },
      resume,
    ]),
  ).toEqual([resume]);
});
