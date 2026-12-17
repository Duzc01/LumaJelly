import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { atom, createStore, Provider } from "jotai";
import type { ReactNode } from "react";
import { stubReactNative } from "@/test-utils/reactNative";
import { WatchingHub } from "./WatchingHub";

const mockApiAtom = atom<{ basePath: string } | null>(null);
const mockUserAtom = atom<{ Id: string } | null>(null);

jest.mock("@/providers/JellyfinProvider", () => ({
  get apiAtom() {
    return mockApiAtom;
  },
  get userAtom() {
    return mockUserAtom;
  },
}));

const mockGetResumeItems = jest.fn();
const mockGetNextUp = jest.fn();

jest.mock("@jellyfin/sdk/lib/utils/api", () => ({
  getLibraryApi: () => ({
    getResumeItems: (...args: unknown[]) => mockGetResumeItems(...args),
  }),
  getShowApi: () => ({
    getNextUp: (...args: unknown[]) => mockGetNextUp(...args),
  }),
}));

jest.mock("expo-blur", () => {
  const { createElement } = require("react");
  const { View: RNView } = require("react-native");
  return {
    BlurTargetView: ({ children }: { children?: ReactNode }) => children,
    BlurView: ({
      children,
      ...rest
    }: {
      children?: ReactNode;
      testID?: string;
    }) => createElement(RNView, rest, children),
  };
});

jest.mock("expo-glass-effect", () => ({
  GlassView: ({ children }: { children?: ReactNode }) => children,
  isLiquidGlassAvailable: () => false,
  isGlassEffectAPIAvailable: () => false,
}));

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock("expo-linear-gradient", () => {
  const { createElement } = require("react");
  const { View } = require("react-native");
  return {
    LinearGradient: (props: Record<string, unknown>) =>
      createElement(View, props),
  };
});

jest.mock("@/modules/hyperos-glass", () => ({
  getHyperOSGlassCapability: () => "none",
  getHyperOSGlassView: () => null,
  isHyperOSGlassAvailable: () => false,
}));

jest.mock("@/components/upcoming/Upcoming", () => {
  const { createElement } = require("react");
  const { Text } = require("react-native");
  return {
    Upcoming: () =>
      createElement(Text, { testID: "upcoming-view" }, "Upcoming"),
  };
});

jest.mock("@/components/home/Favorites", () => {
  const { createElement } = require("react");
  const { Text } = require("react-native");
  return {
    Favorites: () =>
      createElement(Text, { testID: "favorites-view" }, "Favorites"),
  };
});

jest.mock("@/hooks/useItemActionSheet", () => ({
  useItemActionSheet: () => jest.fn(),
}));

jest.mock("@/components/common/ItemActionSheetHost", () => ({
  ItemActionSheetHost: () => null,
}));

jest.mock("@/components/cards/Card", () => {
  const { createElement } = require("react");
  const { Text } = require("react-native");
  return {
    Card: ({ card }: { card: { title: string } }) =>
      createElement(Text, null, card.title),
  };
});

jest.mock("@/hooks/useRevalidatePlaybackProgressCache", () => ({
  useInvalidatePlaybackProgressCache: () => jest.fn(() => Promise.resolve()),
}));

function renderWatchingHub() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const store = createStore();
  store.set(mockApiAtom, { basePath: "https://example.com" });
  store.set(mockUserAtom, { Id: "user-1" });

  return render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <WatchingHub />
      </QueryClientProvider>
    </Provider>,
  );
}

beforeEach(() => {
  stubReactNative();
  mockGetResumeItems.mockReset();
  mockGetNextUp.mockReset();
  mockGetResumeItems.mockResolvedValue({
    data: {
      Items: [{ Id: "movie-1", Name: "Dune", Type: "Movie" }],
    },
  });
  mockGetNextUp.mockResolvedValue({
    data: {
      Items: [
        {
          Id: "ep-1",
          Name: "Pilot",
          SeriesName: "Severance",
          Type: "Episode",
        },
      ],
    },
  });
});

describe("WatchingHub", () => {
  test("renders top glass capsule with 4 segments and switches across Continue, Next Up, Upcoming, and Favorites", async () => {
    await renderWatchingHub();

    expect(screen.getByTestId("watching-segment-capsule")).toBeTruthy();
    expect(screen.getByTestId("watching-segment-continue")).toBeTruthy();
    expect(screen.getByTestId("watching-segment-nextUp")).toBeTruthy();
    expect(screen.getByTestId("watching-segment-upcoming")).toBeTruthy();
    expect(screen.getByTestId("watching-segment-favorites")).toBeTruthy();
    expect(screen.getByText("tabs.favorites")).toBeTruthy();

    expect(await screen.findByText("Dune")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("watching-segment-nextUp"));
    expect(await screen.findByText("Severance")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("watching-segment-upcoming"));
    expect(screen.getByTestId("upcoming-view")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("watching-segment-favorites"));
    expect(screen.getByTestId("favorites-view")).toBeTruthy();
  });
});
