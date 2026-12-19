import { Ionicons } from "@expo/vector-icons";
import type {
  BaseItemDto,
  CollectionType,
} from "@jellyfin/sdk/lib/generated-client/models";
import { LinearGradient } from "expo-linear-gradient";
import { useAtomValue } from "jotai";
import React, { useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Animated, Easing, FlatList, Pressable, View } from "react-native";
import { Image } from "@/components/common/ServerImage";
import { Text } from "@/components/common/Text";
import { getLibraryRoute } from "@/components/home/HomeLibrariesRow";
import { HillsTheme } from "@/constants/Colors";
import { useScaledTVSizes } from "@/constants/TVSizes";
import { useScaledTVTypography } from "@/constants/TVTypography";
import useRouter from "@/hooks/useAppRouter";
import { apiAtom } from "@/providers/JellyfinProvider";
import { getItemImageUrl } from "@/utils/jellyfin/image/getItemImageUrl";
import { scaleSize } from "@/utils/scaleSize";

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

interface TVHomeLibrariesRowProps {
  libraries: BaseItemDto[];
}

const TVHomeLibraryCard: React.FC<{
  library: BaseItemDto;
  width: number;
  gap: number;
  onPress: (library: BaseItemDto) => void;
}> = React.memo(({ library, width, gap, onPress }) => {
  const api = useAtomValue(apiAtom);
  const typography = useScaledTVTypography();
  const [focused, setFocused] = useState(false);
  const scale = useRef(new Animated.Value(1)).current;
  const height = Math.round((width * 9) / 16);

  const imageUrl = useMemo(
    () =>
      getItemImageUrl(api, library, "primary", {
        width,
        height,
      }) ??
      getItemImageUrl(api, library, "backdrop", {
        width,
        height,
      }),
    [api, library, width, height],
  );

  const iconName =
    LIBRARY_ICONS[library.CollectionType ?? "unknown"] ?? "folder-outline";

  const animateTo = useCallback(
    (target: number) => {
      Animated.timing(scale, {
        toValue: target,
        duration: 150,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    },
    [scale],
  );

  return (
    <Pressable
      onPress={() => onPress(library)}
      onFocus={() => {
        setFocused(true);
        animateTo(1.05);
      }}
      onBlur={() => {
        setFocused(false);
        animateTo(1);
      }}
      style={{ width, marginRight: gap }}
    >
      <Animated.View
        style={{
          transform: [{ scale }],
          width,
          height,
          borderRadius: scaleSize(18),
          overflow: "hidden",
          backgroundColor: HillsTheme.surface,
          borderWidth: focused ? scaleSize(3) : 1,
          borderColor: focused ? HillsTheme.accentSolid : HillsTheme.border,
          shadowColor: "#FFFFFF",
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: focused ? 0.45 : 0,
          shadowRadius: focused ? scaleSize(16) : 0,
        }}
      >
        {imageUrl ? (
          <Image
            source={{ uri: imageUrl }}
            style={{ width: "100%", height: "100%" }}
            contentFit='cover'
            cachePolicy='memory-disk'
          />
        ) : (
          <View
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: HillsTheme.surfaceElevated,
            }}
          >
            <Ionicons
              name={iconName}
              size={scaleSize(42)}
              color={HillsTheme.textSecondary}
            />
          </View>
        )}
        <LinearGradient
          colors={["transparent", "rgba(16, 17, 20, 0.72)"]}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: "55%",
          }}
        />
        <View
          style={{
            position: "absolute",
            left: scaleSize(14),
            bottom: scaleSize(12),
            flexDirection: "row",
            alignItems: "center",
            gap: scaleSize(8),
            backgroundColor: HillsTheme.badgeBg,
            borderWidth: 1,
            borderColor: HillsTheme.border,
            borderRadius: scaleSize(999),
            paddingHorizontal: scaleSize(12),
            paddingVertical: scaleSize(5),
          }}
        >
          <Ionicons
            name={iconName}
            size={scaleSize(18)}
            color={HillsTheme.textPrimary}
          />
          <Text
            numberOfLines={1}
            style={{
              fontSize: typography.callout,
              fontWeight: "600",
              color: HillsTheme.textPrimary,
              maxWidth: width - scaleSize(68),
            }}
          >
            {library.Name}
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  );
});

export const TVHomeLibrariesRow: React.FC<TVHomeLibrariesRowProps> = React.memo(
  ({ libraries }) => {
    const { t } = useTranslation();
    const router = useRouter();
    const sizes = useScaledTVSizes();
    const typography = useScaledTVTypography();

    const visibleLibraries = useMemo(
      () =>
        libraries.filter(
          (library) =>
            library.Id &&
            library.CollectionType !== "books" &&
            library.CollectionType !== "music",
        ),
      [libraries],
    );

    const handlePress = useCallback(
      (library: BaseItemDto) => {
        if (!library.Id) return;
        if (library.CollectionType === "livetv") {
          router.push("/(auth)/livetv/programs");
          return;
        }
        router.push(getLibraryRoute(library) as any);
      },
      [router],
    );

    const cardWidth = Math.round(sizes.posters.landscape * 0.85);

    if (visibleLibraries.length === 0) return null;

    return (
      <View>
        <Text
          style={{
            fontSize: typography.title,
            fontWeight: "700",
            color: HillsTheme.textPrimary,
            paddingHorizontal: sizes.padding.horizontal,
            marginBottom: sizes.gaps.small,
          }}
        >
          {t("tabs.library")}
        </Text>
        <FlatList
          horizontal
          data={visibleLibraries}
          keyExtractor={(item) => item.Id!}
          showsHorizontalScrollIndicator={false}
          removeClippedSubviews={false}
          style={{ overflow: "visible" }}
          contentContainerStyle={{
            paddingHorizontal: sizes.padding.horizontal,
            paddingVertical: sizes.padding.scale,
          }}
          renderItem={({ item }) => (
            <TVHomeLibraryCard
              library={item}
              width={cardWidth}
              gap={sizes.gaps.item}
              onPress={handlePress}
            />
          )}
        />
      </View>
    );
  },
);
