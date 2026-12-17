import { type ComponentRef, useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  type LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Text } from "@/components/common/Text";
import { HillsTheme } from "@/constants/Colors";
import { useHaptic } from "@/hooks/useHaptic";
import type { HillsLibraryTab } from "@/utils/library/hillsLibraryTabs";

interface Props {
  tabs: readonly HillsLibraryTab[];
  activeTab: HillsLibraryTab;
  onSelect: (tab: HillsLibraryTab) => void;
}

const ACTIVE_PILL_BG = "rgba(255, 255, 255, 0.14)";
const SCROLL_PADDING_X = 14;

/**
 * Horizontal capsule tab bar matching Hills' `ViewScreen` primary categories
 * (All / Continue Watching / Favorites / Genres / Tags / Collections / Folders).
 * Keeps the selected capsule scrolled into view when the user swipes pages.
 */
export const HillsLibraryTabBar: React.FC<Props> = ({
  tabs,
  activeTab,
  onSelect,
}) => {
  const { t } = useTranslation();
  const lightHaptic = useHaptic("light");
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const pillLayoutsRef = useRef<Record<string, { x: number; width: number }>>(
    {},
  );
  const containerWidthRef = useRef(0);

  const labelForTab = useCallback(
    (tab: HillsLibraryTab): string => {
      switch (tab) {
        case "all":
          return t("library.filters.all");
        case "continue":
          return t("home.continue_watching");
        case "favorites":
          return t("tabs.favorites");
        case "genres":
          return t("library.filters.genres");
        case "tags":
          return t("library.filters.tags");
        case "collections":
          return t("library.tabs.collections");
        case "folders":
          return t("library.hills_tabs.folders");
      }
    },
    [t],
  );

  useEffect(() => {
    const layout = pillLayoutsRef.current[activeTab];
    const containerWidth = containerWidthRef.current;
    if (!layout || containerWidth <= 0) return;

    const targetX = Math.max(0, layout.x - (containerWidth - layout.width) / 2);
    scrollRef.current?.scrollTo({ x: targetX, animated: true });
  }, [activeTab]);

  const handleContainerLayout = useCallback((event: LayoutChangeEvent) => {
    containerWidthRef.current = event.nativeEvent.layout.width;
  }, []);

  const handlePillLayout = useCallback(
    (tab: HillsLibraryTab, event: LayoutChangeEvent) => {
      const { x, width } = event.nativeEvent.layout;
      pillLayoutsRef.current[tab] = { x, width };
    },
    [],
  );

  const handlePress = useCallback(
    (tab: HillsLibraryTab) => {
      if (tab === activeTab) return;
      lightHaptic();
      onSelect(tab);
    },
    [activeTab, lightHaptic, onSelect],
  );

  return (
    <View style={styles.container} onLayout={handleContainerLayout}>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {tabs.map((tab) => {
          const selected = tab === activeTab;
          return (
            <Pressable
              key={tab}
              testID={`hills-library-tab-${tab}`}
              accessibilityRole='tab'
              accessibilityState={{ selected }}
              onLayout={(event) => handlePillLayout(tab, event)}
              onPress={() => handlePress(tab)}
              style={[styles.pill, selected && styles.pillActive]}
            >
              <Text
                style={[styles.pillText, selected && styles.pillTextActive]}
                numberOfLines={1}
              >
                {labelForTab(tab)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: "100%",
  },
  scrollContent: {
    paddingHorizontal: SCROLL_PADDING_X,
    paddingTop: 4,
    paddingBottom: 8,
    gap: 6,
    flexDirection: "row",
    alignItems: "center",
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "transparent",
  },
  pillActive: {
    backgroundColor: ACTIVE_PILL_BG,
  },
  pillText: {
    fontSize: 14,
    fontWeight: "500",
    color: HillsTheme.textSecondary,
  },
  pillTextActive: {
    fontWeight: "600",
    color: HillsTheme.accent,
  },
});
