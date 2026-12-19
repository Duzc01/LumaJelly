import { fireEvent, render, screen } from "@testing-library/react-native";
import { QueryWrapper } from "@/test-utils/queryWrapper";
import { TVWatchingHub } from "./TVWatchingHub";

const mockPush = jest.fn();
const mockOpenServerItem = jest.fn();
const mockShowOptions = jest.fn();
const mockShowItemActions = jest.fn();
const mockGetContinueWatching = jest.fn();
const mockGetItems = jest.fn();

jest.mock("@/hooks/useAppRouter", () => ({
  __esModule: true,
  default: () => ({ push: mockPush }),
}));
jest.mock("@/hooks/useTVOptionModal", () => ({
  useTVOptionModal: () => ({ showOptions: mockShowOptions }),
}));
jest.mock("@/hooks/useTVItemActionModal", () => ({
  useTVItemActionModal: () => ({ showItemActions: mockShowItemActions }),
}));
jest.mock("@/hooks/useMultiServerSessions", () => ({
  useMultiServerSessions: () => ({
    servers: [
      {
        key: "srv-1",
        serverUrl: "https://media.example.com",
        serverName: "Home",
        userId: "user-1",
        username: "Alice",
        isCurrent: true,
        api: { basePath: "https://media.example.com" },
      },
    ],
    openServerItem: mockOpenServerItem,
  }),
}));
jest.mock("@/utils/library/continueWatching", () => ({
  getContinueWatching: (...args: unknown[]) => mockGetContinueWatching(...args),
  lastPlayedTime: () => 0,
}));
jest.mock("@jellyfin/sdk/lib/utils/api", () => ({
  getLibraryApi: () => ({
    getItems: (...args: unknown[]) => mockGetItems(...args),
  }),
}));
jest.mock("@/components/tv/TVPosterCard", () => {
  const { Pressable, Text } = jest.requireActual("react-native");
  return {
    TVPosterCard: ({
      item,
      onPress,
    }: {
      item: { Name?: string };
      onPress: () => void;
    }) => (
      <Pressable onPress={onPress}>
        <Text>{item.Name}</Text>
      </Pressable>
    ),
  };
});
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
  mockOpenServerItem.mockReset();
  mockGetContinueWatching.mockResolvedValue([
    { Id: "ep-1", Type: "Episode", Name: "Pilot" },
  ]);
  mockGetItems.mockResolvedValue({
    data: { Items: [{ Id: "fav-1", Type: "Movie", Name: "Favorite Film" }] },
  });
});

test("switches between Continue Watching and Favorites segments on TV", async () => {
  await render(
    <QueryWrapper>
      <TVWatchingHub />
    </QueryWrapper>,
  );

  expect(await screen.findByText("Pilot")).toBeTruthy();

  await fireEvent.press(screen.getByText("tabs.favorites"));
  expect(await screen.findByText("Favorite Film")).toBeTruthy();
});
