// Each tab that can open a watchlist registers its create and edit sheets as
// modals. The routing spec (utils/tabRoutes.test.ts) stubs every layout, so a
// registration gone would leave it green while the form opens as a plain page.
import { render } from "@testing-library/react-native";
import type { ComponentType, ReactNode } from "react";
import { requireOnPlatform } from "@/test-utils/reactNative";

type ScreenProps = {
  name: string;
  options?: {
    presentation?: string;
    headerShown?: boolean;
    headerTransparent?: boolean;
    headerStyle?: { backgroundColor?: string };
    headerShadowVisible?: boolean;
    headerBlurEffect?: string;
    animation?: string;
    contentStyle?: { backgroundColor?: string };
  };
};

const mockScreens: ScreenProps[] = [];

jest.mock("expo-router", () => {
  const Stack = ({ children }: { children?: ReactNode }) => children;
  Stack.Screen = (props: ScreenProps) => {
    mockScreens.push(props);
    return null;
  };
  return { Stack };
});
// What the layouts draw in their headers, never rendered here.
jest.mock("@/components/cast/OutputButton", () => ({
  OutputButton: () => null,
}));
jest.mock("@/components/syncplay/SyncPlayButton", () => ({
  SyncPlayButton: () => null,
}));
jest.mock("@/components/home/HomeServerSwitcher", () => ({
  HomeServerSwitcher: () => null,
}));
jest.mock("@/components/PlatformDropdown", () => ({
  PlatformDropdown: () => null,
}));
jest.mock("@/hooks/useAppRouter", () => ({
  __esModule: true,
  default: () => ({ push: jest.fn() }),
}));
jest.mock("@/hooks/useWatchlists", () => ({
  useStreamystatsEnabled: () => true,
}));
jest.mock("@/utils/atoms/settings", () => ({
  useSettings: () => ({
    settings: { libraryOptions: {} },
    updateSettings: jest.fn(),
    pluginSettings: undefined,
  }),
}));

const LAYOUTS: Record<string, () => ComponentType> = {
  "(home)": () => require("@/app/(auth)/(tabs)/(home)/_layout").default,
  "(libraries)": () =>
    require("@/app/(auth)/(tabs)/(libraries)/_layout").default,
  "(watching)": () => require("@/app/(auth)/(tabs)/(watching)/_layout").default,
  "(search)": () => require("@/app/(auth)/(tabs)/(search)/_layout").default,
  "(more)": () => require("@/app/(auth)/(tabs)/(more)/_layout").default,
  "(tv-watchlists)": () =>
    require("@/app/(auth)/(tabs)/(tv-watchlists)/_layout").default,
};

describe("rootSecondaryScreenOptions", () => {
  test("opens the watchlist create and edit sheets as modals on the root stack", () => {
    const {
      rootSecondaryScreenOptions,
    } = require("@/components/stacks/NestedTabPageStack");
    const screens = rootSecondaryScreenOptions((key: string) => key);
    expect(screens["(auth)/watchlists/create"]?.presentation).toBe("modal");
    expect(screens["(auth)/watchlists/edit/[watchlistId]"]?.presentation).toBe(
      "modal",
    );
  });

  test("registers secondary screens with transparent headers", () => {
    const { rootSecondaryScreenOptions } = requireOnPlatform(
      { OS: "ios", isTV: false },
      () => require("@/components/stacks/NestedTabPageStack"),
    );
    const screens = rootSecondaryScreenOptions((key: string) => key);
    expect(Object.keys(screens).length).toBeGreaterThan(0);
    for (const options of Object.values(screens) as ScreenProps["options"][]) {
      expect(options?.headerTransparent).toBe(true);
      expect(options?.headerStyle).toEqual({
        backgroundColor: "transparent",
      });
      expect(options?.headerShadowVisible).toBe(false);
      expect(options?.headerBlurEffect).toBe("none");
    }
  });
});

const TV_LAYOUTS: Record<string, () => ComponentType> = {
  "(tv-favorites)": () =>
    require("@/app/(auth)/(tabs)/(tv-favorites)/_layout").default,
  "(tv-settings)": () =>
    require("@/app/(auth)/(tabs)/(tv-settings)/_layout").default,
  "(tv-watchlists)": () =>
    require("@/app/(auth)/(tabs)/(tv-watchlists)/_layout").default,
};

// A visible header bar makes UINavigationController frame the stack at the
// bar's height first, then relayout full-screen — the upward jump on mount.
describe("tv tab index screens", () => {
  beforeEach(() => {
    mockScreens.length = 0;
  });

  test.each(Object.keys(TV_LAYOUTS))(
    "%s registers index without a navigation bar",
    async (tab) => {
      const Layout = TV_LAYOUTS[tab]();
      await render(<Layout />);

      const index = mockScreens.find((screen) => screen.name === "index");
      expect(index?.options?.headerShown).toBe(false);
      expect(index?.options?.headerTransparent).toBe(true);
    },
  );

  test("stackScreenOptions hides the header on TV", () => {
    const options = requireOnPlatform(
      { OS: "ios", isTV: true },
      () =>
        require("@/components/stacks/NestedTabPageStack").stackScreenOptions,
    );
    expect(options.headerShown).toBe(false);
    expect(options.headerTransparent).toBe(true);
  });
});

describe("transparent navigation headers", () => {
  beforeEach(() => {
    mockScreens.length = 0;
  });

  test.each(["ios", "android"] as const)(
    "stackScreenOptions and commonScreenOptions are fully transparent on %s phone",
    (os) => {
      const { stackScreenOptions, commonScreenOptions } = requireOnPlatform(
        { OS: os, isTV: false },
        () => require("@/components/stacks/NestedTabPageStack"),
      );
      for (const options of [stackScreenOptions, commonScreenOptions]) {
        expect(options.headerTransparent).toBe(true);
        expect(options.headerStyle).toEqual({ backgroundColor: "transparent" });
        expect(options.headerShadowVisible).toBe(false);
        expect(options.headerBlurEffect).toBe("none");
        expect(options.headerBackground).toBeUndefined();
      }
      expect(stackScreenOptions.contentStyle).toEqual({
        backgroundColor: "#101114",
      });
      if (os === "android") {
        expect(stackScreenOptions.animation).toBe("ios_from_right");
      } else {
        expect(stackScreenOptions.animation).toBeUndefined();
      }
    },
  );

  test.each([
    "(home)",
    "(libraries)",
    "(watching)",
    "(search)",
    "(more)",
  ] as const)(
    "%s registers all screens with transparent headers",
    async (tab) => {
      const Layout = LAYOUTS[tab]();
      await render(<Layout />);

      expect(mockScreens.length).toBeGreaterThan(0);
      for (const screen of mockScreens) {
        expect(screen.options?.headerTransparent).toBe(true);
        expect(screen.options?.headerStyle).toEqual({
          backgroundColor: "transparent",
        });
        expect(screen.options?.headerShadowVisible).toBe(false);
        expect(screen.options?.headerBlurEffect).toBe("none");
      }
    },
  );
});
