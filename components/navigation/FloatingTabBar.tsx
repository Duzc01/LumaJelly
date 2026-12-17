import { Ionicons } from "@expo/vector-icons";
import { StackActions } from "@react-navigation/native";
import * as Haptics from "expo-haptics";
import type { ComponentRef, RefObject } from "react";
import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { GlassSurface } from "@/components/common/GlassSurface";
import {
  FLOATING_TAB_BAR_BOTTOM_GAP,
  FLOATING_TAB_BAR_COLORS,
  FLOATING_TAB_BAR_HEIGHT,
  FLOATING_TAB_BAR_HORIZONTAL_MARGIN,
  FLOATING_TAB_BAR_MAX_WIDTH,
  FLOATING_TAB_BAR_PADDING_HORIZONTAL,
  FLOATING_TAB_BAR_PADDING_VERTICAL,
  FLOATING_TAB_BAR_RADIUS,
  FLOATING_TAB_PILL_RADIUS,
} from "@/constants/BottomNav";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

export const MOBILE_TAB_ORDER = [
  "(home)",
  "(libraries)",
  "(watching)",
  "(more)",
] as const;

type MobileTabName = (typeof MOBILE_TAB_ORDER)[number];

const TAB_ICONS: Record<
  MobileTabName,
  { active: IoniconName; inactive: IoniconName; size: number }
> = {
  "(home)": { active: "home", inactive: "home-outline", size: 20 },
  "(libraries)": { active: "albums", inactive: "albums-outline", size: 20 },
  "(watching)": {
    active: "play-circle",
    inactive: "play-circle-outline",
    size: 23,
  },
  "(more)": {
    active: "ellipsis-horizontal",
    inactive: "ellipsis-horizontal",
    size: 21,
  },
};

const MOBILE_TAB_SET = new Set<string>(MOBILE_TAB_ORDER);

export interface FloatingTabRoute {
  key: string;
  name: string;
  params?: object;
  state?: {
    key?: string;
    index?: number;
  };
}

export interface FloatingTabDescriptor {
  navigation?: {
    dispatch: (action: unknown) => void;
  };
  options: {
    title?: string;
    tabBarLabel?:
      | string
      | ((props: {
          focused: boolean;
          color: string;
          position: string;
          children: string;
        }) => React.ReactNode);
    tabBarAccessibilityLabel?: string;
    tabBarButtonTestID?: string;
    href?: string | null;
  };
}

export interface FloatingTabBarNavProps {
  state: {
    index: number;
    routes: FloatingTabRoute[];
  };
  descriptors: Record<string, FloatingTabDescriptor>;
  emitter?: {
    emit: (event: {
      type: "tabPress" | "tabLongPress";
      target: string;
      canPreventDefault?: boolean;
    }) => { defaultPrevented?: boolean };
  };
  navigateToTab?: (routeKey: string) => void;
  navigation?: {
    emit: (event: {
      type: "tabPress" | "tabLongPress";
      target: string;
      canPreventDefault?: boolean;
    }) => { defaultPrevented?: boolean };
    navigate: (name: string, params?: object) => void;
    dispatch: (action: unknown) => void;
  };
}

export interface FloatingTabBarProps extends FloatingTabBarNavProps {
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
}

export interface FloatingTabBarBridge {
  getSnapshot: () => FloatingTabBarNavProps | null;
  publish: (props: FloatingTabBarNavProps) => void;
  subscribe: (listener: () => void) => () => void;
}

export function createFloatingTabBarBridge(): FloatingTabBarBridge {
  let snapshot: FloatingTabBarNavProps | null = null;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => snapshot,
    publish: (next) => {
      snapshot = next;
      for (const listener of listeners) {
        listener();
      }
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const FloatingTabBarBridgeSync: React.FC<{
  bridge: FloatingTabBarBridge;
  tabBarProps: FloatingTabBarNavProps;
}> = ({ bridge, tabBarProps }) => {
  useEffect(() => {
    bridge.publish(tabBarProps);
  }, [bridge, tabBarProps]);
  return null;
};

export const FloatingTabBarHost: React.FC<{
  bridge: FloatingTabBarBridge;
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
}> = ({ bridge, blurTarget }) => {
  const [tabBarProps, setTabBarProps] = useState<FloatingTabBarNavProps | null>(
    () => bridge.getSnapshot(),
  );

  useEffect(() => {
    setTabBarProps(bridge.getSnapshot());
    return bridge.subscribe(() => {
      setTabBarProps(bridge.getSnapshot());
    });
  }, [bridge]);

  if (!tabBarProps) {
    return null;
  }

  return <FloatingTabBar {...tabBarProps} blurTarget={blurTarget} />;
};

export function isMobileTabRoute(
  routeName: string,
): routeName is MobileTabName {
  return MOBILE_TAB_SET.has(routeName);
}

function resolveTabLabel(
  route: FloatingTabRoute,
  descriptor: FloatingTabDescriptor | undefined,
  focused: boolean,
  color: string,
): string {
  const label = descriptor?.options.tabBarLabel;
  if (typeof label === "string") {
    return label;
  }
  if (typeof label === "function") {
    const rendered = label({
      focused,
      color,
      position: "below-icon",
      children: descriptor?.options.title ?? route.name,
    });
    if (typeof rendered === "string") {
      return rendered;
    }
  }
  return descriptor?.options.title ?? route.name;
}

export const FloatingTabBar: React.FC<FloatingTabBarProps> = ({
  state,
  descriptors,
  emitter,
  navigateToTab,
  navigation,
  blurTarget,
}) => {
  const insets = useSafeAreaInsets();

  const visibleRoutes = state.routes
    .map((route, routeIndex) => ({ route, routeIndex }))
    .filter(({ route }) => {
      if (!isMobileTabRoute(route.name)) {
        return false;
      }
      const descriptor = descriptors[route.key];
      return descriptor?.options.href !== null;
    });

  const horizontalPadding = Math.max(
    FLOATING_TAB_BAR_HORIZONTAL_MARGIN,
    insets.left,
    insets.right,
  );

  return (
    <View
      pointerEvents='box-none'
      style={[
        styles.outerWrapper,
        {
          bottom: insets.bottom + FLOATING_TAB_BAR_BOTTOM_GAP,
          paddingHorizontal: horizontalPadding,
        },
      ]}
    >
      <View style={styles.shadowShell}>
        <GlassSurface
          testID='floating-tab-bar-surface'
          blurTarget={blurTarget}
          cornerRadius={FLOATING_TAB_BAR_RADIUS}
          intensity={Platform.OS === "ios" ? 68 : 62}
          tint={Platform.OS === "ios" ? "systemChromeMaterialDark" : "dark"}
          iosTintColor={FLOATING_TAB_BAR_COLORS.iosLiquidGlassTint}
          overlayColor={
            Platform.OS === "ios"
              ? FLOATING_TAB_BAR_COLORS.iosBlurOverlay
              : FLOATING_TAB_BAR_COLORS.androidBlurOverlay
          }
          style={styles.capsule}
        >
          <View style={styles.row} accessibilityRole='tablist'>
            {visibleRoutes.map(({ route, routeIndex }) => {
              const descriptor = descriptors[route.key];
              const isFocused = state.index === routeIndex;
              const iconPair = TAB_ICONS[route.name as MobileTabName];
              const iconName = isFocused ? iconPair.active : iconPair.inactive;
              const iconSize = iconPair.size;
              const foregroundColor = isFocused
                ? FLOATING_TAB_BAR_COLORS.activeForeground
                : FLOATING_TAB_BAR_COLORS.inactiveForeground;
              const label = resolveTabLabel(
                route,
                descriptor,
                isFocused,
                foregroundColor,
              );

              const handlePress = () => {
                const emitTarget = emitter ?? navigation;
                const event = emitTarget?.emit({
                  type: "tabPress",
                  target: route.key,
                  canPreventDefault: true,
                });

                if (event?.defaultPrevented) {
                  return;
                }

                void Haptics.selectionAsync().catch(() => {});

                if (!isFocused) {
                  if (navigateToTab) {
                    navigateToTab(route.key);
                  } else {
                    navigation?.navigate(route.name, route.params);
                  }
                  return;
                }

                const nestedState = route.state;
                if (nestedState?.key && (nestedState.index ?? 0) > 0) {
                  const dispatcher = descriptor?.navigation ?? navigation;
                  dispatcher?.dispatch({
                    ...StackActions.popToTop(),
                    target: nestedState.key,
                  });
                }
              };

              const handleLongPress = () => {
                const emitTarget = emitter ?? navigation;
                emitTarget?.emit({
                  type: "tabLongPress",
                  target: route.key,
                });
              };

              return (
                <Pressable
                  key={route.key}
                  accessibilityRole='tab'
                  accessibilityState={{ selected: isFocused }}
                  accessibilityLabel={
                    descriptor?.options.tabBarAccessibilityLabel ?? label
                  }
                  testID={descriptor?.options.tabBarButtonTestID}
                  onPress={handlePress}
                  onLongPress={handleLongPress}
                  style={({ pressed }) => [
                    styles.tabItem,
                    isFocused && styles.tabItemActive,
                    pressed && styles.tabItemPressed,
                  ]}
                >
                  <View style={styles.iconBox}>
                    <Ionicons
                      name={iconName}
                      size={iconSize}
                      color={foregroundColor}
                    />
                  </View>
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.15}
                    style={[
                      styles.tabLabel,
                      { color: foregroundColor },
                      isFocused && styles.tabLabelActive,
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </GlassSurface>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  outerWrapper: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 50,
  },
  shadowShell: {
    width: "100%",
    maxWidth: FLOATING_TAB_BAR_MAX_WIDTH,
    height: FLOATING_TAB_BAR_HEIGHT,
    borderRadius: FLOATING_TAB_BAR_RADIUS,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.52,
    shadowRadius: 24,
    elevation: 18,
  },
  capsule: {
    flex: 1,
    borderRadius: FLOATING_TAB_BAR_RADIUS,
    borderWidth: 1,
    borderColor: FLOATING_TAB_BAR_COLORS.border,
    overflow: "hidden",
  },
  row: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: FLOATING_TAB_BAR_PADDING_HORIZONTAL,
    paddingVertical: FLOATING_TAB_BAR_PADDING_VERTICAL,
    gap: 2,
  },
  tabItem: {
    flex: 1,
    height: "100%",
    borderRadius: FLOATING_TAB_PILL_RADIUS,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingHorizontal: 6,
  },
  tabItemActive: {
    backgroundColor: FLOATING_TAB_BAR_COLORS.activePillBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: FLOATING_TAB_BAR_COLORS.activePillBorder,
  },
  tabItemPressed: {
    opacity: 0.82,
  },
  iconBox: {
    width: 24,
    height: 23,
    alignItems: "center",
    justifyContent: "center",
  },
  tabLabel: {
    fontSize: 11,
    lineHeight: 13,
    fontWeight: "500",
    letterSpacing: 0.1,
  },
  tabLabelActive: {
    fontWeight: "600",
  },
});
