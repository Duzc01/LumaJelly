import { Ionicons } from "@expo/vector-icons";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { useSegments } from "expo-router";
import { useAtom } from "jotai";
import type React from "react";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  FlatList,
  Platform,
  StyleSheet,
  TouchableOpacity,
  View,
  type ViewProps,
} from "react-native";
import { CARD_LAYOUTS } from "@/components/cards/CardData";
import { CardRow } from "@/components/cards/CardRow";
import { SectionHeader } from "@/components/common/SectionHeader";
import { Image } from "@/components/common/ServerImage";
import { Text } from "@/components/common/Text";
import { HillsTheme } from "@/constants/Colors";
import useRouter from "@/hooks/useAppRouter";
import { useCastCrew } from "@/hooks/useCastCrew";
import { apiAtom } from "@/providers/JellyfinProvider";
import { getItemImageUrl } from "@/utils/jellyfin/image/getItemImageUrl";

const AVATAR_SIZE = 64;
const PERSON_ITEM_WIDTH = 76;
const PERSON_ITEM_GAP = 12;
const SKELETON_IDS = ["s1", "s2", "s3", "s4", "s5"];

interface PersonCardItem {
  id: string;
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
}

interface Props extends ViewProps {
  item?: BaseItemDto | null;
  loading?: boolean;
}

export const CastAndCrew: React.FC<Props> = ({ item, loading, ...props }) => {
  const [api] = useAtom(apiAtom);
  const segments = useSegments();
  const { t } = useTranslation();
  const router = useRouter();
  const from = (segments as string[])[2];

  const distinctPeople = useCastCrew(item?.People, { labelRoles: true });

  // People aren't BaseItemDto, so the cards are built here rather than by
  // CardRow's item mapping.
  const cards = useMemo<PersonCardItem[]>(
    () =>
      distinctPeople.map((person) => ({
        id: person.Id,
        title: person.Name ?? "",
        subtitle: person.Role ?? null,
        imageUrl: getItemImageUrl(api, person, "primary", {
          width: Platform.isTV
            ? CARD_LAYOUTS.portrait.cardWidth
            : AVATAR_SIZE * 2,
        }),
      })),
    [api, distinctPeople],
  );

  const openPerson = useCallback(
    (personId: string) => {
      router.push({
        pathname: "/persons/[personId]",
        params: { personId },
      });
    },
    [router],
  );

  if (!from) return null;

  if (Platform.isTV) {
    return (
      <CardRow
        {...props}
        title={t("item_card.cast_and_crew")}
        kind='portrait'
        textPlacement='below'
        footerHeight={56}
        cards={cards}
        loading={loading}
        onPressId={openPerson}
      />
    );
  }

  if (!loading && cards.length === 0) return null;

  return (
    <View {...props} style={[styles.section, props.style]}>
      <SectionHeader title={t("item_card.cast_and_crew")} />
      {loading && cards.length === 0 ? (
        <View style={styles.skeletonRow}>
          {SKELETON_IDS.map((skeletonId) => (
            <View key={skeletonId} style={styles.personItem}>
              <View style={styles.avatarSkeleton} />
              <View style={styles.nameSkeleton} />
              <View style={styles.roleSkeleton} />
            </View>
          ))}
        </View>
      ) : (
        <FlatList
          testID='cast-and-crew-list'
          data={cards}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyExtractor={(person) => person.id}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => (
            <View style={{ width: PERSON_ITEM_GAP }} />
          )}
          renderItem={({ item: person }) => (
            <TouchableOpacity
              testID={`cast-person-${person.id}`}
              activeOpacity={0.78}
              onPress={() => openPerson(person.id)}
              style={styles.personItem}
            >
              <View style={styles.avatarWrap}>
                {person.imageUrl ? (
                  <Image
                    source={{ uri: person.imageUrl }}
                    style={styles.avatarImage}
                    contentFit='cover'
                  />
                ) : (
                  <Ionicons
                    name='person'
                    size={26}
                    color={HillsTheme.textMuted}
                  />
                )}
              </View>
              <Text numberOfLines={1} style={styles.personName}>
                {person.title}
              </Text>
              {person.subtitle ? (
                <Text
                  testID={`subtitle-${person.id}`}
                  numberOfLines={1}
                  style={styles.personRole}
                >
                  {person.subtitle}
                </Text>
              ) : null}
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  section: {
    marginBottom: 14,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 2,
  },
  skeletonRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    gap: PERSON_ITEM_GAP,
  },
  personItem: {
    width: PERSON_ITEM_WIDTH,
    alignItems: "center",
  },
  avatarWrap: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    overflow: "hidden",
    backgroundColor: HillsTheme.surfaceElevated,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
  },
  personName: {
    color: HillsTheme.textPrimary,
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
    marginTop: 7,
    lineHeight: 16,
  },
  personRole: {
    color: HillsTheme.textMuted,
    fontSize: 11,
    textAlign: "center",
    marginTop: 1,
    lineHeight: 14,
  },
  avatarSkeleton: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    backgroundColor: HillsTheme.surfaceElevated,
  },
  nameSkeleton: {
    width: 56,
    height: 11,
    borderRadius: 4,
    backgroundColor: HillsTheme.surfaceElevated,
    marginTop: 8,
  },
  roleSkeleton: {
    width: 42,
    height: 9,
    borderRadius: 4,
    backgroundColor: HillsTheme.surfaceSubtle,
    marginTop: 4,
  },
});
