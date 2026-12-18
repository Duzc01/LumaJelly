import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { PLAYER_EDGE_INSETS, SKIP_OVERLAY_OFFSET } from "./constants";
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
});
