import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, TVFocusGuideView, View } from "react-native";
import { TVTabButton } from "@/components/tv/TVTabButton";
import type { HillsLibraryTab } from "@/utils/library/hillsLibraryTabs";
import { scaleSize } from "@/utils/scaleSize";

interface Props {
  tabs: readonly HillsLibraryTab[];
  activeTab: HillsLibraryTab;
  onSelect: (tab: HillsLibraryTab) => void;
}

export const TVLibraryTabs: React.FC<Props> = ({
  tabs,
  activeTab,
  onSelect,
}) => {
  const { t } = useTranslation();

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

  return (
    <View style={{ width: "100%" }}>
      <TVFocusGuideView autoFocus style={{ width: "100%" }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ width: "100%", overflow: "visible" }}
          contentContainerStyle={{
            flexDirection: "row",
            alignItems: "center",
            gap: scaleSize(10),
            paddingVertical: scaleSize(8),
            paddingHorizontal: scaleSize(4),
          }}
        >
          {tabs.map((tab) => (
            <TVTabButton
              key={tab}
              testID={`tv-library-tab-${tab}`}
              label={labelForTab(tab)}
              active={tab === activeTab}
              switchOnFocus
              onSelect={() => onSelect(tab)}
            />
          ))}
        </ScrollView>
      </TVFocusGuideView>
    </View>
  );
};
