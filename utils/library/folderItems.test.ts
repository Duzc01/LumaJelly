import { buildItemCards } from "@/components/cards/CardData";
import { makeApi } from "@/test-utils/jellyfinApi";
import { fetchFolderPage, folderEntries } from "./folderItems";

test("paging advances by actual server rows when a virtual season expands", async () => {
  const api = makeApi();
  const folder = { Id: "parent", Path: "/media/Show" };
  api.mock.onGet(/\/Items\?/).reply(({ url }) => {
    const params = new URL(url!).searchParams;
    if (params.get("parentId") === "season") {
      return [200, { Items: [{ Id: "a" }, { Id: "b" }], TotalRecordCount: 2 }];
    }
    const items = [
      { Id: "season", Type: "Season", Path: "/media/Show/" },
      { Id: "c", Type: "Video", Name: "A loose file" },
    ];
    const start = Number(params.get("startIndex"));
    return [200, { Items: items.slice(start, start + 1), TotalRecordCount: 2 }];
  });
  const first = await fetchFolderPage(api, "user", folder, 0, 1);
  expect(first.entries.map((item) => item.Id)).toEqual(["a", "b"]);
  expect(first.next).toBe(1);
  const last = await fetchFolderPage(api, "user", folder, first.next!, 1);
  expect(last.next).toBeUndefined();
  expect(last.entries.map((item) => item.Id)).toEqual(["c"]);
});

test("a merged show cannot pull a file from another physical directory into this one", () => {
  const items = folderEntries(
    [
      { Id: "correct", Path: "/TV/Show/01.mkv" },
      { Id: "other", Path: "/TV/Show 2/01.mkv" },
      { Id: "hidden-path", Name: "No path provided" },
    ],
    { Type: "Series", Path: "/TV/Show/" },
  );
  expect(items.map((item) => item.Name)).toEqual([
    "01.mkv",
    "No path provided",
  ]);
});

test("a library can cover multiple roots with identically named folders", () => {
  const items = folderEntries(
    [
      { Id: "left", Type: "Series", Path: "/volume1/TV/Show" },
      { Id: "right", Type: "Series", Path: "/volume2/TV/Show" },
    ],
    { Type: "CollectionFolder", Path: "/config/root/default/TV" },
  );
  expect(items.map((item) => item.Id)).toEqual(["left", "right"]);
});

test("single-movie subdirectories appear as level-1 directories before showing the video file", () => {
  const root = {
    Type: "CollectionFolder",
    Path: "/config/root/default/Movies",
  } as const;
  const level1 = folderEntries(
    [
      {
        Id: "m1",
        Type: "Movie",
        Name: "Inception",
        Path: "/media/movies/Inception (2010)/Inception.mkv",
      },
      {
        Id: "m2",
        Type: "Movie",
        Name: "Dune",
        Path: "/media/movies/Dune (2021)/Dune.mkv",
      },
      {
        Id: "v1",
        Type: "Video",
        Name: "Clip",
        Path: "/media/movies/LooseClip.mp4",
      },
    ],
    root,
  );

  expect(level1.map((item) => ({ Name: item.Name, Type: item.Type }))).toEqual([
    { Name: "Inception (2010)", Type: "Folder" },
    { Name: "Dune (2021)", Type: "Folder" },
    { Name: "LooseClip.mp4", Type: "Video" },
  ]);

  const insideInception = folderEntries(
    level1[0].virtualChildren ?? [],
    level1[0],
  );
  expect(
    insideInception.map((item) => ({
      Id: item.Id,
      Name: item.Name,
      Type: item.Type,
    })),
  ).toEqual([{ Id: "m1", Name: "Inception.mkv", Type: "Video" }]);
});

test("expands FileSystem seasons without a path and preserves real subdirectories under a show", async () => {
  const api = makeApi();
  const show = { Id: "show", Type: "Series", Path: "/TV/Anime" } as const;
  api.mock.onGet(/\/Items\?/).reply(({ url }) => {
    const params = new URL(url!).searchParams;
    if (params.get("parentId") === "show") {
      return [
        200,
        {
          Items: [
            {
              Id: "season-no-path",
              Type: "Season",
              LocationType: "FileSystem",
              Name: "Season 1",
            },
          ],
          TotalRecordCount: 1,
        },
      ];
    }
    return [
      200,
      {
        Items: [
          {
            Id: "ep1",
            Type: "Episode",
            Name: "Episode 1",
            Path: "/TV/Anime/Disc 1/01.mkv",
          },
          {
            Id: "ep2",
            Type: "Episode",
            Name: "Episode 2",
            Path: "/TV/Anime/Disc 1/02.mkv",
          },
          {
            Id: "ep3",
            Type: "Episode",
            Name: "Episode 3",
            Path: "/TV/Anime/Disc 2/03.mkv",
          },
          {
            Id: "loose",
            Type: "Episode",
            Name: "PV",
            Path: "/TV/Anime/PV.mp4",
          },
        ],
        TotalRecordCount: 4,
      },
    ];
  });

  const page = await fetchFolderPage(api, "user", show, 0, 36);
  const levelInsideShow = folderEntries(page.entries, show);
  expect(
    levelInsideShow.map((item) => ({ Name: item.Name, Type: item.Type })),
  ).toEqual([
    { Name: "Disc 1", Type: "Folder" },
    { Name: "Disc 2", Type: "Folder" },
    { Name: "PV.mp4", Type: "Video" },
  ]);

  const disc1Files = folderEntries(
    levelInsideShow[0].virtualChildren ?? [],
    levelInsideShow[0],
  );
  expect(disc1Files.map((item) => item.Name)).toEqual(["01.mkv", "02.mkv"]);
});

test("normalizes directory and file card types so folder cards keep uniform artwork and files use their own images", () => {
  const api = makeApi();
  const entries = folderEntries(
    [
      {
        Id: "series-1",
        Type: "Series",
        IsFolder: true,
        Name: "Scraped Show",
        Path: "/TV/ShowDir",
        ImageTags: { Primary: "show-primary" },
        UserData: { Key: "series-1", Played: true, UnplayedItemCount: 0 },
      },
      {
        Id: "ep-1",
        Type: "Episode",
        Name: "Pilot",
        Path: "/TV/01.mkv",
        SeriesId: "series-1",
        SeriesName: "Scraped Show",
        SeriesPrimaryImageTag: "series-poster-tag",
        ImageTags: { Primary: "episode-frame-tag" },
        UserData: { Key: "ep-1", PlayedPercentage: 40 },
      },
    ],
    { Type: "CollectionFolder", Path: "/TV" },
  );

  const cards = buildItemCards(entries, { api, kind: "portrait" });
  expect(cards[0]).toMatchObject({
    id: "series-1",
    title: "ShowDir",
    subtitle: null,
    watched: false,
    unplayedCount: 0,
    aspectRatio: 1,
  });
  expect(cards[1]).toMatchObject({
    id: "ep-1",
    title: "01.mkv",
    subtitle: null,
    progress: 0.4,
    aspectRatio: 1,
  });
  expect(cards[1].imageUrl).toContain("/Items/ep-1/Images/Primary");
  expect(cards[1].imageUrl).toContain("tag=episode-frame-tag");
});
