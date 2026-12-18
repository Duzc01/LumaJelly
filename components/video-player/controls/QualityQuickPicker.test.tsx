import { fireEvent, render, screen } from "@testing-library/react-native";
import { QualityQuickPicker } from "./QualityQuickPicker";

const mockSetParams = jest.fn();
let mockRouteParams: { bitrateValue?: string; playbackPosition?: string } = {
  bitrateValue: "max",
  playbackPosition: "0",
};

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockRouteParams,
}));

jest.mock("@/hooks/useAppRouter", () => ({
  __esModule: true,
  default: () => ({ setParams: mockSetParams }),
}));

jest.mock("@/providers/OfflineModeProvider", () => ({
  useOfflineMode: () => false,
}));

jest.mock("@/utils/atoms/settings", () => ({
  useSettings: () => ({
    settings: {
      defaultBitrate: { key: "Max", value: undefined },
    },
  }),
}));

jest.mock("@/utils/directPlayer/immersiveMode", () => ({
  setAndroidImmersiveMode: jest.fn(),
}));

jest.mock("./contexts/VideoContext", () => ({
  useVideoContext: () => ({
    getSubtitleDelay: () => 0,
  }),
}));

describe("QualityQuickPicker", () => {
  beforeEach(() => {
    mockSetParams.mockClear();
    mockRouteParams = { bitrateValue: "max", playbackPosition: "12345" };
  });

  it("disables the currently selected quality and prevents re-selecting it", async () => {
    const onBitrateChange = jest.fn();

    await render(
      <QualityQuickPicker
        item={{ Id: "movie-1", Type: "Movie" }}
        onBitrateChange={onBitrateChange}
      />,
    );

    await fireEvent.press(screen.getByTestId("header-quality-picker"));

    const originalOption = screen.getByText("item_card.quality_max");
    await fireEvent.press(originalOption);

    expect(onBitrateChange).not.toHaveBeenCalled();
    expect(mockSetParams).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText("8 Mb/s"));
    expect(onBitrateChange).toHaveBeenCalledTimes(1);
    expect(onBitrateChange).toHaveBeenCalledWith("8000000");
  });
});
