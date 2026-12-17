import { fireEvent, render, screen } from "@testing-library/react-native";
import { getDefaultStore } from "jotai";
import { MoreMenu } from "@/components/more/MoreMenu";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";

const mockPush = jest.fn();
const mockOpenSyncPlay = jest.fn();
const mockPresentOutputPicker = jest.fn();
let mockSettings: Record<string, unknown> = {};
let mockSyncPlay: {
  available: boolean;
  enabled: boolean;
  group: { GroupName?: string } | null;
} = { available: false, enabled: false, group: null };

jest.mock("@/hooks/useAppRouter", () => ({
  __esModule: true,
  default: () => ({ push: mockPush }),
}));
jest.mock("@/providers/JellyfinProvider", () => {
  const { atom } = jest.requireActual("jotai");
  return {
    apiAtom: atom({ basePath: "https://example.com" }),
    userAtom: atom({ Id: "user-1" }),
  };
});
jest.mock("@/providers/OfflineModeProvider", () => ({
  useOfflineMode: () => false,
}));
jest.mock("@/providers/SyncPlayProvider", () => ({
  useSyncPlay: () => mockSyncPlay,
}));
jest.mock("@/hooks/useSyncPlaySheet", () => ({
  useSyncPlaySheet: () => mockOpenSyncPlay,
}));
jest.mock("@/modules/mpv-player/src/cast", () => ({
  presentOutputPicker: (...args: unknown[]) => mockPresentOutputPicker(...args),
  useRemoteTarget: () => ({ state: "idle" }),
}));
jest.mock("@/utils/cast/measureInWindow", () => ({
  measureInWindow: jest
    .fn()
    .mockResolvedValue({ x: 0, y: 0, width: 10, height: 10 }),
  nativeTagOf: () => 1,
}));
jest.mock("@/utils/cast/playingHere", () => ({
  musicPlayingHere: jest.fn().mockResolvedValue(false),
}));
jest.mock("@/utils/atoms/settings", () => ({
  useSettings: () => ({ settings: mockSettings }),
}));
// The links have their own spec, utils/customLinks.test.tsx: here only
// whether the menu shows them.
jest.mock("@/components/more/CustomLinksGroup", () => {
  const { Text } = jest.requireActual("react-native");
  return { CustomLinksGroup: () => <Text>custom links</Text> };
});
// The TV rows carry focus animation the menu has nothing to do with.
jest.mock("@/components/tv", () => {
  const { Pressable, Text } = jest.requireActual("react-native");
  return {
    TVSectionHeader: ({ title }: { title: string }) => <Text>{title}</Text>,
    TVSettingsRow: ({
      label,
      onPress,
    }: {
      label: string;
      onPress: () => void;
    }) => (
      <Pressable onPress={onPress}>
        <Text>{label}</Text>
      </Pressable>
    ),
  };
});
jest.mock("@/constants/TVTypography", () => ({
  useScaledTVTypography: () => ({ title: 40 }),
}));

const STREAMYSTATS = { streamyStatsServerUrl: "https://stats.example.com" };

beforeEach(() => {
  mockPush.mockReset();
  mockOpenSyncPlay.mockReset();
  mockPresentOutputPicker.mockReset();
  mockSettings = {};
  mockSyncPlay = { available: false, enabled: false, group: null };
  getDefaultStore().set(apiAtom, { basePath: "https://example.com" } as never);
  getDefaultStore().set(userAtom, { Id: "user-1" } as never);
});

describe("More menu, phone", () => {
  test("opens each row in the More tab", async () => {
    getDefaultStore().set(userAtom, {
      Id: "admin",
      Policy: { IsAdministrator: true },
    } as never);
    mockSettings = STREAMYSTATS;
    await render(<MoreMenu />);

    for (const [label, href] of [
      ["home.downloads.downloads_title", "/(auth)/downloads"],
      ["tabs.favorites", "/(auth)/(tabs)/(more)/favorites"],
      ["watchlists.title", "/(auth)/(tabs)/(more)/watchlists"],
      ["servers.title", "/(auth)/(tabs)/(more)/servers"],
      ["home.sessions.title", "/(auth)/(tabs)/(more)/sessions"],
      ["tabs.settings", "/(auth)/(tabs)/(more)/settings"],
    ]) {
      await fireEvent.press(screen.getByText(label));
      expect(mockPush).toHaveBeenLastCalledWith(href);
    }
  });

  // The rows that used to be tabs keep the settings that hid those tabs.
  test("shows watchlists with a Streamystats server, unless they are hidden", async () => {
    const view = await render(<MoreMenu />);
    expect(screen.queryByText("watchlists.title")).toBeNull();
    await view.unmount();

    mockSettings = STREAMYSTATS;
    const shown = await render(<MoreMenu />);
    expect(screen.getByText("watchlists.title")).toBeTruthy();
    await shown.unmount();

    mockSettings = { ...STREAMYSTATS, hideWatchlistsTab: true };
    await render(<MoreMenu />);
    expect(screen.queryByText("watchlists.title")).toBeNull();
  });

  test("shows the server's links only when they are turned on", async () => {
    const view = await render(<MoreMenu />);
    expect(screen.queryByText("custom links")).toBeNull();
    await view.unmount();

    mockSettings = { showCustomMenuLinks: true };
    await render(<MoreMenu />);
    expect(screen.getByText("custom links")).toBeTruthy();
  });

  // Sessions was a header button on Home that only administrators had.
  test("shows sessions to an administrator only", async () => {
    const view = await render(<MoreMenu />);
    expect(screen.queryByText("home.sessions.title")).toBeNull();
    await view.unmount();

    getDefaultStore().set(userAtom, {
      Id: "admin",
      Policy: { IsAdministrator: true },
    } as never);
    await render(<MoreMenu />);
    expect(screen.getByText("home.sessions.title")).toBeTruthy();
  });

  test("includes Downloads, Cast, and SyncPlay entries moved from the Home header", async () => {
    mockSyncPlay = { available: true, enabled: false, group: null };
    await render(<MoreMenu />);

    expect(screen.getByText("home.downloads.downloads_title")).toBeTruthy();
    expect(screen.getByText("cast.output.title")).toBeTruthy();
    expect(screen.getByText("syncplay.title")).toBeTruthy();

    await fireEvent.press(screen.getByText("syncplay.title"));
    expect(mockOpenSyncPlay).toHaveBeenCalledTimes(1);
  });
});
