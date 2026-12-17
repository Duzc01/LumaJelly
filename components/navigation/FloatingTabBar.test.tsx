import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { type ComponentRef, createRef } from "react";
import { View } from "react-native";
import type {
  HyperOSGlassCapability,
  HyperOSGlassViewProps,
} from "@/modules/hyperos-glass";
import { stubReactNative } from "@/test-utils/reactNative";
import { FloatingTabBar, type FloatingTabBarProps } from "./FloatingTabBar";

let mockHyperOSCapability: HyperOSGlassCapability = "none";
let capturedHyperOSProps: HyperOSGlassViewProps | null = null;
let capturedBlurProps: Record<string, unknown> | null = null;

jest.mock("@/modules/hyperos-glass", () => {
  const { createElement } = require("react");
  const { View: RNView } = require("react-native");
  const MockHyperOSGlassView = (props: HyperOSGlassViewProps) => {
    capturedHyperOSProps = props;
    return createElement(RNView, { testID: "hyperos-native-glass" });
  };
  return {
    getHyperOSGlassCapability: () => mockHyperOSCapability,
    getHyperOSGlassView: () =>
      mockHyperOSCapability === "none" ? null : MockHyperOSGlassView,
    isHyperOSGlassAvailable: () => mockHyperOSCapability !== "none",
  };
});

jest.mock("expo-blur", () => {
  const { createElement } = require("react");
  const { View: RNView } = require("react-native");
  return {
    BlurView: ({
      children,
      ...rest
    }: {
      children?: React.ReactNode;
      blurMethod?: string;
      testID?: string;
    }) => {
      capturedBlurProps = rest;
      return createElement(RNView, rest, children);
    },
    BlurTargetView: ({ children }: { children?: React.ReactNode }) => children,
  };
});

jest.mock("expo-glass-effect", () => ({
  GlassView: ({ children }: { children?: React.ReactNode }) => children,
  isLiquidGlassAvailable: () => false,
  isGlassEffectAPIAvailable: () => false,
}));

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
}));

function makeTabBarProps(
  overrides?: Partial<FloatingTabBarProps>,
): FloatingTabBarProps {
  const routes = [
    { key: "home-key", name: "(home)", state: { key: "home-stack", index: 1 } },
    { key: "libraries-key", name: "(libraries)" },
    { key: "watching-key", name: "(watching)" },
    { key: "more-key", name: "(more)" },
    { key: "search-key", name: "(search)" },
    { key: "tv-fav-key", name: "(tv-favorites)" },
    { key: "index-key", name: "index" },
  ];
  const homeDispatch = jest.fn();
  return {
    state: { index: 0, routes },
    descriptors: {
      "home-key": {
        navigation: { dispatch: homeDispatch },
        options: { title: "Home" },
      },
      "libraries-key": { options: { title: "Library" } },
      "watching-key": { options: { title: "Watching" } },
      "more-key": {
        options: { title: "More", tabBarButtonTestID: "more-tab" },
      },
      "search-key": { options: { title: "Search", href: null } },
      "tv-fav-key": { options: { title: "Favorites", href: null } },
      "index-key": { options: { href: null } },
    },
    emitter: {
      emit: jest.fn(() => ({ defaultPrevented: false })),
    },
    navigateToTab: jest.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  mockHyperOSCapability = "none";
  capturedHyperOSProps = null;
  capturedBlurProps = null;
  stubReactNative();
});

afterEach(() => {
  stubReactNative();
});

describe("FloatingTabBar", () => {
  test("renders only the four phone tabs and keeps the more-tab testID", async () => {
    await render(<FloatingTabBar {...makeTabBarProps()} />);

    expect(screen.getByText("Home")).toBeTruthy();
    expect(screen.getByText("Library")).toBeTruthy();
    expect(screen.getByText("Watching")).toBeTruthy();
    expect(screen.getByText("More")).toBeTruthy();
    expect(screen.getByTestId("more-tab")).toBeTruthy();
    expect(screen.queryByText("Search")).toBeNull();
    expect(screen.queryByText("Favorites")).toBeNull();
  });

  test("navigates to an unselected tab and pops nested stack on active tab re-press", async () => {
    const props = makeTabBarProps();
    await render(<FloatingTabBar {...props} />);

    await fireEvent.press(screen.getByText("Watching"));
    expect(props.emitter?.emit).toHaveBeenCalledWith({
      type: "tabPress",
      target: "watching-key",
      canPreventDefault: true,
    });
    expect(props.navigateToTab).toHaveBeenCalledWith("watching-key");

    await fireEvent.press(screen.getByText("Home"));
    expect(
      props.descriptors["home-key"].navigation?.dispatch,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "POP_TO_TOP",
        target: "home-stack",
      }),
    );
  });

  test("uses flat native HyperOS frosted blur without curved liquid-glass bevel on Xiaomi Android devices", async () => {
    stubReactNative({ OS: "android", isTV: false });
    mockHyperOSCapability = "liquid-glass";

    await render(<FloatingTabBar {...makeTabBarProps()} />);

    expect(screen.getByTestId("hyperos-native-glass")).toBeTruthy();
    expect(capturedHyperOSProps?.preferLiquidGlass).toBe(false);
    expect(capturedHyperOSProps?.cornerRadius).toBe(28);

    await act(async () => {
      capturedHyperOSProps?.onModeChange?.({
        nativeEvent: { mode: "none" },
      });
    });

    expect(screen.queryByTestId("hyperos-native-glass")).toBeNull();
  });

  test("falls back to Android BlurView with blurTarget on non-HyperOS Android devices", async () => {
    stubReactNative({ OS: "android", isTV: false });
    mockHyperOSCapability = "none";
    const blurTarget = createRef<ComponentRef<typeof View>>();

    await render(<FloatingTabBar {...makeTabBarProps({ blurTarget })} />);

    expect(capturedBlurProps?.blurMethod).toBe("dimezisBlurViewSdk31Plus");
    expect(capturedBlurProps?.blurTarget).toBe(blurTarget);
    expect(screen.queryByTestId("hyperos-native-glass")).toBeNull();
  });
});
