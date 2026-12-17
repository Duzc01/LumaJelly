import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import type { SharedValue } from "react-native-reanimated";
import { BottomControls } from "@/components/video-player/controls/BottomControls";
import { CenterControls } from "@/components/video-player/controls/CenterControls";
import { HeaderControls } from "@/components/video-player/controls/HeaderControls";
import { makeSharedValue } from "@/test-utils/reanimated";

const mockBack = jest.fn();
const mockLockOrientation = jest.fn(() => Promise.resolve());

jest.mock(
  "react-native-safe-area-context",
  () => jest.requireActual("react-native-safe-area-context/jest/mock").default,
);
jest.mock(
  "react-native-reanimated",
  () => jest.requireActual("@/test-utils/reanimated").reanimatedModule,
);
jest.mock(
  "react-native-awesome-slider",
  () => jest.requireActual("@/test-utils/playerControlsNative").sliderModule,
);
jest.mock("@/hooks/useAppRouter", () => ({
  __esModule: true,
  default: () => ({
    back: mockBack,
    push: jest.fn(),
    replace: jest.fn(),
    setParams: jest.fn(),
  }),
}));
jest.mock("@/hooks/useHaptic", () => ({
  useHaptic: () => jest.fn(),
}));
jest.mock("@/hooks/useOrientation", () => ({
  useOrientation: () => ({
    orientation: 1,
    lockOrientation: mockLockOrientation,
  }),
}));
jest.mock("@/utils/atoms/settings", () => ({
  useSettings: () => ({
    settings: {
      rewindSkipTime: 10,
      forwardSkipTime: 30,
      subtitleSize: 1,
    },
    pluginSettings: {},
  }),
}));
jest.mock("@/providers/OfflineModeProvider", () => ({
  useOfflineMode: () => false,
}));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ audioIndex: "1", subtitleIndex: "-1" }),
}));
jest.mock("@/components/video-player/controls/contexts/VideoContext", () => ({
  useVideoContext: () => ({ subtitleTracks: [], audioTracks: [] }),
}));
jest.mock("@/components/video-player/controls/contexts/PlayerContext", () => ({
  usePlayerContext: () => ({ downloadedItem: null }),
}));
jest.mock("@/providers/GlobalModalProvider", () => ({
  useGlobalModal: () => ({
    showModal: jest.fn(),
    hideModal: jest.fn(),
    isVisible: false,
  }),
}));
jest.mock("@/components/video-player/controls/dropdown/DropdownView", () => ({
  __esModule: true,
  default: () => null,
}));

const movieItem: BaseItemDto = {
  Id: "movie-1",
  Name: "Blade Runner",
  Type: "Movie",
};

const shared = (value: number) =>
  makeSharedValue(value) as unknown as SharedValue<number>;

describe("Player control bar layout & touch bounds", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("HeaderControls does not use position:absolute on its root and responds to presses", async () => {
    const onToggleTechnicalInfo = jest.fn();
    const onZoomToggle = jest.fn();
    const { toJSON } = await render(
      <HeaderControls
        item={movieItem}
        showControls={true}
        switchOnEpisodeMode={jest.fn()}
        goToPreviousItem={jest.fn()}
        goToNextItem={jest.fn()}
        isZoomedToFill={false}
        onZoomToggle={onZoomToggle}
        onToggleTechnicalInfo={onToggleTechnicalInfo}
        playMethod='DirectPlay'
      />,
    );

    const tree = toJSON() as { props: { style?: any; pointerEvents?: string } };
    const rootStyle = StyleSheet.flatten(tree.props.style);
    expect(rootStyle?.position).not.toBe("absolute");
    expect(tree.props.pointerEvents).toBe("auto");
    expect(rootStyle?.paddingTop).toBeGreaterThanOrEqual(16);

    await fireEvent.press(screen.getByLabelText("common.close"));
    expect(mockBack).toHaveBeenCalledTimes(1);

    await fireEvent.press(
      screen.getByLabelText("player.menu.show_technical_info"),
    );
    expect(onToggleTechnicalInfo).toHaveBeenCalledTimes(1);
    expect(screen.getByText("HW+")).toBeTruthy();
  });

  test("BottomControls does not use position:absolute on its root and responds to play/pause", async () => {
    const togglePlay = jest.fn();
    const { toJSON } = await render(
      <BottomControls
        item={movieItem}
        durationMs={600_000}
        showControls={true}
        isPlaying={true}
        togglePlay={togglePlay}
        isSliding={false}
        showRemoteBubble={false}
        currentTime={10_000}
        remainingTime={590_000}
        handleControlsInteraction={jest.fn()}
        min={shared(0)}
        max={shared(600_000)}
        effectiveProgress={shared(10_000)}
        cacheProgress={shared(30_000)}
        handleSliderStart={jest.fn()}
        handleSliderComplete={jest.fn()}
        handleSliderChange={jest.fn()}
        handleTouchStart={jest.fn()}
        handleTouchEnd={jest.fn()}
        seekTo={jest.fn()}
        trickPlayUrl={null}
        trickplayInfo={null}
        time={{ hours: 0, minutes: 0, seconds: 10 }}
      />,
    );

    const tree = toJSON() as { props: { style?: any; pointerEvents?: string } };
    const rootStyle = StyleSheet.flatten(tree.props.style);
    expect(rootStyle?.position).not.toBe("absolute");
    expect(tree.props.pointerEvents).toBe("auto");

    await fireEvent.press(screen.getByLabelText("Pause"));
    expect(togglePlay).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/ends_at/i)).toBeNull();
  });

  test("CenterControls keeps mobile center clean and keeps lock and speed controls tappable", async () => {
    const togglePlay = jest.fn();
    const onLockControls = jest.fn();
    const setPlaybackSpeed = jest.fn();
    const { toJSON } = await render(
      <CenterControls
        showControls={true}
        isPlaying={false}
        isBuffering={false}
        showAudioSlider={false}
        setShowAudioSlider={jest.fn()}
        togglePlay={togglePlay}
        handleSkipBackward={jest.fn()}
        handleSkipForward={jest.fn()}
        onLockControls={onLockControls}
        playbackSpeed={1.0}
        setPlaybackSpeed={setPlaybackSpeed}
      />,
    );

    const tree = toJSON() as { props: { style?: any; pointerEvents?: string } };
    const rootStyle = StyleSheet.flatten(tree.props.style);
    expect(rootStyle?.position).not.toBe("absolute");
    expect(rootStyle?.flex).toBe(1);

    // Mobile center stays uncluttered (play/pause lives in BottomControls)
    expect(screen.queryByLabelText("Play")).toBeNull();
    expect(screen.queryByLabelText("Pause")).toBeNull();
    expect(togglePlay).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText("player.lock_controls"));
    expect(onLockControls).toHaveBeenCalledTimes(1);

    const speedButtons = screen.getAllByLabelText("player.menu.speed");
    await fireEvent.press(speedButtons[0]);
    expect(setPlaybackSpeed).toHaveBeenCalledWith(1.25, expect.anything());
    expect(screen.getAllByText("1.0x").length).toBeGreaterThanOrEqual(1);
  });

  test("SpeedPill steps cleanly above 2.0x up to 3.0x", async () => {
    const setPlaybackSpeed = jest.fn();
    await render(
      <CenterControls
        showControls={true}
        isPlaying={true}
        isBuffering={false}
        showAudioSlider={false}
        setShowAudioSlider={jest.fn()}
        togglePlay={jest.fn()}
        handleSkipBackward={jest.fn()}
        handleSkipForward={jest.fn()}
        playbackSpeed={2.5}
        setPlaybackSpeed={setPlaybackSpeed}
      />,
    );

    const speedButtons = screen.getAllByLabelText("player.menu.speed");
    await fireEvent.press(speedButtons[0]);
    expect(setPlaybackSpeed).toHaveBeenCalledWith(2.75, expect.anything());
    expect(screen.getByText("2.5x")).toBeTruthy();
  });
});
