import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Platform, StyleSheet } from "react-native";
import type { SharedValue } from "react-native-reanimated";
import { BottomControls } from "@/components/video-player/controls/BottomControls";
import { CenterControls } from "@/components/video-player/controls/CenterControls";
import { HeaderControls } from "@/components/video-player/controls/HeaderControls";
import { makeSharedValue } from "@/test-utils/reanimated";

const mockBack = jest.fn();
const mockLockOrientation = jest.fn(() => Promise.resolve());
const mockDropdownProps = jest.fn();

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
  default: (props: Record<string, unknown>) => {
    mockDropdownProps(props);
    return null;
  },
}));

const movieItem: BaseItemDto = {
  Id: "movie-1",
  Name: "Blade Runner",
  Type: "Movie",
};

const episodeItem: BaseItemDto = {
  Id: "ep-1",
  Name: "Glorious Purpose",
  Type: "Episode",
  ParentIndexNumber: 1,
  IndexNumber: 1,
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
    const startPictureInPicture = jest.fn(() => Promise.resolve());
    const { toJSON } = await render(
      <HeaderControls
        item={episodeItem}
        showControls={true}
        switchOnEpisodeMode={jest.fn()}
        goToPreviousItem={jest.fn()}
        goToNextItem={jest.fn()}
        isZoomedToFill={false}
        onZoomToggle={onZoomToggle}
        startPictureInPicture={startPictureInPicture}
        onToggleTechnicalInfo={onToggleTechnicalInfo}
        playMethod='DirectPlay'
      />,
    );

    const tree = toJSON() as { props: { style?: any; pointerEvents?: string } };
    const rootStyle = StyleSheet.flatten(tree.props.style);
    expect(rootStyle?.position).not.toBe("absolute");
    expect(tree.props.pointerEvents).toBe("auto");
    expect(rootStyle?.paddingTop).toBeGreaterThanOrEqual(8);
    expect(rootStyle?.paddingLeft).toBe(14);
    expect(rootStyle?.paddingRight).toBe(14);

    // Top-right rounded pill holds Zoom, Rotate (Android), Quality, and More (only non-duplicate actions live inside More)
    const rightPill = screen.getByTestId("header-right-pill");
    const rightPillStyle = StyleSheet.flatten(rightPill.props.style);
    expect(rightPillStyle?.borderRadius).toBe(21);
    expect(rightPillStyle?.backgroundColor).toBeTruthy();
    expect(screen.queryByLabelText("player.picture_in_picture")).toBeNull();
    expect(
      screen.queryByLabelText("player.menu.show_technical_info"),
    ).toBeNull();

    expect(mockDropdownProps).toHaveBeenCalledWith(
      expect.objectContaining({
        onToggleTechnicalInfo,
        onStartPictureInPicture: startPictureInPicture,
      }),
    );
    const dropdownCall = mockDropdownProps.mock.calls[0]?.[0] ?? {};
    expect(dropdownCall.onZoomToggle).toBeUndefined();
    expect(dropdownCall.onToggleOrientation).toBeUndefined();
    expect(dropdownCall.onLockControls).toBeUndefined();
    expect(dropdownCall.onOpenEpisodes).toBeUndefined();
    expect(dropdownCall.setPlaybackSpeed).toBeUndefined();

    // Tapping the Quality button opens a quality-only popover (no subtitles/audio)
    await fireEvent.press(screen.getByTestId("header-quality-picker"));
    expect(screen.getByText("player.menu.quality")).toBeTruthy();
    expect(screen.queryByText("player.menu.subtitles")).toBeNull();
    expect(screen.queryByText("player.menu.audio")).toBeNull();

    await fireEvent.press(screen.getByLabelText("common.close"));
    expect(mockBack).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByLabelText("Zoom to fill"));
    expect(onZoomToggle).toHaveBeenCalledTimes(1);

    expect(screen.getByText("HW+")).toBeTruthy();
  });

  test("Android HeaderControls places Rotate immediately left of Quality and fires lockOrientation", async () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, "OS", {
      value: "android",
      configurable: true,
    });
    try {
      const onManualOrientationChange = jest.fn();
      const { toJSON } = await render(
        <HeaderControls
          item={episodeItem}
          showControls={true}
          switchOnEpisodeMode={jest.fn()}
          goToPreviousItem={jest.fn()}
          goToNextItem={jest.fn()}
          isZoomedToFill={false}
          onZoomToggle={jest.fn()}
          onManualOrientationChange={onManualOrientationChange}
        />,
      );

      const rotateBtn = screen.getByTestId("header-rotate-button");
      const qualityBtn = screen.getByTestId("header-quality-picker");
      const serializedTree = JSON.stringify(toJSON());
      expect(serializedTree.indexOf("header-rotate-button")).toBeGreaterThan(
        -1,
      );
      expect(serializedTree.indexOf("header-quality-picker")).toBeGreaterThan(
        serializedTree.indexOf("header-rotate-button"),
      );
      expect(rotateBtn).toBeTruthy();
      expect(qualityBtn).toBeTruthy();

      await fireEvent.press(rotateBtn);
      expect(onManualOrientationChange).toHaveBeenCalledTimes(1);
      expect(mockLockOrientation).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(Platform, "OS", {
        value: originalOS,
        configurable: true,
      });
    }
  });

  test("BottomControls does not use position:absolute on its root and responds to play/pause", async () => {
    const togglePlay = jest.fn();
    const goToNextItem = jest.fn();
    const switchOnEpisodeMode = jest.fn();
    const { toJSON } = await render(
      <BottomControls
        item={episodeItem}
        durationMs={3_019_000}
        showControls={true}
        isPlaying={true}
        togglePlay={togglePlay}
        nextItem={movieItem}
        goToNextItem={goToNextItem}
        switchOnEpisodeMode={switchOnEpisodeMode}
        isSliding={false}
        showRemoteBubble={false}
        currentTime={5_000}
        remainingTime={3_014_000}
        handleControlsInteraction={jest.fn()}
        min={shared(0)}
        max={shared(3_019_000)}
        effectiveProgress={shared(5_000)}
        cacheProgress={shared(30_000)}
        handleSliderStart={jest.fn()}
        handleSliderComplete={jest.fn()}
        handleSliderChange={jest.fn()}
        handleTouchStart={jest.fn()}
        handleTouchEnd={jest.fn()}
        seekTo={jest.fn()}
        trickPlayUrl={null}
        trickplayInfo={null}
        time={{ hours: 0, minutes: 0, seconds: 5 }}
      />,
    );

    const tree = toJSON() as { props: { style?: any; pointerEvents?: string } };
    const rootStyle = StyleSheet.flatten(tree.props.style);
    expect(rootStyle?.position).not.toBe("absolute");
    expect(tree.props.pointerEvents).toBe("auto");
    expect(rootStyle?.paddingLeft).toBe(14);
    expect(rootStyle?.paddingRight).toBe(14);

    // Title prefix + elapsed on left + total duration on right of scrubber
    expect(screen.getByText("S1:E1: Glorious Purpose")).toBeTruthy();
    expect(screen.getByTestId("elapsed-time").props.children).toBe("00:05");
    expect(screen.getByTestId("duration-time").props.children).toBe("50:19");

    // Bottom-left and bottom-right rounded pill capsules
    const leftPillStyle = StyleSheet.flatten(
      screen.getByTestId("bottom-left-pill").props.style,
    );
    const rightPillStyle = StyleSheet.flatten(
      screen.getByTestId("bottom-right-pill").props.style,
    );
    expect(leftPillStyle?.borderRadius).toBe(21);
    expect(rightPillStyle?.borderRadius).toBe(21);

    await fireEvent.press(screen.getByLabelText("Pause"));
    expect(togglePlay).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByLabelText("player.next_episode"));
    expect(goToNextItem).toHaveBeenCalledWith({ isAutoPlay: false });

    await fireEvent.press(screen.getByLabelText("common.episodes"));
    expect(switchOnEpisodeMode).toHaveBeenCalledTimes(1);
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
    expect(screen.getAllByText("1.0×").length).toBeGreaterThanOrEqual(1);

    const leftPillStyle = StyleSheet.flatten(
      screen.getByTestId("center-left-pill").props.style,
    );
    const rightPillStyle = StyleSheet.flatten(
      screen.getByTestId("center-right-pill").props.style,
    );
    expect(leftPillStyle?.borderRadius).toBe(21);
    expect(rightPillStyle?.borderRadius).toBe(21);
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
    expect(screen.getByText("2.5×")).toBeTruthy();
  });
});
