import { type BlurTint, BlurView } from "expo-blur";
import {
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from "expo-glass-effect";
import { LinearGradient } from "expo-linear-gradient";
import type { ComponentRef, RefObject } from "react";
import { useCallback, useState } from "react";
import {
  type ColorValue,
  Platform,
  StyleSheet,
  View,
  type ViewProps,
} from "react-native";
import {
  FLOATING_TAB_BAR_COLORS,
  HYPEROS_TAB_GLASS_DEFAULTS,
} from "@/constants/BottomNav";
import {
  getHyperOSGlassCapability,
  getHyperOSGlassView,
  type HyperOSGlassCapability,
  type HyperOSGlassModeChangeEvent,
} from "@/modules/hyperos-glass";

// Both checks are build/system constants, so resolve once at module load.
// isGlassEffectAPIAvailable guards iOS 26 betas that ship without the API.
const useLiquidGlass = isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

export interface GlassSurfaceProps extends ViewProps {
  /** Android BlurTargetView ref for real-time BlurView fallback (Android 12+). */
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
  /** Corner radius in dp/pt used by native Android HyperOS optical outline. */
  cornerRadius?: number;
  /** Blur intensity for expo-blur fallback (1-100). */
  intensity?: number;
  /** Blur tint for expo-blur fallback. */
  tint?: BlurTint;
  /** Optional tint applied to iOS 26+ Liquid Glass. */
  iosTintColor?: ColorValue;
  /** Optional overlay color painted above the blur backdrop. */
  overlayColor?: ColorValue;
  /** Optional overlay color used specifically above native HyperOS blur/glass. */
  hyperosOverlayColor?: ColorValue;
  /** Solid/translucent backdrop used when no live blur is available. */
  fallbackColor?: ColorValue;
  /** Blur radius in dp for Xiaomi HyperOS native glass/blur. */
  hyperosBlurRadius?: number;
  /** ARGB hex tint for Xiaomi HyperOS 4 Liquid Glass shader mix. */
  hyperosTintColor?: string;
  /** Refraction IOR (1.0-2.5) for HyperOS 4 Liquid Glass. */
  hyperosRefractionIor?: number;
  /** Edge brightening intensity (0-1) for HyperOS 4 Liquid Glass. */
  hyperosLightIntensity?: number;
  /** Prefer HyperOS 4 native Liquid Glass when available. */
  preferHyperOSLiquidGlass?: boolean;
  /** Prefer iOS 26+ native Liquid Glass when available; set false for flat frosted surfaces. */
  preferIosLiquidGlass?: boolean;
  /** Adds a subtle top specular sheen so dark glass separates cleanly from dark backgrounds. */
  specularHighlight?: boolean;
}

/**
 * Cross-platform glass surface with native Liquid Glass and graceful fallbacks:
 * - iOS 26+: native `expo-glass-effect` Liquid Glass (`GlassView`)
 * - iOS < 26: `expo-blur` `BlurView`
 * - Android HyperOS 4: native `HyperOSGlassView` (`View.setMiGlass*` Liquid Glass)
 * - Android HyperOS 1-3: native `HyperOSGlassView` (`MiBlur` frosted glass)
 * - Other Android 12+ (with `blurTarget`): `BlurView` (`dimezisBlurViewSdk31Plus`)
 * - Older Android / fallback: high-contrast dark translucent surface
 */
export const GlassSurface: React.FC<GlassSurfaceProps> = ({
  children,
  style,
  blurTarget,
  cornerRadius,
  intensity = 50,
  tint = "default",
  iosTintColor,
  overlayColor,
  hyperosOverlayColor,
  fallbackColor = FLOATING_TAB_BAR_COLORS.fallbackBackdrop,
  hyperosBlurRadius = HYPEROS_TAB_GLASS_DEFAULTS.blurRadiusDp,
  hyperosTintColor = HYPEROS_TAB_GLASS_DEFAULTS.tintColorHex,
  hyperosRefractionIor = HYPEROS_TAB_GLASS_DEFAULTS.refractionIor,
  hyperosLightIntensity = HYPEROS_TAB_GLASS_DEFAULTS.lightIntensity,
  preferHyperOSLiquidGlass = true,
  preferIosLiquidGlass = true,
  specularHighlight = true,
  ...props
}) => {
  const [hyperosMode, setHyperosMode] = useState<HyperOSGlassCapability>(() =>
    Platform.OS === "android" && !Platform.isTV
      ? getHyperOSGlassCapability()
      : "none",
  );

  const handleHyperOSModeChange = useCallback(
    (event: HyperOSGlassModeChangeEvent) => {
      setHyperosMode(event.nativeEvent.mode);
    },
    [],
  );

  if (Platform.OS === "android") {
    const NativeHyperOSGlassView =
      hyperosMode !== "none" ? getHyperOSGlassView() : null;

    if (NativeHyperOSGlassView) {
      return (
        <View style={[styles.container, style]} {...props}>
          <NativeHyperOSGlassView
            pointerEvents='none'
            style={StyleSheet.absoluteFill}
            cornerRadius={cornerRadius}
            blurRadius={hyperosBlurRadius}
            tintColor={hyperosTintColor}
            refractionIor={hyperosRefractionIor}
            lightIntensity={hyperosLightIntensity}
            preferLiquidGlass={preferHyperOSLiquidGlass}
            onModeChange={handleHyperOSModeChange}
          />
          {(hyperosOverlayColor ?? overlayColor) ? (
            <View
              pointerEvents='none'
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: hyperosOverlayColor ?? overlayColor },
              ]}
            />
          ) : null}
          {specularHighlight ? (
            <LinearGradient
              pointerEvents='none'
              colors={[
                FLOATING_TAB_BAR_COLORS.specularTop,
                FLOATING_TAB_BAR_COLORS.specularMid,
                FLOATING_TAB_BAR_COLORS.specularBottom,
              ]}
              locations={[0, 0.48, 1]}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          {children}
        </View>
      );
    }

    if (blurTarget) {
      return (
        <BlurView
          blurTarget={blurTarget}
          blurMethod='dimezisBlurViewSdk31Plus'
          blurReductionFactor={4}
          intensity={intensity}
          tint={tint === "default" ? "dark" : tint}
          style={[styles.container, style]}
          {...props}
        >
          {overlayColor ? (
            <View
              pointerEvents='none'
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: overlayColor },
              ]}
            />
          ) : null}
          {children}
        </BlurView>
      );
    }

    return (
      <View
        style={[styles.container, { backgroundColor: fallbackColor }, style]}
        {...props}
      >
        {children}
      </View>
    );
  }

  if (useLiquidGlass && preferIosLiquidGlass) {
    return (
      <GlassView
        glassEffectStyle='regular'
        colorScheme='dark'
        tintColor={iosTintColor}
        style={style}
        {...props}
      >
        {children}
      </GlassView>
    );
  }

  return (
    <BlurView
      intensity={intensity}
      tint={tint}
      style={[styles.container, style]}
      {...props}
    >
      {overlayColor ? (
        <View
          pointerEvents='none'
          style={[StyleSheet.absoluteFill, { backgroundColor: overlayColor }]}
        />
      ) : null}
      {children}
    </BlurView>
  );
};

const styles = StyleSheet.create({
  container: {
    overflow: "hidden",
  },
});
