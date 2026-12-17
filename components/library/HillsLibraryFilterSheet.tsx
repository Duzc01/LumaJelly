import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { getFilterApi } from "@jellyfin/sdk/lib/utils/api";
import { useQuery } from "@tanstack/react-query";
import { useAtomValue } from "jotai";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, TouchableOpacity, View } from "react-native";
import { SheetScrollView } from "@/components/common/SheetContent";
import { Text } from "@/components/common/Text";
import { Loader } from "@/components/Loader";
import { HillsTheme, SheetColors } from "@/constants/Colors";
import { useHaptic } from "@/hooks/useHaptic";
import { useOfficialRatingOptions } from "@/hooks/useOfficialRatingOptions";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import type { FilterByOption } from "@/utils/atoms/filters";
import type { LanguageFilterOption } from "@/utils/jellyfin/languageFilters";
import { withSelectedRatings } from "@/utils/library/officialRatings";

export interface LanguageFilterSectionEntry {
  key: string;
  title: string;
  options: LanguageFilterOption[];
  selected: string[];
  set: (values: string[]) => void;
}

interface Props {
  libraryId: string;
  collectionType: BaseItemDto["CollectionType"];
  playStateOptions: { key: FilterByOption; value: string }[];
  initialFilterBy: FilterByOption[];
  initialGenres: string[];
  initialYears: string[];
  initialTags: string[];
  initialOfficialRatings: string[];
  languageFilterEntries: LanguageFilterSectionEntry[];
  onChangeFilterBy: (values: FilterByOption[]) => void;
  onChangeGenres: (values: string[]) => void;
  onChangeYears: (values: string[]) => void;
  onChangeTags: (values: string[]) => void;
  onChangeOfficialRatings: (values: string[]) => void;
  onResetFilters: () => void;
  onClose: () => void;
}

const toggleInList = <T,>(list: T[], item: T): T[] =>
  list.includes(item)
    ? list.filter((entry) => entry !== item)
    : [...list, item];

/**
 * Unified Hills-style filter sheet (`ViewFilterScreen`): combines play status,
 * genres, years, tags, official ratings, and (on Jellyfin 12+) audio/subtitle
 * languages as crisp grouped pill chips in a single scrollable sheet.
 *
 * GlobalModal snapshots its rendered element when shown, so this sheet tracks
 * live selections locally and mirrors every tap back to the screen's setters.
 */
export const HillsLibraryFilterSheet: React.FC<Props> = ({
  libraryId,
  collectionType,
  playStateOptions,
  initialFilterBy,
  initialGenres,
  initialYears,
  initialTags,
  initialOfficialRatings,
  languageFilterEntries,
  onChangeFilterBy,
  onChangeGenres,
  onChangeYears,
  onChangeTags,
  onChangeOfficialRatings,
  onResetFilters,
  onClose,
}) => {
  const { t } = useTranslation();
  const lightHaptic = useHaptic("light");
  const api = useAtomValue(apiAtom);
  const user = useAtomValue(userAtom);

  const [filterBy, setFilterBy] = useState<FilterByOption[]>(initialFilterBy);
  const [genres, setGenres] = useState<string[]>(initialGenres);
  const [years, setYears] = useState<string[]>(initialYears);
  const [tags, setTags] = useState<string[]>(initialTags);
  const [officialRatings, setOfficialRatings] = useState<string[]>(
    initialOfficialRatings,
  );
  const [languageSelections, setLanguageSelections] = useState<
    Record<string, string[]>
  >(() =>
    Object.fromEntries(
      languageFilterEntries.map((entry) => [entry.key, entry.selected]),
    ),
  );

  const { data: legacyFilters, isLoading } = useQuery({
    queryKey: ["hills-library-legacy-filters", libraryId, user?.Id],
    queryFn: async () => {
      if (!api) return { Genres: [], Years: [], Tags: [] };
      const response = await getFilterApi(api).getQueryFiltersLegacy({
        userId: user?.Id,
        parentId: libraryId,
      });
      return {
        Genres: response.data.Genres ?? [],
        Years: [...(response.data.Years ?? [])]
          .sort((a, b) => b - a)
          .map(String),
        Tags: response.data.Tags ?? [],
      };
    },
    enabled: !!api && !!user?.Id && !!libraryId,
    staleTime: 5 * 60 * 1000,
  });

  const fetchedRatings = useOfficialRatingOptions(
    libraryId,
    collectionType,
    true,
  );
  const ratingOptions = useMemo(
    () => withSelectedRatings(fetchedRatings ?? [], officialRatings),
    [fetchedRatings, officialRatings],
  );

  const genreOptions = useMemo(() => {
    const base = legacyFilters?.Genres ?? [];
    const extras = genres.filter((g) => !base.includes(g));
    return [...extras, ...base];
  }, [legacyFilters?.Genres, genres]);

  const yearOptions = useMemo(() => {
    const base = legacyFilters?.Years ?? [];
    const extras = years.filter((y) => !base.includes(y));
    return [...extras, ...base];
  }, [legacyFilters?.Years, years]);

  const tagOptions = useMemo(() => {
    const base = legacyFilters?.Tags ?? [];
    const extras = tags.filter((tag) => !base.includes(tag));
    return [...extras, ...base];
  }, [legacyFilters?.Tags, tags]);

  const hasAnySelection =
    filterBy.length > 0 ||
    genres.length > 0 ||
    years.length > 0 ||
    tags.length > 0 ||
    officialRatings.length > 0 ||
    Object.values(languageSelections).some((list) => list.length > 0);

  const handleTogglePlayState = useCallback(
    (option: FilterByOption) => {
      lightHaptic();
      const next = filterBy[0] === option ? [] : [option];
      setFilterBy(next);
      onChangeFilterBy(next);
    },
    [filterBy, lightHaptic, onChangeFilterBy],
  );

  const handleToggleGenre = useCallback(
    (genre: string) => {
      lightHaptic();
      const next = toggleInList(genres, genre);
      setGenres(next);
      onChangeGenres(next);
    },
    [genres, lightHaptic, onChangeGenres],
  );

  const handleToggleYear = useCallback(
    (year: string) => {
      lightHaptic();
      const next = toggleInList(years, year);
      setYears(next);
      onChangeYears(next);
    },
    [lightHaptic, onChangeYears, years],
  );

  const handleToggleTag = useCallback(
    (tag: string) => {
      lightHaptic();
      const next = toggleInList(tags, tag);
      setTags(next);
      onChangeTags(next);
    },
    [lightHaptic, onChangeTags, tags],
  );

  const handleToggleRating = useCallback(
    (rating: string) => {
      lightHaptic();
      const next = toggleInList(officialRatings, rating);
      setOfficialRatings(next);
      onChangeOfficialRatings(next);
    },
    [lightHaptic, officialRatings, onChangeOfficialRatings],
  );

  const handleToggleLanguage = useCallback(
    (entry: LanguageFilterSectionEntry, value: string) => {
      lightHaptic();
      const current = languageSelections[entry.key] ?? [];
      const next = toggleInList(current, value);
      setLanguageSelections((prev) => ({ ...prev, [entry.key]: next }));
      entry.set(next);
    },
    [languageSelections, lightHaptic],
  );

  const handleReset = useCallback(() => {
    lightHaptic();
    setFilterBy([]);
    setGenres([]);
    setYears([]);
    setTags([]);
    setOfficialRatings([]);
    setLanguageSelections(
      Object.fromEntries(languageFilterEntries.map((entry) => [entry.key, []])),
    );
    onResetFilters();
  }, [languageFilterEntries, lightHaptic, onResetFilters]);

  return (
    <SheetScrollView>
      <View style={styles.header}>
        <Text style={styles.title}>{t("library.filters.title")}</Text>
        <View style={styles.headerActions}>
          {hasAnySelection && (
            <TouchableOpacity
              testID='hills-filter-reset-btn'
              onPress={handleReset}
              style={styles.resetButton}
              activeOpacity={0.7}
            >
              <Text style={styles.resetButtonText}>
                {t("library.filters.reset")}
              </Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            testID='hills-filter-done-btn'
            onPress={onClose}
            style={styles.doneButton}
            activeOpacity={0.8}
          >
            <Text style={styles.doneButtonText}>
              {t("library.filters.done")}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <FilterSection title={t("library.filters.play_state")}>
        {playStateOptions.map((option) => {
          const active = filterBy[0] === option.key;
          return (
            <Chip
              key={option.key}
              testID={`hills-filter-state-${option.key}`}
              label={t(`library.filter_states.${option.key}`)}
              active={active}
              onPress={() => handleTogglePlayState(option.key)}
            />
          );
        })}
      </FilterSection>

      {isLoading ? (
        <View style={styles.loaderBox}>
          <Loader />
        </View>
      ) : (
        <>
          {genreOptions.length > 0 && (
            <FilterSection title={t("library.filters.genres")}>
              {genreOptions.map((genre) => (
                <Chip
                  key={genre}
                  label={genre}
                  active={genres.includes(genre)}
                  onPress={() => handleToggleGenre(genre)}
                />
              ))}
            </FilterSection>
          )}

          {yearOptions.length > 0 && (
            <FilterSection title={t("library.filters.years")}>
              {yearOptions.map((year) => (
                <Chip
                  key={year}
                  label={year}
                  active={years.includes(year)}
                  onPress={() => handleToggleYear(year)}
                />
              ))}
            </FilterSection>
          )}

          {tagOptions.length > 0 && (
            <FilterSection title={t("library.filters.tags")}>
              {tagOptions.map((tag) => (
                <Chip
                  key={tag}
                  label={tag}
                  active={tags.includes(tag)}
                  onPress={() => handleToggleTag(tag)}
                />
              ))}
            </FilterSection>
          )}
        </>
      )}

      {ratingOptions.length > 0 && (
        <FilterSection title={t("library.filters.official_ratings")}>
          {ratingOptions.map((rating) => (
            <Chip
              key={rating}
              label={rating}
              active={officialRatings.includes(rating)}
              onPress={() => handleToggleRating(rating)}
            />
          ))}
        </FilterSection>
      )}

      {languageFilterEntries.map((entry) =>
        entry.options.length > 0 ? (
          <FilterSection key={entry.key} title={entry.title}>
            {entry.options.map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                active={(languageSelections[entry.key] ?? []).includes(
                  option.value,
                )}
                onPress={() => handleToggleLanguage(entry, option.value)}
              />
            ))}
          </FilterSection>
        ) : null,
      )}
    </SheetScrollView>
  );
};

const FilterSection: React.FC<{
  title: string;
  children: React.ReactNode;
}> = ({ title, children }) => (
  <View style={styles.section}>
    <Text style={styles.sectionTitle}>{title}</Text>
    <View style={styles.chipWrap}>{children}</View>
  </View>
);

const Chip: React.FC<{
  label: string;
  active: boolean;
  onPress: () => void;
  testID?: string;
}> = ({ label, active, onPress, testID }) => (
  <Pressable
    testID={testID}
    onPress={onPress}
    style={[styles.chip, active && styles.chipActive]}
  >
    <Text style={[styles.chipText, active && styles.chipTextActive]}>
      {label}
    </Text>
  </Pressable>
);

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: HillsTheme.textPrimary,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  resetButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: SheetColors.group,
  },
  resetButtonText: {
    fontSize: 13,
    fontWeight: "600",
    color: HillsTheme.textSecondary,
  },
  doneButton: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: HillsTheme.accent,
  },
  doneButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: HillsTheme.accentForeground,
  },
  section: {
    marginBottom: 18,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: HillsTheme.textSecondary,
    marginBottom: 10,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: SheetColors.group,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: HillsTheme.borderSubtle,
  },
  chipActive: {
    backgroundColor: HillsTheme.accent,
    borderColor: HillsTheme.accent,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "500",
    color: HillsTheme.textPrimary,
  },
  chipTextActive: {
    color: HillsTheme.accentForeground,
    fontWeight: "600",
  },
  loaderBox: {
    paddingVertical: 20,
    alignItems: "center",
  },
});
