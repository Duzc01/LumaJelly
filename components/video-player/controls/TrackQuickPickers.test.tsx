import { render } from "@testing-library/react-native";
import type { PlayerPopoverItem } from "./PlayerPopoverMenu";
import { TrackQuickPickers } from "./TrackQuickPickers";

const capturedMenus: Record<string, PlayerPopoverItem[]> = {};

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ audioIndex: "1", subtitleIndex: "2" }),
}));
jest.mock("@/providers/OfflineModeProvider", () => ({
  useOfflineMode: () => false,
}));
jest.mock("@/utils/atoms/settings", () => ({
  useSettings: () => ({ settings: { subtitleSize: 1.2 }, pluginSettings: {} }),
}));
jest.mock("./contexts/PlayerContext", () => ({
  usePlayerContext: () => ({ downloadedItem: null }),
}));
jest.mock("./contexts/VideoContext", () => ({
  useVideoContext: () => ({
    audioTracks: [{ index: 1, name: "English 5.1", setTrack: jest.fn() }],
    subtitleTracks: [
      { index: -1, name: "Off", setTrack: jest.fn() },
      { index: 2, name: "Chinese", setTrack: jest.fn() },
    ],
  }),
}));
jest.mock("./PlayerPopoverMenu", () => ({
  PlayerPopoverMenu: ({
    testID,
    items,
  }: {
    testID?: string;
    items: PlayerPopoverItem[];
  }) => {
    if (testID) capturedMenus[testID] = items;
    return null;
  },
}));

beforeEach(() => {
  for (const key of Object.keys(capturedMenus)) {
    delete capturedMenus[key];
  }
});

test("exposes audio DSP tools and subtitle search matching NativePlayer", async () => {
  const onAudioDelayChange = jest.fn();
  const onVolumeBoostChange = jest.fn();
  const onToggleDialogueBoost = jest.fn();
  const onToggleMonoAudio = jest.fn();
  const onOpenSubtitleScale = jest.fn();
  const onSubtitleDelayChange = jest.fn();
  const onOpenSubtitleSearch = jest.fn();

  await render(
    <TrackQuickPickers
      audioDelay={0.5}
      onAudioDelayChange={onAudioDelayChange}
      volumeBoostPercent={150}
      onVolumeBoostChange={onVolumeBoostChange}
      dialogueBoostEnabled={true}
      onToggleDialogueBoost={onToggleDialogueBoost}
      monoAudioEnabled={false}
      onToggleMonoAudio={onToggleMonoAudio}
      subtitleDelay={-0.25}
      onSubtitleDelayChange={onSubtitleDelayChange}
      onOpenSubtitleScale={onOpenSubtitleScale}
      onOpenSubtitleSearch={onOpenSubtitleSearch}
    />,
  );

  const audioMenu = capturedMenus["audio-quick-picker"] ?? [];
  const audioIds = audioMenu.map((item) => item.id);
  expect(audioIds).toEqual(
    expect.arrayContaining([
      "audio-1",
      "audio-sync",
      "volume-boost",
      "dialogue-boost",
      "mono-audio",
    ]),
  );

  const dialogueItem = audioMenu.find((item) => item.id === "dialogue-boost");
  if (dialogueItem?.type === "action") {
    expect(dialogueItem.selected).toBe(true);
    dialogueItem.onPress();
  }
  expect(onToggleDialogueBoost).toHaveBeenCalledTimes(1);

  const subMenu = capturedMenus["subtitle-quick-picker"] ?? [];
  const subIds = subMenu.map((item) => item.id);
  expect(subIds).toEqual(
    expect.arrayContaining([
      "sub--1",
      "sub-2",
      "sub-scale",
      "sub-sync",
      "sub-search",
    ]),
  );

  const searchItem = subMenu.find((item) => item.id === "sub-search");
  if (searchItem?.type === "action") {
    searchItem.onPress();
  }
  expect(onOpenSubtitleSearch).toHaveBeenCalledTimes(1);
});
