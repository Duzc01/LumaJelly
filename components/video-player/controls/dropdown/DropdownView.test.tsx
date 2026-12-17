import { render } from "@testing-library/react-native";
import type { PlayerPopoverItem } from "@/components/video-player/controls/PlayerPopoverMenu";
import DropdownView from "./DropdownView";

let mockItems: PlayerPopoverItem[] = [];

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
// The real settings atom loads the screens that edit it.
jest.mock("@/utils/atoms/settings", () => ({
  useSettings: () => ({ settings: { subtitleSize: 1 }, pluginSettings: {} }),
}));

beforeEach(() => {
  mockItems = [];
});

test("only includes secondary actions not already exposed on the player chrome", async () => {
  await render(
    <DropdownView
      subtitleDelay={-0.5}
      onSubtitleDelayChange={jest.fn()}
      onToggleTechnicalInfo={jest.fn()}
      onStartPictureInPicture={jest.fn(() => Promise.resolve())}
    />,
  );

  const ids = mockItems.map((item) => item.id);
  expect(ids).toEqual(
    expect.arrayContaining([
      "subtitle-scale",
      "subtitle-sync",
      "pip",
      "technical-info",
    ]),
  );
  for (const duplicateId of [
    "quality",
    "audio",
    "subtitles",
    "speed",
    "zoom-to-fill",
    "rotate-screen",
    "lock-controls",
    "episodes",
    "previous-item",
    "next-item",
    "chapters",
  ]) {
    expect(ids).not.toContain(duplicateId);
  }
});
