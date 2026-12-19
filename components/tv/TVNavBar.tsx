import React from "react";
import {
  Animated,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleProp,
  View,
  ViewStyle,
} from "react-native";
import { Text } from "@/components/common/Text";
import { useTVFocusAnimation } from "@/components/tv/hooks/useTVFocusAnimation";
import { HillsTheme } from "@/constants/Colors";
import { TVPadding } from "@/constants/TVSizes";
import { useScaledTVTypography } from "@/constants/TVTypography";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { scaleSize } from "@/utils/scaleSize";

export interface TVNavBarTab {
  key: string;
  label: string;
}

export interface TVNavBarProps {
  tabs: TVNavBarTab[];
  activeTabKey: string;
  onTabChange: (key: string) => void;
  style?: StyleProp<ViewStyle>;
}

const TVNavBarTabItem: React.FC<{
  label: string;
  isActive: boolean;
  onSelect: () => void;
  onLayout: (e: {
    nativeEvent: { layout: { x: number; width: number } };
  }) => void;
  hasTVPreferredFocus: boolean;
  testID: string;
}> = ({ label, isActive, onSelect, onLayout, hasTVPreferredFocus, testID }) => {
  const typography = useScaledTVTypography();
  const { focused, handleFocus, handleBlur, animatedStyle } =
    useTVFocusAnimation({
      scaleAmount: 1.05,
      duration: 120,
    });

  const bg = focused
    ? HillsTheme.accentSolid
    : isActive
      ? HillsTheme.accentSoft
      : "transparent";

  const textColor = focused
    ? HillsTheme.accentForeground
    : isActive
      ? HillsTheme.textPrimary
      : HillsTheme.textSecondary;

  return (
    <Pressable
      testID={testID}
      onPress={onSelect}
      onFocus={handleFocus}
      onBlur={handleBlur}
      hasTVPreferredFocus={hasTVPreferredFocus}
      onLayout={onLayout}
    >
      <Animated.View
        style={[
          animatedStyle,
          {
            backgroundColor: bg,
            borderRadius: scaleSize(999),
            borderWidth: isActive && !focused ? 1 : 0,
            borderColor: HillsTheme.accentBorder,
            paddingHorizontal: scaleSize(26),
            paddingVertical: scaleSize(12),
          },
        ]}
      >
        <Text
          style={{
            fontSize: typography.heading,
            color: textColor,
            fontWeight: isActive || focused ? "600" : "400",
          }}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
};

export const TVNavBar: React.FC<TVNavBarProps> = ({
  tabs,
  activeTabKey,
  onTabChange,
  style,
}) => {
  const scrollRef = React.useRef<ScrollViewInstance>(null);
  const tabLayouts = React.useRef<Record<string, { x: number; width: number }>>(
    {},
  );
  const insets = useSafeAreaInsets();

  const handleTabLayout = React.useCallback(
    (key: string) =>
      (e: { nativeEvent: { layout: { x: number; width: number } } }) => {
        tabLayouts.current[key] = e.nativeEvent.layout;
      },
    [],
  );

  const handleTabChange = React.useCallback(
    (key: string) => {
      onTabChange(key);

      const layout = tabLayouts.current[key];
      if (layout && scrollRef.current) {
        scrollRef.current.scrollTo({
          x: Math.max(0, layout.x - TVPadding.horizontal / 2),
          animated: true,
        });
      }
    },
    [onTabChange],
  );

  if (tabs.length === 0) return null;

  return (
    <View
      style={[
        {
          paddingTop: insets.top + scaleSize(16),
          paddingBottom: scaleSize(10),
          alignItems: "center",
        },
        style,
      ]}
    >
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps='handled'
        style={{
          maxWidth: "94%",
          backgroundColor: "rgba(24, 24, 30, 0.9)",
          borderRadius: scaleSize(999),
          borderWidth: 1,
          borderColor: HillsTheme.border,
        }}
        contentContainerStyle={{
          alignItems: "center",
          justifyContent: "center",
          gap: scaleSize(8),
          paddingHorizontal: scaleSize(10),
          paddingVertical: scaleSize(6),
        }}
      >
        {tabs.map((tab) => (
          <TVNavBarTabItem
            key={tab.key}
            label={tab.label}
            isActive={tab.key === activeTabKey}
            onSelect={() => handleTabChange(tab.key)}
            onLayout={handleTabLayout(tab.key)}
            hasTVPreferredFocus={tab.key === activeTabKey}
            testID={`tv-nav-${tab.key.replace(/[()]/g, "")}`}
          />
        ))}
      </ScrollView>
    </View>
  );
};
