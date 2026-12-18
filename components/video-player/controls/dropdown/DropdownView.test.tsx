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

test("includes cast entry in More menu with connection state and invokes onOpenCast", async () => {
  const onOpenCast = jest.fn();
  await render(
    <DropdownView
      onOpenCast={onOpenCast}
      castConnected={true}
      castDeviceName='Living Room TV'
    />,
  );

  const castItem = mockItems.find((item) => item.id === "cast");
  expect(castItem).toBeDefined();
  expect(castItem?.type).toBe("action");
  if (castItem?.type === "action") {
    expect(castItem.selected).toBe(true);
    expect(castItem.value).toBe("Living Room TV");
    expect(castItem.icon).toBe("tv");
    castItem.onPress();
  }
  expect(onOpenCast).toHaveBeenCalledTimes(1);
});

test("omits cast entry when onOpenCast is not provided", async () => {
  await render(<DropdownView />);
  expect(mockItems.find((item) => item.id === "cast")).toBeUndefined();
});

test("includes DLNA entry in More menu with active device name and invokes onOpenDlna", async () => {
  const onOpenDlna = jest.fn();
  await render(
    <DropdownView
      onOpenCast={jest.fn()}
      onOpenDlna={onOpenDlna}
      dlnaDeviceName='Xiaomi TV'
    />,
  );

  const dlnaItem = mockItems.find((item) => item.id === "dlna");
  expect(dlnaItem).toBeDefined();
  expect(dlnaItem?.type).toBe("action");
  if (dlnaItem?.type === "action") {
    expect(dlnaItem.selected).toBe(true);
    expect(dlnaItem.value).toBe("Xiaomi TV");
    expect(dlnaItem.icon).toBe("radio");
    dlnaItem.onPress();
  }
  expect(onOpenDlna).toHaveBeenCalledTimes(1);
  expect(mockItems.filter((item) => item.id === "cast-divider")).toHaveLength(
    1,
  );
});

test("omits DLNA entry when onOpenDlna is not provided", async () => {
  await render(<DropdownView />);
  expect(mockItems.find((item) => item.id === "dlna")).toBeUndefined();
});
