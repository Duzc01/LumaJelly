import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import {
  PLAYER_EDGE_INSETS,
  PLAYER_THEME,
  SKIP_OVERLAY_OFFSET,
} from "./constants";
import { SkipSegmentOverlay } from "./SkipSegmentOverlay";

jest.mock(
  "react-native-reanimated",
  () => jest.requireActual("@/test-utils/reanimated").reanimatedModule,
);
jest.mock("@/utils/atoms/settings", () =>
  jest.requireActual("@/test-utils/settings").makeSettingsModule(),
);

const props = {
  showSkipButton: true,
  skipButtonText: "Skip intro",
  showSkipCreditButton: false,
  hasContentAfterCredits: false,
  willShowNextEpisode: true,
  showNextEpisode: true,
  autoAdvanceNextEpisode: false,
  remainingTime: 30_000,
  isPlaying: false,
  itemId: "episode-1",
  nextIsEpisode: true,
  skipIntro: jest.fn(),
  skipCredit: jest.fn(),
  onNextEpisodeFinish: jest.fn(),
  onNextEpisodePress: jest.fn(),
  controlsVisible: false,
};

describe("SkipSegmentOverlay", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test("puts the skip pill on the left edge and keeps the countdown on the right", async () => {
    await render(<SkipSegmentOverlay {...props} />);

    const overlay = screen.getByTestId("skip-segment-overlay");
    const overlayStyle = StyleSheet.flatten(overlay.props.style);
    expect(overlayStyle?.position).toBe("absolute");
    expect(overlayStyle?.flexDirection).toBe("row");
    expect(overlayStyle?.justifyContent).toBe("space-between");
    expect(overlayStyle?.left).toBe(PLAYER_EDGE_INSETS.HORIZONTAL_MIN);
    expect(overlayStyle?.right).toBe(PLAYER_EDGE_INSETS.HORIZONTAL_MIN);
    expect(overlayStyle?.bottom).toBe(SKIP_OVERLAY_OFFSET.HIDDEN);

    // First child in a space-between row sits at the left edge, last at the right.
    const tree = JSON.stringify(screen.toJSON());
    const skipIndex = tree.indexOf("skip-segment-buttons");
    expect(skipIndex).toBeGreaterThan(-1);
    expect(skipIndex).toBeLessThan(tree.indexOf("player.next_episode"));
    expect(screen.getByText("Skip intro")).toBeTruthy();
  });

  test("keeps the segment label while the pill fades out", async () => {
    const { rerender } = await render(
      <SkipSegmentOverlay {...props} skipButtonText='Skip recap' />,
    );
    expect(screen.getByText("Skip recap")).toBeTruthy();

    // The active segment clears on tap, so the fallback label is already the
    // Intro one on the render that starts the fade.
    await rerender(
      <SkipSegmentOverlay
        {...props}
        showSkipButton={false}
        skipButtonText='Skip intro'
      />,
    );

    expect(screen.getByText("Skip recap")).toBeTruthy();
    expect(screen.queryByText("Skip intro")).toBeNull();
  });

  test("renders native-aligned next-episode card with thumbnail, metadata, play ring, and cancel action", async () => {
    const onNextEpisodePress = jest.fn();
    const onNextEpisodeCancel = jest.fn();
    await render(
      <SkipSegmentOverlay
        {...props}
        showSkipButton={false}
        autoAdvanceNextEpisode={true}
        remainingTime={7_000}
        isPlaying={true}
        nextTitle='The Variant'
        nextSubtitle='Loki · S1E2'
        nextImageUrl='https://jellyfin.example.com/Items/ep2/Images/Primary'
        onNextEpisodePress={onNextEpisodePress}
        onNextEpisodeCancel={onNextEpisodeCancel}
      />,
    );

    const cardStyle = StyleSheet.flatten(
      screen.getByTestId("next-episode-countdown-card").props.style,
    );
    expect(cardStyle?.borderRadius).toBe(16);
    expect(cardStyle?.padding).toBe(12);
    expect(cardStyle?.gap).toBe(12);
    expect(cardStyle?.backgroundColor).toBe(PLAYER_THEME.SURFACE);
    expect(cardStyle?.borderWidth).toBe(1);
    expect(cardStyle?.borderColor).toBe("rgba(255, 255, 255, 0.2)");

    const thumbStyle = StyleSheet.flatten(
      screen.getByTestId("next-episode-thumbnail").props.style,
    );
    expect(thumbStyle?.width).toBe(92);
    expect(thumbStyle?.height).toBe(52);
    expect(thumbStyle?.borderRadius).toBe(8);

    expect(screen.getByText("Loki · S1E2")).toBeTruthy();
    expect(screen.getByText("The Variant")).toBeTruthy();

    const playButton = screen.getByTestId("next-episode-play-button");
    const playStyle = StyleSheet.flatten(playButton.props.style);
    expect(playStyle?.width).toBe(44);
    expect(playStyle?.height).toBe(44);
    await fireEvent.press(playButton);
    expect(onNextEpisodePress).toHaveBeenCalledTimes(1);

    const cancelButton = screen.getByTestId("next-episode-cancel-button");
    const cancelStyle = StyleSheet.flatten(cancelButton.props.style);
    expect(cancelStyle?.width).toBe(36);
    expect(cancelStyle?.height).toBe(36);
    await fireEvent.press(cancelButton);
    expect(onNextEpisodeCancel).toHaveBeenCalledTimes(1);
  });
});
