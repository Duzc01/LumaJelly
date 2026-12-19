import { fireEvent, render, screen } from "@testing-library/react-native";
import { getDefaultStore } from "jotai";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import { TVMoreMenu } from "./TVMoreMenu";

const mockPush = jest.fn();
const mockOpenSyncPlay = jest.fn();
let mockSettings: Record<string, unknown> = {};
let mockSyncPlay = {
  available: false,
  enabled: false,
  group: null as { GroupName?: string } | null,
};

jest.mock("@/hooks/useAppRouter", () => ({
  __esModule: true,
  default: () => ({ push: mockPush }),
}));
jest.mock("@/providers/JellyfinProvider", () => {
  const { atom } = jest.requireActual("jotai");
  return {
    apiAtom: atom({ basePath: "https://media.example.com" }),
    userAtom: atom({ Id: "user-1", Name: "Alice" }),
  };
});
jest.mock("@/providers/SyncPlayProvider", () => ({
  useSyncPlay: () => mockSyncPlay,
}));
jest.mock("@/hooks/useSyncPlaySheet", () => ({
  useSyncPlaySheet: () => mockOpenSyncPlay,
}));
jest.mock("@/utils/atoms/settings", () => ({
  ...jest.requireActual("@/test-utils/settings").makeSettingsModule(),
  useSettings: () => ({ settings: mockSettings }),
}));
jest.mock("@/constants/TVTypography", () => ({
  useScaledTVTypography: () => ({
    display: 56,
    title: 34,
    heading: 26,
    body: 24,
    callout: 18,
  }),
}));
jest.mock("@/components/tv/hooks/useTVFocusAnimation", () => ({
  useTVFocusAnimation: () => ({
    focused: false,
    handleFocus: jest.fn(),
    handleBlur: jest.fn(),
    animatedStyle: {},
  }),
}));

const RN = jest.requireActual("react-native");
Object.defineProperty(RN, "TVFocusGuideView", {
  value: RN.View,
  configurable: true,
});

beforeEach(() => {
  mockPush.mockReset();
  mockOpenSyncPlay.mockReset();
  mockSettings = {};
  mockSyncPlay = { available: false, enabled: false, group: null };
  getDefaultStore().set(apiAtom, {
    basePath: "https://media.example.com",
  } as never);
  getDefaultStore().set(userAtom, { Id: "user-1", Name: "Alice" } as never);
});

test("renders TV More cards aligned with phone and navigates to search, favorites, servers, and settings", async () => {
  await render(<TVMoreMenu />);

  expect(screen.getByTestId("tv-more-title")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("tv-more-search"));
  expect(mockPush).toHaveBeenCalledWith("/(auth)/search");

  await fireEvent.press(screen.getByTestId("tv-more-favorites"));
  expect(mockPush).toHaveBeenCalledWith("/(auth)/favorites");

  await fireEvent.press(screen.getByTestId("tv-more-servers"));
  expect(mockPush).toHaveBeenCalledWith("/(auth)/servers");

  await fireEvent.press(screen.getByTestId("tv-more-settings"));
  expect(mockPush).toHaveBeenCalledWith("/(auth)/settings");
});
