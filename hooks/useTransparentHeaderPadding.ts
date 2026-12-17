import { HeaderHeightContext } from "expo-router/react-navigation";
import { createContext, useContext } from "react";
import { Platform } from "react-native";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";

const FallbackHeaderHeightContext = createContext<number | undefined>(
  undefined,
);

/**
 * Default Android native toolbar height when HeaderHeightContext has not
 * reported a measured value yet (matches NativeStackView's 56dp fallback).
 */
const ANDROID_FALLBACK_TOOLBAR_HEIGHT = 56;

/**
 * Top offset for content beneath a transparent native stack header.
 *
 * - On iOS, ScrollViews with `contentInsetAdjustmentBehavior="automatic"`
 *   reserve header space automatically, so scrolling content only needs this
 *   hook on Android (`useAndroidHeaderPadding`).
 * - Non-scrolling containers (such as TopTabs or plain Views) need the header
 *   height on both iOS and Android (`useTransparentHeaderHeight`).
 */
export function useTransparentHeaderHeight(): number {
  const headerHeight = useContext(
    HeaderHeightContext ?? FallbackHeaderHeightContext,
  );
  const insets = useSafeAreaInsets();
  if (Platform.isTV) return 0;
  if (typeof headerHeight === "number" && headerHeight > 0) {
    return headerHeight;
  }
  if (Platform.OS === "android") {
    return insets.top + ANDROID_FALLBACK_TOOLBAR_HEIGHT;
  }
  return insets.top;
}

/**
 * Extra `paddingTop` for scrollable screens on Android when `headerTransparent`
 * is enabled, so initial content clears the transparent navigation bar while
 * still scrolling smoothly underneath it.
 */
export function useAndroidHeaderPadding(extra = 0): number {
  const headerHeight = useTransparentHeaderHeight();
  if (Platform.OS !== "android" || Platform.isTV) {
    return 0;
  }
  return headerHeight + extra;
}
