import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { storage } from "@/utils/mmkv";
import { getSkipIntroOutroConfig } from "@/utils/seriesSkipIntroOutro";
import { SkipIntroOutroPanel } from "./SkipIntroOutroPanel";

jest.mock("@expo/vector-icons", () => ({
  Ionicons: "Ionicons",
}));

jest.mock("react-native-reanimated", () => ({
  useSharedValue: (initial: number) => ({ value: initial }),
}));

jest.mock("react-native-awesome-slider", () => ({
  Slider: () => null,
}));

jest.mock("./PlayerSideDrawer", () => ({
  PlayerSideDrawer: ({
    children,
    title,
  }: {
    children: ReactNode;
    title: string;
  }) => {
    const { View } = require("react-native");
    return (
      <View testID='mock-side-drawer' accessibilityLabel={title}>
        {children}
      </View>
    );
  },
}));

const episodeItem: BaseItemDto = {
  Id: "ep-1",
  SeriesId: "series-1",
  SeasonId: "season-1",
  Type: "Episode",
};

describe("SkipIntroOutroPanel", () => {
  beforeEach(() => {
    storage.remove("seriesSkipIntroOutro.v1");
  });

  test("toggles intro/outro, captures current/remaining time, warns on invalid range, switches mode, and resets", async () => {
    const onClose = jest.fn();
    await render(
      <SkipIntroOutroPanel
        item={episodeItem}
        currentTimeMs={125_000}
        durationMs={2_500_000}
        onClose={onClose}
      />,
    );

    await fireEvent(
      screen.getByTestId("skip-intro-toggle"),
      "valueChange",
      true,
    );
    expect(screen.getByTestId("skip-intro-start-value")).toHaveTextContent(
      "00:00",
    );
    expect(screen.getByTestId("skip-intro-end-value")).toHaveTextContent(
      "01:30",
    );

    // Setting start to 02:05 (> 01:30) triggers invalid-range warning
    await fireEvent.press(screen.getByTestId("skip-intro-start-set-current"));
    expect(screen.getByTestId("skip-intro-start-value")).toHaveTextContent(
      "02:05",
    );
    expect(screen.getByTestId("skip-intro-invalid")).toBeTruthy();

    // Step end forward past start so range becomes valid again
    await fireEvent.press(screen.getByTestId("skip-intro-end-set-current"));
    await fireEvent.press(screen.getByTestId("skip-intro-end-plus-5"));
    expect(screen.getByTestId("skip-intro-end-value")).toHaveTextContent(
      "02:10",
    );
    expect(screen.queryByTestId("skip-intro-invalid")).toBeNull();

    // Enable outro and capture remaining time (clamped to 300s max = 05:00)
    await fireEvent(
      screen.getByTestId("skip-outro-toggle"),
      "valueChange",
      true,
    );
    await fireEvent.press(
      screen.getByTestId("skip-outro-duration-set-current"),
    );
    expect(screen.getByTestId("skip-outro-duration-value")).toHaveTextContent(
      "05:00",
    );

    // Switch mode to auto
    await fireEvent.press(screen.getByTestId("skip-mode-auto"));
    expect(getSkipIntroOutroConfig(episodeItem)).toMatchObject({
      skipIntro: true,
      introStartSec: 125,
      introEndSec: 130,
      skipOutro: true,
      outroDurationSec: 300,
      skipMode: "auto",
    });

    // Reset clears the saved per-season entry and restores defaults
    await fireEvent.press(screen.getByTestId("skip-intro-outro-reset"));
    expect(getSkipIntroOutroConfig(episodeItem)).toBeNull();
    expect(screen.getByTestId("skip-intro-toggle").props.value).toBe(false);
    expect(screen.queryByTestId("skip-intro-outro-reset")).toBeNull();
  });
});
