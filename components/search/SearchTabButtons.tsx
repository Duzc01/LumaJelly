import { StyleSheet, TouchableOpacity, View } from "react-native";
import { Text } from "@/components/common/Text";
import type { SearchType } from "@/components/search/searchFilters";
import { HillsTheme } from "@/constants/Colors";

interface SearchTabButtonsProps {
  searchType: SearchType;
  setSearchType: (type: SearchType) => void;
  t: (key: string) => string;
}

const TABS: { key: SearchType; labelKey: string }[] = [
  { key: "Library", labelKey: "search.library" },
  { key: "Discover", labelKey: "search.discover" },
];

export const SearchTabButtons: React.FC<SearchTabButtonsProps> = ({
  searchType,
  setSearchType,
  t,
}) => {
  return (
    <View style={styles.row}>
      {TABS.map((tab) => {
        const active = searchType === tab.key;
        return (
          <TouchableOpacity
            key={tab.key}
            accessibilityRole='tab'
            accessibilityState={{ selected: active }}
            onPress={() => setSearchType(tab.key)}
            activeOpacity={0.75}
            style={styles.tabButton}
          >
            <Text
              style={[
                styles.tabLabel,
                active ? styles.tabLabelActive : styles.tabLabelInactive,
              ]}
            >
              {t(tab.labelKey)}
            </Text>
            <View
              style={[
                styles.underline,
                active ? styles.underlineActive : styles.underlineInactive,
              ]}
            />
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
    flex: 1,
  },
  tabButton: {
    paddingTop: 4,
    paddingBottom: 6,
    alignItems: "center",
  },
  tabLabel: {
    fontSize: 15,
    fontWeight: "600",
    letterSpacing: 0.1,
  },
  tabLabelActive: {
    color: HillsTheme.accent,
  },
  tabLabelInactive: {
    color: HillsTheme.textSecondary,
  },
  underline: {
    height: 2.5,
    borderRadius: 999,
    marginTop: 5,
    width: 24,
  },
  underlineActive: {
    backgroundColor: HillsTheme.accent,
  },
  underlineInactive: {
    backgroundColor: "transparent",
  },
});
