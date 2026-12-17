import { Ionicons } from "@expo/vector-icons";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { SheetScrollView } from "@/components/common/SheetContent";
import { Text } from "@/components/common/Text";
import { HillsTheme, SheetColors } from "@/constants/Colors";
import { useHaptic } from "@/hooks/useHaptic";
import { useGlobalModal } from "@/providers/GlobalModalProvider";
import {
  type FilterByOption,
  type LibraryGridDensity,
  SortByOption,
  type SortOption,
  SortOrderOption,
} from "@/utils/atoms/filters";

export interface ActiveFilterChip {
  key: string;
  label: string;
  onRemove: () => void;
}

interface Props {
  sortBy: SortByOption;
  sortOrder: SortOrderOption;
  sortOptions: SortOption[];
  onChangeSortBy: (sortBy: SortByOption) => void;
  onChangeSortOrder: (sortOrder: SortOrderOption) => void;
  gridDensity?: LibraryGridDensity;
  onToggleGridDensity: () => void;
  onOpenFilterSheet: () => void;
  onShuffle: () => void;
  shuffleDisabled?: boolean;
  activeFilterCount: number;
  activeFilterChips: ActiveFilterChip[];
  onResetFilters: () => void;
  totalCount?: number;
}

interface SortSheetProps {
  sortBy: SortByOption;
  sortOrder: SortOrderOption;
  sortOptions: SortOption[];
  onSelectSortBy: (next: SortByOption) => void;
  onSelectSortOrder: (next: SortOrderOption) => void;
  onClose: () => void;
}

const SortSheetContent: React.FC<SortSheetProps> = ({
  sortBy,
  sortOrder,
  sortOptions,
  onSelectSortBy,
  onSelectSortOrder,
  onClose,
}) => {
  const { t } = useTranslation();

  return (
    <SheetScrollView>
      <View style={styles.sheetHeader}>
        <Text style={styles.sheetTitle}>{t("library.filters.sort_by")}</Text>
        <View style={styles.orderSegment}>
          {(
            [SortOrderOption.Ascending, SortOrderOption.Descending] as const
          ).map((order) => {
            const active = sortOrder === order;
            return (
              <Pressable
                key={order}
                onPress={() => {
                  onSelectSortOrder(order);
                  onClose();
                }}
                style={[styles.orderChip, active && styles.orderChipActive]}
              >
                <Text
                  style={[
                    styles.orderChipText,
                    active && styles.orderChipTextActive,
                  ]}
                >
                  {order === SortOrderOption.Ascending
                    ? t("library.filters.asc")
                    : t("library.filters.desc")}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.sortList}>
        {sortOptions.map((option, index) => {
          const selected = option.key === sortBy;
          return (
            <TouchableOpacity
              key={option.key}
              activeOpacity={0.7}
              onPress={() => {
                onSelectSortBy(option.key);
                onClose();
              }}
              style={[
                styles.sortRow,
                index > 0 && styles.sortRowBorder,
                selected && styles.sortRowSelected,
              ]}
            >
              <Text
                style={[
                  styles.sortRowText,
                  selected && styles.sortRowTextSelected,
                ]}
              >
                {t(`library.sort_options.${option.key}`)}
              </Text>
              {selected && (
                <Ionicons
                  name='checkmark'
                  size={18}
                  color={HillsTheme.accent}
                />
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </SheetScrollView>
  );
};

/**
 * Compact single-row toolbar matching Hills' `ViewScreen` action strip:
 * sort direction, sort-by picker, grid density toggle, unified filter sheet
 * trigger, shuffle button, and total item count.
 */
export const HillsLibraryToolbar: React.FC<Props> = ({
  sortBy,
  sortOrder,
  sortOptions,
  onChangeSortBy,
  onChangeSortOrder,
  gridDensity = "normal",
  onToggleGridDensity,
  onOpenFilterSheet,
  onShuffle,
  shuffleDisabled = false,
  activeFilterCount,
  activeFilterChips,
  onResetFilters,
  totalCount,
}) => {
  const { t } = useTranslation();
  const { showModal, hideModal } = useGlobalModal();
  const lightHaptic = useHaptic("light");

  const isDescending = sortOrder === SortOrderOption.Descending;
  const sortLabel = useMemo(
    () => t(`library.sort_options.${sortBy}`),
    [sortBy, t],
  );

  const handleToggleSortOrder = useCallback(() => {
    lightHaptic();
    onChangeSortOrder(
      isDescending ? SortOrderOption.Ascending : SortOrderOption.Descending,
    );
  }, [isDescending, lightHaptic, onChangeSortOrder]);

  const handleOpenSortSheet = useCallback(() => {
    lightHaptic();
    showModal(
      <SortSheetContent
        sortBy={sortBy}
        sortOrder={sortOrder}
        sortOptions={sortOptions}
        onSelectSortBy={onChangeSortBy}
        onSelectSortOrder={onChangeSortOrder}
        onClose={hideModal}
      />,
    );
  }, [
    hideModal,
    lightHaptic,
    onChangeSortBy,
    onChangeSortOrder,
    showModal,
    sortBy,
    sortOptions,
    sortOrder,
  ]);

  const handleToggleDensity = useCallback(() => {
    lightHaptic();
    onToggleGridDensity();
  }, [lightHaptic, onToggleGridDensity]);

  const handleOpenFilters = useCallback(() => {
    lightHaptic();
    onOpenFilterSheet();
  }, [lightHaptic, onOpenFilterSheet]);

  const handleShuffle = useCallback(() => {
    lightHaptic();
    onShuffle();
  }, [lightHaptic, onShuffle]);

  return (
    <View style={styles.wrapper}>
      <View style={styles.row}>
        <View style={styles.leftActions}>
          <TouchableOpacity
            testID='library-sort-order-btn'
            accessibilityRole='button'
            accessibilityLabel={
              isDescending
                ? t("library.filters.desc")
                : t("library.filters.asc")
            }
            onPress={handleToggleSortOrder}
            style={styles.iconButton}
            activeOpacity={0.7}
          >
            <Ionicons
              name='swap-vertical'
              size={18}
              color={
                isDescending ? HillsTheme.accent : HillsTheme.textSecondary
              }
            />
          </TouchableOpacity>

          <TouchableOpacity
            testID='library-sort-by-btn'
            accessibilityRole='button'
            accessibilityLabel={t("library.filters.sort_by")}
            onPress={handleOpenSortSheet}
            style={styles.sortTrigger}
            activeOpacity={0.7}
          >
            <Text style={styles.sortLabel} numberOfLines={1}>
              {sortLabel}
            </Text>
            <Ionicons
              name='chevron-down'
              size={13}
              color={HillsTheme.textSecondary}
            />
          </TouchableOpacity>

          <TouchableOpacity
            testID='library-grid-density-btn'
            accessibilityRole='button'
            accessibilityLabel={t("library.grid_density")}
            onPress={handleToggleDensity}
            style={styles.iconButton}
            activeOpacity={0.7}
          >
            <Ionicons
              name={
                gridDensity === "landscape"
                  ? "tablet-landscape-outline"
                  : gridDensity === "large"
                    ? "grid"
                    : "grid-outline"
              }
              size={17}
              color={
                gridDensity === "normal"
                  ? HillsTheme.textSecondary
                  : HillsTheme.accent
              }
            />
          </TouchableOpacity>

          <TouchableOpacity
            testID='library-filter-btn'
            accessibilityRole='button'
            accessibilityLabel={t("library.filters.title")}
            onPress={handleOpenFilters}
            style={styles.iconButton}
            activeOpacity={0.7}
          >
            <Ionicons
              name={activeFilterCount > 0 ? "funnel" : "funnel-outline"}
              size={17}
              color={
                activeFilterCount > 0
                  ? HillsTheme.accent
                  : HillsTheme.textSecondary
              }
            />
            {activeFilterCount > 0 && (
              <View style={styles.filterBadge}>
                <Text style={styles.filterBadgeText}>
                  {activeFilterCount > 9 ? "9+" : activeFilterCount}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            testID='library-shuffle-btn'
            accessibilityRole='button'
            accessibilityLabel={t("player.shuffle")}
            onPress={handleShuffle}
            disabled={shuffleDisabled}
            style={[styles.iconButton, shuffleDisabled && styles.disabled]}
            activeOpacity={0.7}
          >
            <Ionicons
              name='shuffle-outline'
              size={19}
              color={
                sortBy === SortByOption.Random
                  ? HillsTheme.accent
                  : HillsTheme.textSecondary
              }
            />
          </TouchableOpacity>
        </View>

        {typeof totalCount === "number" && (
          <Text testID='library-item-count' style={styles.countText}>
            {t("library.items_count", { count: totalCount })}
          </Text>
        )}
      </View>

      {activeFilterChips.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.activeChipsRow}
        >
          {activeFilterChips.map((chip) => (
            <Pressable
              key={chip.key}
              onPress={chip.onRemove}
              style={styles.activeChip}
            >
              <Text style={styles.activeChipText}>{chip.label}</Text>
              <Ionicons name='close' size={13} color={HillsTheme.textPrimary} />
            </Pressable>
          ))}
          <Pressable
            testID='library-reset-filters-chip'
            onPress={onResetFilters}
            style={styles.resetChip}
          >
            <Text style={styles.resetChipText}>
              {t("library.filters.reset")}
            </Text>
          </Pressable>
        </ScrollView>
      )}
    </View>
  );
};

/** Helper to format a play-state FilterByOption for active filter pills. */
export const formatFilterStateLabel = (
  t: (key: string) => string,
  filter: FilterByOption,
): string => t(`library.filter_states.${filter}`);

const styles = StyleSheet.create({
  wrapper: {
    width: "100%",
    paddingBottom: 6,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  leftActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    flexShrink: 1,
  },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  disabled: {
    opacity: 0.4,
  },
  sortTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 6,
    height: 34,
    borderRadius: 8,
    maxWidth: 140,
  },
  sortLabel: {
    fontSize: 14,
    fontWeight: "500",
    color: HillsTheme.textPrimary,
  },
  filterBadge: {
    position: "absolute",
    top: 3,
    right: 2,
    minWidth: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: HillsTheme.accent,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  filterBadgeText: {
    fontSize: 9,
    fontWeight: "700",
    color: HillsTheme.accentForeground,
  },
  countText: {
    fontSize: 13,
    fontWeight: "500",
    color: HillsTheme.textSecondary,
    paddingRight: 6,
    fontVariant: ["tabular-nums"],
  },
  activeChipsRow: {
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 4,
    gap: 6,
    flexDirection: "row",
    alignItems: "center",
  },
  activeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: HillsTheme.accentSoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: HillsTheme.accentBorder,
  },
  activeChipText: {
    fontSize: 12,
    fontWeight: "500",
    color: HillsTheme.textPrimary,
  },
  resetChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: HillsTheme.surfaceSubtle,
  },
  resetChipText: {
    fontSize: 12,
    fontWeight: "500",
    color: HillsTheme.textSecondary,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
    gap: 12,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: HillsTheme.textPrimary,
  },
  orderSegment: {
    flexDirection: "row",
    backgroundColor: SheetColors.group,
    borderRadius: 999,
    padding: 3,
    gap: 2,
  },
  orderChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  orderChipActive: {
    backgroundColor: HillsTheme.accent,
  },
  orderChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: HillsTheme.textSecondary,
  },
  orderChipTextActive: {
    color: HillsTheme.accentForeground,
  },
  sortList: {
    backgroundColor: SheetColors.group,
    borderRadius: 16,
    overflow: "hidden",
  },
  sortRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  sortRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: SheetColors.separator,
  },
  sortRowSelected: {
    backgroundColor: "rgba(255, 255, 255, 0.05)",
  },
  sortRowText: {
    fontSize: 15,
    fontWeight: "500",
    color: HillsTheme.textSecondary,
  },
  sortRowTextSelected: {
    color: HillsTheme.accent,
    fontWeight: "600",
  },
});
