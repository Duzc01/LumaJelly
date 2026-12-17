import { act, render } from "@testing-library/react-native";
import type { PlayerPopoverItem } from "@/components/video-player/controls/PlayerPopoverMenu";
import { router } from "@/test-utils/expoRouter";
import DropdownView from "./DropdownView";

let mockParams: Record<string, string> = {};
let mockOffline = false;
let mockItems: PlayerPopoverItem[] = [];
let mockSubtitleDelay = 0;

jest.mock("expo-router", () => ({
  ...jest.requireActual("@/test-utils/expoRouter").expoRouterModule,
  useLocalSearchParams: () => mockParams,
}));
jest.mock(
  "expo-router/react-navigation",
  () => jest.requireActual("@/test-utils/expoRouter").reactNavigationModule,
);
jest.mock("@/components/video-player/controls/PlayerPopoverMenu", () => ({
  PlayerPopoverMenu: ({ items }: { items: PlayerPopoverItem[] }) => {
    mockItems = items;
    return null;
  },
}));
jest.mock(
  "react-native-reanimated",
  () => jest.requireActual("@/test-utils/reanimated").reanimatedModule,
);
jest.mock("react-native-awesome-slider", () => ({ Slider: () => null }));
jest.mock("@gorhom/bottom-sheet", () => ({
  BottomSheetBackdrop: () => null,
  BottomSheetModal: () => null,
}));
jest.mock("../contexts/VideoContext", () => ({
  useVideoContext: () => ({
    subtitleTracks: [
      { name: "Disable", index: -1 },
      { name: "English", index: 2 },
    ],
    audioTracks: [{ name: "AAC", index: 1 }],
    getSubtitleDelay: () => mockSubtitleDelay,
  }),
}));
jest.mock("../contexts/PlayerContext", () => ({
  usePlayerContext: () => ({
    item: { Id: "item-1" },
    mediaSource: { Id: "source-1" },
    downloadedItem: {
      userData: {
        audioStreamIndex: 1,
        subtitleStreamIndex: 2,
        isTranscoded: false,
      },
    },
  }),
}));
jest.mock("@/providers/OfflineModeProvider", () => ({
  useOfflineMode: () => mockOffline,
}));
// The real settings atom loads the screens that edit it.
jest.mock("@/utils/atoms/settings", () => ({
  useSettings: () => ({ settings: { subtitleSize: 1 }, pluginSettings: {} }),
}));

const submenuItems = (id: string) => {
  const entry = mockItems.find(
    (item) => item.type === "submenu" && item.id === id,
  );
  return entry && entry.type === "submenu" ? entry.items : [];
};

const checked = (id: string) =>
  submenuItems(id)
    .filter((item) => item.type === "action" && item.selected)
    .map((item) => (item.type === "action" ? item.label : ""));

beforeEach(() => {
  mockItems = [];
  mockSubtitleDelay = 0;
});

// A download opens with blank track params, so the menu checked no audio row
// and no subtitle row, not even "Disable", while the player played the
// downloaded tracks.
test("checks the tracks a download was made with", async () => {
  mockOffline = true;
  mockParams = { itemId: "item-1", audioIndex: "", subtitleIndex: "" };
  await render(<DropdownView />);

  expect(checked("audio")).toEqual(["AAC"]);
  expect(checked("subtitles")).toEqual(["English"]);
});

test("checks the tracks the route asks for", async () => {
  mockOffline = false;
  mockParams = { itemId: "item-1", audioIndex: "1", subtitleIndex: "-1" };
  await render(<DropdownView />);

  expect(checked("audio")).toEqual(["AAC"]);
  expect(checked("subtitles")).toEqual(["Disable"]);
});

// A quality change reloads the same item, which keeps its subtitle delay as in
// the native player.
test("carries a delay picked before the retained quality choice runs in the same batch", async () => {
  mockOffline = false;
  mockParams = { itemId: "item-1", audioIndex: "1", subtitleIndex: "-1" };
  await render(
    <DropdownView
      subtitleDelay={0}
      onSubtitleDelayChange={(seconds) => {
        mockSubtitleDelay = seconds;
      }}
    />,
  );
  const option = submenuItems("quality")[0];
  if (option?.type !== "action") throw new Error("no quality option");
  const delay = submenuItems("subtitle-sync").find(
    (item) => item.type === "action" && item.label === "-0.5 s",
  );
  if (delay?.type !== "action") throw new Error("no delay option");

  await act(async () => {
    delay.onPress();
    option.onPress();
  });

  expect(router.replace).toHaveBeenCalledTimes(1);
  const [href] = router.replace.mock.calls[0];
  expect(
    new URLSearchParams(String(href).split("?")[1]).get("subtitleDelay"),
  ).toBe("-0.5");
});

test("restores all secondary player actions inside the More menu", async () => {
  mockOffline = false;
  mockParams = { itemId: "item-1", audioIndex: "1", subtitleIndex: "-1" };
  await render(
    <DropdownView
      playbackSpeed={1.25}
      setPlaybackSpeed={jest.fn()}
      subtitleDelay={0}
      onSubtitleDelayChange={jest.fn()}
      onToggleTechnicalInfo={jest.fn()}
      onToggleOrientation={jest.fn()}
      onOpenEpisodes={jest.fn()}
      onZoomToggle={jest.fn()}
      onStartPictureInPicture={jest.fn(() => Promise.resolve())}
      onLockControls={jest.fn()}
      onPreviousItem={jest.fn()}
      onNextItem={jest.fn()}
      chapters={[{ Name: "Intro", StartPositionTicks: 0 }]}
      onSeekToMs={jest.fn()}
    />,
  );

  const ids = mockItems.map((item) => item.id);
  expect(ids).toEqual(
    expect.arrayContaining([
      "quality",
      "audio",
      "subtitles",
      "subtitle-scale",
      "subtitle-sync",
      "speed",
      "zoom-to-fill",
      "pip",
      "rotate-screen",
      "lock-controls",
      "episodes",
      "previous-item",
      "next-item",
      "chapters",
      "technical-info",
    ]),
  );
});
