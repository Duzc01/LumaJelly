import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { atom, createStore, Provider } from "jotai";
import type { ReactNode } from "react";
import { stubReactNative } from "@/test-utils/reactNative";
import { WatchingHub } from "./WatchingHub";

const mockApiAtom = atom<{ basePath: string } | null>(null);
const mockUserAtom = atom<{ Id: string } | null>(null);
const mockRouterPush = jest.fn();
const mockSetPage = jest.fn();
let capturedOnPageSelected:
  | ((event: { nativeEvent: { position: number } }) => void)
  | undefined;

jest.mock("react-native-pager-view", () => {
  const { createElement, forwardRef, useImperativeHandle } = require("react");
  const { View } = require("react-native");
  const MockPagerView = forwardRef(
    (
      {
        children,
        onPageSelected,
        ...rest
      }: {
        children?: ReactNode;
        onPageSelected?: (event: { nativeEvent: { position: number } }) => void;
      },
      ref: unknown,
    ) => {
      capturedOnPageSelected = onPageSelected;
      useImperativeHandle(ref, () => ({
        setPage: mockSetPage,
      }));
      return createElement(View, rest, children);
    },
  );
  return {
    __esModule: true,
    default: MockPagerView,
  };
});

jest.mock("@/hooks/useAppRouter", () => ({
  __esModule: true,
  default: () => ({
    push: mockRouterPush,
  }),
}));

jest.mock("@/components/PlatformDropdown", () => {
  const { createElement } = require("react");
  const { Pressable, Text, View } = require("react-native");
  return {
    PlatformDropdown: ({
      trigger,
      groups,
    }: {
      trigger?: ReactNode;
      groups: Array<{
        options: Array<{
          label: string;
          value?: string;
          onPress?: () => void;
        }>;
      }>;
    }) =>
      createElement(
        View,
        null,
        trigger,
        ...groups.flatMap((group) =>
          group.options.map((option) =>
            createElement(
              Pressable,
              {
                key: String(option.value ?? option.label),
                testID: `watching-filter-option-${option.value}`,
                onPress: option.onPress,
              },
              createElement(Text, null, option.label),
            ),
          ),
        ),
      ),
  };
});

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

jest.mock("@/components/home/Favorites", () => {
  const { createElement } = require("react");
  const { Text } = require("react-native");
  return {
    Favorites: ({ mediaFilter }: { mediaFilter?: string }) =>
      createElement(
        Text,
        { testID: "favorites-view" },
        `Favorites:${mediaFilter ?? "all"}`,
      ),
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
  mockRouterPush.mockReset();
  mockSetPage.mockReset();
  capturedOnPageSelected = undefined;
  mockGetResumeItems.mockResolvedValue({
    data: {
      Items: [
        {
          Id: "movie-1",
          Name: "Dune",
          Type: "Movie",
          UserData: { LastPlayedDate: "2026-12-17T10:00:00Z" },
        },
      ],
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
          UserData: { LastPlayedDate: "2026-12-16T10:00:00Z" },
        },
      ],
    },
  });
});

describe("WatchingHub", () => {
  test("renders top header, 2-segment glass capsule, merged continue list, search navigation, and media filter", async () => {
    await renderWatchingHub();

    expect(screen.getByTestId("watching-header-title")).toBeTruthy();
    expect(screen.getByText("watching.header_title")).toBeTruthy();
    expect(screen.getByTestId("watching-header-search")).toBeTruthy();
    expect(screen.getByTestId("watching-header-filter")).toBeTruthy();

    expect(screen.getByTestId("watching-segment-capsule")).toBeTruthy();
    expect(screen.getByTestId("watching-segment-continue")).toBeTruthy();
    expect(screen.getByTestId("watching-segment-favorites")).toBeTruthy();
    expect(screen.queryByTestId("watching-segment-nextUp")).toBeNull();
    expect(screen.queryByTestId("watching-segment-upcoming")).toBeNull();
    expect(screen.getByText("tabs.favorites")).toBeTruthy();

    expect(await screen.findByText("Dune")).toBeTruthy();
    expect(await screen.findByText("Severance")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("watching-header-search"));
    expect(mockRouterPush).toHaveBeenCalledWith(
      "/(auth)/(tabs)/(watching)/search",
    );

    await fireEvent.press(screen.getByTestId("watching-filter-option-movie"));
    expect(screen.getByTestId("watching-filter-active-dot")).toBeTruthy();
    expect(screen.getByText("Dune")).toBeTruthy();
    expect(screen.queryByText("Severance")).toBeNull();

    await fireEvent.press(screen.getByTestId("watching-filter-option-tv"));
    expect(screen.queryByText("Dune")).toBeNull();
    expect(screen.getByText("Severance")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("watching-segment-favorites"));
    expect(mockSetPage).toHaveBeenCalledWith(1);
    expect(screen.getByTestId("favorites-view")).toBeTruthy();
    expect(screen.getByText("Favorites:tv")).toBeTruthy();
  });

  test("syncs active capsule segment when swiping horizontally between pages", async () => {
    const { act } = require("@testing-library/react-native");
    await renderWatchingHub();

    expect(
      screen.getByTestId("watching-segment-continue").props.accessibilityState,
    ).toEqual({ selected: true });

    await act(async () => {
      capturedOnPageSelected?.({ nativeEvent: { position: 1 } });
    });

    expect(
      screen.getByTestId("watching-segment-favorites").props.accessibilityState,
    ).toEqual({ selected: true });
    expect(
      screen.getByTestId("watching-segment-continue").props.accessibilityState,
    ).toEqual({ selected: false });

    await act(async () => {
      capturedOnPageSelected?.({ nativeEvent: { position: 0 } });
    });

    expect(
      screen.getByTestId("watching-segment-continue").props.accessibilityState,
    ).toEqual({ selected: true });
  });
});
