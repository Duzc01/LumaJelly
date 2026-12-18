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
