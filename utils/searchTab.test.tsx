import { render } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { stubReactNative } from "@/test-utils/reactNative";
import { eventBus } from "@/utils/eventBus";

jest.mock("@/components/tv/TVNavBar", () => ({ TVNavBar: () => null }));
jest.mock("@/components/navigation/FloatingTabBar", () => ({
  createFloatingTabBarBridge: () => ({}),
  FloatingTabBarBridgeSync: () => null,
  FloatingTabBarHost: () => null,
}));
jest.mock("expo-blur", () => ({
  BlurTargetView: ({ children }: { children?: ReactNode }) => children,
}));
jest.mock("react-native-edge-to-edge", () => ({
  SystemBars: () => null,
}));

const mockTabScreens: Record<
  string,
  {
    name: string;
    options?: Record<string, unknown>;
    listeners?: { tabPress?: () => void };
  }
> = {};

// The unit config maps expo-router to a stub with no navigators. The layout
// renders a Stack on TV and a Redirect, which none of these tests look at, and
// redirects from the group's own route: these tests sit on the Home tab.
jest.mock("expo-router", () => {
  const Tabs = ({ children }: { children?: ReactNode }) => children;
  Tabs.Screen = (props: {
    name: string;
    options?: Record<string, unknown>;
    listeners?: { tabPress?: () => void };
  }) => {
    mockTabScreens[props.name] = props;
    return null;
  };
  return {
    ...jest.requireActual("@/test-utils/expoRouterModule"),
    Redirect: () => null,
    Stack: () => null,
    Tabs,
    useSegments: () => ["(auth)", "(tabs)", "(home)"],
  };
});
jest.mock("@/utils/atoms/settings", () => ({
  useSettings: () => ({ settings: {} }),
}));
jest.mock("@/components/music/MiniPlayerBar", () => ({
  MiniPlayerBar: () => null,
}));
jest.mock("@/components/music/MusicPlaybackEngine", () => ({
  MusicPlaybackEngine: () => null,
}));

// The native tab bar is not in Jest: a stand-in that keeps the props each
// trigger was given.
const mockTriggers: Record<string, Record<string, unknown>> = {};
jest.mock("expo-router/native-tabs", () => {
  const Trigger = ({
    children,
    ...props
  }: {
    name: string;
    children?: ReactNode;
  }) => {
    mockTriggers[props.name] = props;
    return null;
  };
  Trigger.Label = () => null;
  Trigger.Icon = () => null;
  const NativeTabs = ({ children }: { children?: ReactNode }) => children;
  NativeTabs.Trigger = Trigger;
  return { NativeTabs };
});

const renderTabs = async () => {
  const TabsLayout = jest.requireActual("@/app/(auth)/(tabs)/_layout").default;
  await render(<TabsLayout />);
  return {
    nativeSearch: mockTriggers["(search)"],
    floatingSearch: mockTabScreens["(search)"],
    floatingWatching: mockTabScreens["(watching)"],
  };
};

beforeEach(() => {
  for (const name of Object.keys(mockTriggers)) delete mockTriggers[name];
  for (const name of Object.keys(mockTabScreens)) delete mockTabScreens[name];
  stubReactNative();
});

describe("the Search tab", () => {
  // Phone replaces the bottom Search tab with Watching and opens Search from
  // Home's header, keeping Search hidden in the floating bar.
  test("hides Search and registers Watching in the floating phone bar", async () => {
    const emitSpy = jest.spyOn(eventBus, "emit");
    const { floatingSearch, floatingWatching, nativeSearch } =
      await renderTabs();
    expect(nativeSearch).toBeUndefined();
    expect(floatingSearch?.options?.href).toBeNull();
    expect(floatingWatching).toBeDefined();
    floatingWatching.listeners?.tabPress?.();
    expect(emitSpy).toHaveBeenCalledWith("scrollToTop");
    emitSpy.mockRestore();
  });

  test("stays a plain labelled tab on TV", async () => {
    stubReactNative({ isTV: true });
    const { nativeSearch, floatingSearch } = await renderTabs();
    expect(floatingSearch).toBeUndefined();
    expect(nativeSearch.role).toBeUndefined();
    expect(nativeSearch.prominent).toBe(false);
  });
});
