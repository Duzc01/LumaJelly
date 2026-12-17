import { renderHook } from "@testing-library/react-native";
import { HeaderHeightContext } from "expo-router/react-navigation";
import { createElement, type ReactNode } from "react";
import { stubReactNative } from "@/test-utils/reactNative";
import {
  useAndroidHeaderPadding,
  useTransparentHeaderHeight,
} from "./useTransparentHeaderPadding";

let mockTopInset = 32;

jest.mock("@/hooks/useSafeAreaInsets", () => ({
  useSafeAreaInsets: () => ({
    top: mockTopInset,
    right: 0,
    bottom: 24,
    left: 0,
  }),
}));

const withHeaderHeight =
  (value: number | undefined) =>
  ({ children }: { children?: ReactNode }) =>
    createElement(HeaderHeightContext.Provider, { value }, children);

describe("useTransparentHeaderPadding", () => {
  beforeEach(() => {
    mockTopInset = 32;
  });

  test("returns measured header height from HeaderHeightContext on Android", async () => {
    stubReactNative({ OS: "android", isTV: false });
    const { result } = await renderHook(() => useTransparentHeaderHeight(), {
      wrapper: withHeaderHeight(96),
    });
    expect(result.current).toBe(96);
  });

  test("falls back to top inset + 56 on Android when context is unset", async () => {
    stubReactNative({ OS: "android", isTV: false });
    mockTopInset = 34;
    const { result } = await renderHook(() => useTransparentHeaderHeight(), {
      wrapper: withHeaderHeight(undefined),
    });
    expect(result.current).toBe(90);
  });

  test("falls back to top inset on iOS when context is unset", async () => {
    stubReactNative({ OS: "ios", isTV: false });
    mockTopInset = 47;
    const { result } = await renderHook(() => useTransparentHeaderHeight(), {
      wrapper: withHeaderHeight(undefined),
    });
    expect(result.current).toBe(47);
  });

  test("returns 0 on TV", async () => {
    stubReactNative({ OS: "android", isTV: true });
    const { result: heightResult } = await renderHook(
      () => useTransparentHeaderHeight(),
      { wrapper: withHeaderHeight(104) },
    );
    const { result: padResult } = await renderHook(
      () => useAndroidHeaderPadding(12),
      { wrapper: withHeaderHeight(104) },
    );
    expect(heightResult.current).toBe(0);
    expect(padResult.current).toBe(0);
  });

  test("useAndroidHeaderPadding adds extra padding only on non-TV Android", async () => {
    stubReactNative({ OS: "android", isTV: false });
    const { result: androidResult } = await renderHook(
      () => useAndroidHeaderPadding(8),
      { wrapper: withHeaderHeight(88) },
    );
    expect(androidResult.current).toBe(96);

    stubReactNative({ OS: "ios", isTV: false });
    const { result: iosResult } = await renderHook(
      () => useAndroidHeaderPadding(8),
      { wrapper: withHeaderHeight(88) },
    );
    expect(iosResult.current).toBe(0);
  });
});
