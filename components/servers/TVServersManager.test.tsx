import { fireEvent, render, screen } from "@testing-library/react-native";
import { QueryWrapper } from "@/test-utils/queryWrapper";
import type { SavedServer } from "@/utils/secureCredentials";
import { TVServersManager } from "./TVServersManager";

const mockPush = jest.fn();
const mockShowOptions = jest.fn();
let mockSavedServers: SavedServer[] = [];

jest.mock("@/hooks/useAppRouter", () => ({
  __esModule: true,
  default: () => ({ push: mockPush }),
}));
jest.mock("@/hooks/useTVOptionModal", () => ({
  useTVOptionModal: () => ({ showOptions: mockShowOptions }),
}));
jest.mock("@/providers/JellyfinProvider", () => {
  const { atom } = jest.requireActual("jotai");
  return {
    apiAtom: atom({ basePath: "https://public.example.com" }),
    userAtom: atom({ Id: "u-pub", Name: "PublicUser" }),
    useJellyfin: () => ({
      loginWithSavedCredential: jest.fn(),
      logout: jest.fn(),
    }),
  };
});
jest.mock("@/hooks/useMultiServerSessions", () => ({
  useMultiServerSessions: () => ({
    savedServers: mockSavedServers,
    ensureCurrentAccountSaved: jest.fn().mockResolvedValue(undefined),
    refreshSavedServers: jest.fn(),
  }),
}));
jest.mock("@/utils/secureCredentials", () => ({
  ...jest.requireActual("@/utils/secureCredentials"),
  loadSavedServers: jest.fn().mockResolvedValue([]),
  setAccountPrivate: jest.fn(),
  removeSavedAccount: jest.fn(),
  removeSavedServer: jest.fn(),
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

const SAVED_SERVERS: SavedServer[] = [
  {
    address: "https://public.example.com",
    name: "Public Server",
    accounts: [
      {
        userId: "u-pub",
        username: "PublicUser",
        securityType: "none",
        savedAt: 1,
      },
      {
        userId: "u-sec",
        username: "HiddenUser",
        securityType: "none",
        savedAt: 2,
        isPrivate: true,
      },
    ],
  },
];

beforeEach(() => {
  mockPush.mockReset();
  mockShowOptions.mockReset();
  mockSavedServers = SAVED_SERVERS;
});

test("hides private accounts by default, unlocks after 7 title presses, and opens add-server", async () => {
  await render(
    <QueryWrapper>
      <TVServersManager />
    </QueryWrapper>,
  );

  expect(await screen.findByText("Public Server")).toBeTruthy();
  expect(screen.queryByText("Public Server (PublicUser)")).toBeNull();
  expect(screen.queryByText("Public Server (HiddenUser)")).toBeNull();

  const title = screen.getByTestId("tv-servers-title");
  for (let count = 0; count < 7; count += 1) {
    await fireEvent.press(title);
  }

  expect(
    await screen.findByTestId("tv-servers-private-mode-banner"),
  ).toBeTruthy();
  expect(await screen.findByText("Public Server (HiddenUser)")).toBeTruthy();

  await fireEvent.press(screen.getByText("servers.add_server"));
  expect(mockPush).toHaveBeenCalledWith("/(auth)/add-server");
});

test("opens concise primary-only action labels without sublabels when pressing a server card", async () => {
  await render(
    <QueryWrapper>
      <TVServersManager />
    </QueryWrapper>,
  );

  const title = screen.getByTestId("tv-servers-title");
  for (let count = 0; count < 7; count += 1) {
    await fireEvent.press(title);
  }

  await fireEvent.press(await screen.findByText("Public Server (HiddenUser)"));

  expect(mockShowOptions).toHaveBeenCalledTimes(1);
  const call = mockShowOptions.mock.calls[0][0];
  expect(call.title).toBe("Public Server (HiddenUser)");
  expect(call.options.map((option: { label: string }) => option.label)).toEqual(
    [
      "servers.tap_to_switch",
      "servers.tv_action_show_temp_public",
      "servers.tv_action_make_public",
      "common.delete",
    ],
  );
  for (const option of call.options) {
    expect(option.sublabel).toBeUndefined();
  }
});
