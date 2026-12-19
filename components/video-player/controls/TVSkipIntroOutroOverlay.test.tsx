import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { storage } from "@/utils/mmkv";
import { getSkipIntroOutroConfig } from "@/utils/seriesSkipIntroOutro";
import { TVSkipIntroOutroOverlay } from "./TVSkipIntroOutroOverlay";

jest.mock("@expo/vector-icons", () => ({
  Ionicons: "Ionicons",
}));

jest.mock(
  "react-native-safe-area-context",
  () => jest.requireActual("react-native-safe-area-context/jest/mock").default,
);

const episodeItem: BaseItemDto = {
  Id: "tv-ep-1",
  SeriesId: "tv-series-1",
  SeasonId: "tv-season-1",
  Type: "Episode",
};

describe("TVSkipIntroOutroOverlay", () => {
  beforeEach(() => {
    storage.remove("seriesSkipIntroOutro.v1");
  });

  test("toggles intro/outro, steps and captures times, switches mode, and resets", async () => {
    const onClose = jest.fn();
    await render(
      <TVSkipIntroOutroOverlay
        item={episodeItem}
        currentTimeSec={125}
        durationSec={2500}
        onClose={onClose}
      />,
    );

    await fireEvent.press(screen.getByTestId("tv-skip-intro-toggle"));
    expect(screen.getByTestId("tv-skip-intro-start-value")).toHaveTextContent(
      "00:00",
    );
    expect(screen.getByTestId("tv-skip-intro-end-value")).toHaveTextContent(
      "01:30",
    );

    await fireEvent.press(
      screen.getByTestId("tv-skip-intro-start-set-current"),
    );
    expect(screen.getByTestId("tv-skip-intro-start-value")).toHaveTextContent(
      "02:05",
    );
    expect(screen.getByTestId("tv-skip-intro-invalid")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("tv-skip-intro-end-set-current"));
    await fireEvent.press(screen.getByTestId("tv-skip-intro-end-plus-5"));
    expect(screen.getByTestId("tv-skip-intro-end-value")).toHaveTextContent(
      "02:10",
    );
    expect(screen.queryByTestId("tv-skip-intro-invalid")).toBeNull();

    await fireEvent.press(screen.getByTestId("tv-skip-outro-toggle"));
    await fireEvent.press(
      screen.getByTestId("tv-skip-outro-duration-set-current"),
    );
    expect(
      screen.getByTestId("tv-skip-outro-duration-value"),
    ).toHaveTextContent("05:00");

    await fireEvent.press(screen.getByTestId("tv-skip-mode-auto"));
    const saved = getSkipIntroOutroConfig(episodeItem);
    expect(saved).not.toBeNull();
    expect(saved?.skipIntro).toBe(true);
    expect(saved?.introStartSec).toBe(125);
    expect(saved?.introEndSec).toBe(130);
    expect(saved?.skipOutro).toBe(true);
    expect(saved?.outroDurationSec).toBe(300);
    expect(saved?.skipMode).toBe("auto");

    await fireEvent.press(screen.getByTestId("tv-skip-intro-outro-reset"));
    const reset = getSkipIntroOutroConfig(episodeItem);
    expect(reset).toBeNull();

    await fireEvent.press(screen.getByTestId("tv-skip-intro-outro-close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
