import { fireEvent, render, screen } from "@testing-library/react-native";
import { EpisodeList } from "./EpisodeList";

jest.mock("@/providers/JellyfinProvider", () => {
  const { atom } = require("jotai");
  return { apiAtom: atom(null), userAtom: atom(null) };
});
jest.mock("@/providers/OfflineModeProvider", () => ({
  useOfflineMode: () => true,
}));
jest.mock("@/providers/DownloadProvider", () => ({
  useDownload: () => ({ getDownloadedItems: () => [] }),
}));
jest.mock("@/hooks/useControlsSafeAreaInsets", () => ({
  useControlsSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@/components/common/ServerImage", () => ({ Image: "Image" }));
jest.mock("@/components/series/SeasonDropdown", () => ({
  SeasonDropdown: () => null,
}));
jest.mock("@/components/cards/CardData", () => ({
  buildItemCards: () => [{ id: "next", title: "Next episode" }],
}));
jest.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    data:
      queryKey[0] === "episodes" ? [{ Id: "next", Name: "Next episode" }] : [],
  }),
}));

test("a drag ending on a row cannot select it, but the next tap can", async () => {
  const select = jest.fn();
  await render(
    <EpisodeList
      item={{ Id: "current" }}
      close={jest.fn()}
      goToItem={select}
    />,
  );
  const row = screen.getByText("Next episode");
  const list = screen.getByTestId("player-episode-list");
  await fireEvent(row, "touchStart");
  await fireEvent(list, "scrollBeginDrag", {
    nativeEvent: { contentOffset: { x: 0, y: 15 } },
  });
  await fireEvent.press(row);
  expect(select).not.toHaveBeenCalled();
  await fireEvent(row, "touchStart");
  await fireEvent.press(row);
  expect(select).toHaveBeenCalledWith(expect.objectContaining({ Id: "next" }));
});
