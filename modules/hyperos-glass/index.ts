import { requireNativeView, requireOptionalNativeModule } from "expo";
import type * as React from "react";
import { Platform, type ViewProps } from "react-native";

export type HyperOSGlassCapability = "liquid-glass" | "frosted-blur" | "none";

export interface HyperOSGlassModeChangeEvent {
  nativeEvent: {
    mode: HyperOSGlassCapability;
  };
}

export interface HyperOSGlassViewProps extends ViewProps {
  cornerRadius?: number;
  blurRadius?: number;
  tintColor?: string;
  refractionIor?: number;
  lightIntensity?: number;
  preferLiquidGlass?: boolean;
  onModeChange?: (event: HyperOSGlassModeChangeEvent) => void;
}

interface HyperOSGlassNativeModule {
  getCapability(): HyperOSGlassCapability;
}

let cachedModule: HyperOSGlassNativeModule | null | undefined;
let cachedView: React.ComponentType<HyperOSGlassViewProps> | null | undefined;

function getNativeModule(): HyperOSGlassNativeModule | null {
  if (Platform.OS !== "android" || Platform.isTV) {
    return null;
  }
  if (cachedModule === undefined) {
    cachedModule =
      requireOptionalNativeModule<HyperOSGlassNativeModule>("HyperOSGlass") ??
      null;
  }
  return cachedModule;
}

function getNativeView(): React.ComponentType<HyperOSGlassViewProps> | null {
  if (Platform.OS !== "android" || Platform.isTV) {
    return null;
  }
  if (cachedView === undefined) {
    if (!getNativeModule()) {
      cachedView = null;
    } else {
      try {
        cachedView =
          requireNativeView<HyperOSGlassViewProps>("HyperOSGlass") ?? null;
      } catch {
        cachedView = null;
      }
    }
  }
  return cachedView;
}

export function getHyperOSGlassCapability(): HyperOSGlassCapability {
  const nativeModule = getNativeModule();
  if (!nativeModule) {
    return "none";
  }
  try {
    const capability = nativeModule.getCapability();
    if (capability === "liquid-glass" || capability === "frosted-blur") {
      return capability;
    }
    return "none";
  } catch {
    return "none";
  }
}

export function isHyperOSGlassAvailable(): boolean {
  return getHyperOSGlassCapability() !== "none" && getNativeView() != null;
}

export function getHyperOSGlassView(): React.ComponentType<HyperOSGlassViewProps> | null {
  return getNativeView();
}

export function resetHyperOSGlassCacheForTests(): void {
  cachedModule = undefined;
  cachedView = undefined;
}
