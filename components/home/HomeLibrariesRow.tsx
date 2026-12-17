import { Ionicons } from "@expo/vector-icons";
import type {
  BaseItemDto,
  CollectionType,
} from "@jellyfin/sdk/lib/generated-client/models";
import { LinearGradient } from "expo-linear-gradient";
import { useAtomValue } from "jotai";
import type React from "react";
import { useCallback, useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SectionHeader } from "@/components/common/SectionHeader";
import { Image } from "@/components/common/ServerImage";
import { Text } from "@/components/common/Text";
import { HillsTheme } from "@/constants/Colors";
import useRouter from "@/hooks/useAppRouter";
import { useHaptic } from "@/hooks/useHaptic";
import { apiAtom } from "@/providers/JellyfinProvider";
import { prefetchImageUrls } from "@/utils/imageCache";
import { getItemImageUrl } from "@/utils/jellyfin/image/getItemImageUrl";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

const LIBRARY_ICONS: Record<CollectionType, IconName> = {
  movies: "film-outline",
  tvshows: "tv-outline",
  music: "musical-notes-outline",
  books: "book-outline",
  homevideos: "videocam-outline",
  boxsets: "albums-outline",
  playlists: "list-outline",
  folders: "folder-outline",
  livetv: "radio-outline",
  musicvideos: "musical-notes-outline",
  photos: "images-outline",
  trailers: "videocam-outline",
  unknown: "folder-outline",
};

const CARD_WIDTH = 156;
const CARD_HEIGHT = 96;

export const getLibraryRoute = (library: BaseItemDto): string => {
  if (library.CollectionType === "livetv") {
    return "/(auth)/(tabs)/(home)/livetv";
  }
  if (library.CollectionType === "music") {
    return `/(auth)/(tabs)/(libraries)/music/${library.Id}`;
  }
  if (library.CollectionType === "books") {
    return `/(auth)/(tabs)/(libraries)/audiobooks/${library.Id}`;
  }
  return `/(auth)/(tabs)/(libraries)/${library.Id}`;
};

type Props = {
  libraries: BaseItemDto[];
};

/**
 * Hills-inspired horizontal media library strip placed directly below the Home
 * hero carousel. Keeps LumaJelly's overlaid-text card style (title drawn over
 * the artwork with a bottom scrim).
 */
export const HomeLibrariesRow: React.FC<Props> = ({ libraries }) => {
  const { t } = useTranslation();
  const api = useAtomValue(apiAtom);
  const router = useRouter();
  const lightHaptic = useHaptic("light");

  const handleOpenLibrary = useCallback(
    (library: BaseItemDto) => {
      if (!library.Id) return;
      lightHaptic();
      router.push(getLibraryRoute(library) as any);
    },
    [lightHaptic, router],
  );

  const handleOpenAllLibraries = useCallback(() => {
    lightHaptic();
    router.push("/(auth)/(tabs)/(libraries)" as any);
  }, [lightHaptic, router]);

  const libraryImageUrls = useMemo(
    () =>
      libraries.map((library) =>
        getItemImageUrl(api, library, "primary", {
          width: CARD_WIDTH * 2,
          height: CARD_HEIGHT * 2,
          pixels: true,
        }),
      ),
    [api, libraries],
  );

  useEffect(() => {
    if (Platform.isTV || libraryImageUrls.length === 0) return;
    prefetchImageUrls(libraryImageUrls, 8);
  }, [libraryImageUrls]);

  if (libraries.length === 0) return null;

  return (
    <View testID='home-libraries-row'>
      <SectionHeader
        title={t("tabs.library")}
        onPressAction={handleOpenAllLibraries}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {libraries.map((library, index) => {
          const imageUrl = libraryImageUrls[index];
          const iconName =
            (library.CollectionType && LIBRARY_ICONS[library.CollectionType]) ||
            "folder-outline";

          return (
            <Pressable
              key={library.Id}
              testID={`home-library-card-${library.Id}`}
              accessibilityRole='button'
              accessibilityLabel={library.Name || ""}
              onPress={() => handleOpenLibrary(library)}
              style={({ pressed }) => [
                styles.card,
                pressed && styles.cardPressed,
              ]}
            >
              {imageUrl ? (
                <Image
                  source={{ uri: imageUrl }}
                  style={StyleSheet.absoluteFill}
                  contentFit='cover'
                  cachePolicy='memory-disk'
                />
              ) : (
                <View style={[StyleSheet.absoluteFill, styles.placeholder]}>
                  <Ionicons
                    name={iconName}
                    size={28}
                    color='rgba(255,255,255,0.42)'
                  />
                </View>
              )}
              <LinearGradient
                colors={[
                  "rgba(10, 11, 14, 0.04)",
                  "rgba(10, 11, 14, 0.45)",
                  "rgba(10, 11, 14, 0.88)",
                ]}
                locations={[0, 0.55, 1]}
                style={StyleSheet.absoluteFill}
                pointerEvents='none'
              />
              <View style={styles.titleOverlay}>
                <Text style={styles.cardTitle} numberOfLines={1}>
                  {library.Name}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 16,
    gap: 10,
  },
  card: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: HillsTheme.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255, 255, 255, 0.12)",
    justifyContent: "flex-end",
  },
  cardPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.98 }],
  },
  placeholder: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: HillsTheme.surfaceElevated,
  },
  titleOverlay: {
    paddingHorizontal: 10,
    paddingBottom: 9,
    paddingTop: 4,
  },
  cardTitle: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
    textShadowColor: "rgba(0, 0, 0, 0.65)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
});
