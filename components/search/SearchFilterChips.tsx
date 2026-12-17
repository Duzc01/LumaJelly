import { Ionicons } from "@expo/vector-icons";
import type React from "react";
import { ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import { Text } from "@/components/common/Text";
import { HillsTheme } from "@/constants/Colors";

export type SearchCategory =
  | "movies"
  | "series"
  | "episodes"
  | "collections"
  | "people"
  | "music";

export interface SearchFilterOption {
  id: SearchCategory;
  label: string;
  count: number;
}

interface SearchFilterChipsProps {
  options: SearchFilterOption[];
  selected: SearchCategory[];
  onToggle: (category: SearchCategory) => void;
}

/**
 * Hills-style horizontal checkmark filter chips for search results.
 * Only categories with results are displayed; an empty `selected` array means
 * every available category is shown.
 */
export const SearchFilterChips: React.FC<SearchFilterChipsProps> = ({
  options,
  selected,
  onToggle,
}) => {
  const available = options.filter((opt) => opt.count > 0);
  if (available.length <= 1) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.container}
    >
      {available.map((option) => {
        const isActive = selected.length === 0 || selected.includes(option.id);
        const isExplicitlySelected = selected.includes(option.id);
        return (
          <TouchableOpacity
            key={option.id}
            testID={`search-chip-${option.id}`}
            accessibilityRole='button'
            accessibilityState={{ selected: isExplicitlySelected }}
            onPress={() => onToggle(option.id)}
            activeOpacity={0.78}
            style={[
              styles.chip,
              isExplicitlySelected
                ? styles.chipSelected
                : isActive
                  ? styles.chipDefault
                  : styles.chipMuted,
            ]}
          >
            {isExplicitlySelected && (
              <Ionicons name='checkmark' size={13} color={HillsTheme.accent} />
            )}
            <Text
              style={[
                styles.chipLabel,
                isExplicitlySelected && styles.chipLabelSelected,
              ]}
            >
              {option.label}
            </Text>
            <View style={styles.countPill}>
              <Text style={styles.countText}>{option.count}</Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    gap: 8,
    flexDirection: "row",
    alignItems: "center",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipDefault: {
    backgroundColor: HillsTheme.surface,
    borderColor: HillsTheme.border,
  },
  chipMuted: {
    backgroundColor: HillsTheme.surfaceSubtle,
    borderColor: HillsTheme.borderSubtle,
    opacity: 0.62,
  },
  chipSelected: {
    backgroundColor: HillsTheme.accentSoft,
    borderColor: HillsTheme.accentBorder,
  },
  chipLabel: {
    fontSize: 12.5,
    fontWeight: "600",
    color: HillsTheme.textPrimary,
  },
  chipLabelSelected: {
    color: HillsTheme.accent,
  },
  countPill: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
  },
  countText: {
    fontSize: 10.5,
    fontWeight: "600",
    color: HillsTheme.textSecondary,
    fontVariant: ["tabular-nums"],
  },
});
