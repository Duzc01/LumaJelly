import { Stack } from "expo-router";
import type { TFunction } from "i18next";
import type { ComponentProps } from "react";
import { Platform } from "react-native";
import { HillsTheme } from "@/constants/Colors";

type ICommonScreenOptions = ComponentProps<typeof Stack.Screen>["options"];

/**
 * Fully transparent navigation bar options shared across all phone/tablet
 * stack screens on both iOS and Android.
 *
 * Never set `headerBackground: () => null`: `NativeStackView` renders any
 * non-null `headerBackground` inside an absolute top `View` (`zIndex: 1`,
 * `elevation: 1`, without `pointerEvents="none"`), even when `headerShown`
 * is `false`, swallowing all touches in the top ~96dp of child screens.
 */
export const transparentHeaderOptions: ICommonScreenOptions = {
  headerTransparent: true,
  headerStyle: { backgroundColor: "transparent" },
  headerShadowVisible: false,
  headerBlurEffect: "none",
  statusBarStyle: "light",
};

/**
 * Applied via `<Stack screenOptions={...}>` in every tab layout.
 *
 * The native stack renders its own back button, aligned by UIKit / the Android
 * Toolbar, so screens must never supply a custom `headerLeft` just to go back —
 * that is what knocked every header out of alignment. These two options are all
 * it takes to match the app's look: a white chevron with no back title.
 *
 * `scrollEdgeEffects.top` is hidden because on iOS 26 UIKit paints a soft blur
 * under the navigation bar of any inset-adjusted scroll view, which defeats the
 * fully transparent headers this app uses.
 */
export const stackScreenOptions: ICommonScreenOptions = {
  headerTintColor: "white",
  headerBackButtonDisplayMode: "minimal",
  scrollEdgeEffects: { top: "hidden" },
  contentStyle: { backgroundColor: HillsTheme.background },
  ...transparentHeaderOptions,
  // Android's default react-native-screens transition (API 33+) only shifts
  // the outgoing screen by 10% and fades the incoming screen in over 83ms,
  // which feels like an abrupt flash instead of a coordinated push/pop.
  // `ios_from_right` matches Hills' depthSlide: incoming slides 100%->0% from
  // the right while the outgoing screen parallax-shifts 0%->-30% underneath.
  ...(!Platform.isTV && Platform.OS === "android"
    ? { animation: "ios_from_right" as const }
    : {}),
  // On TV, UINavigationController must never lay out its opaque bar: it first
  // frames the stack at the bar's 104pt height, then relayouts full-screen,
  // which is the visible upward jump on tab mount.
  ...(Platform.isTV ? { headerShown: false, headerTransparent: true } : {}),
};

/** Index screens of the TV tab stacks — same reason as `stackScreenOptions`. */
export const tvTabIndexScreenOptions: ICommonScreenOptions = {
  headerShown: false,
  headerTransparent: true,
};

export const commonScreenOptions: ICommonScreenOptions = {
  title: "",
  headerShown: !Platform.isTV,
  ...transparentHeaderOptions,
};

const routes = [
  "persons/[personId]",
  "studios/[studioId]",
  "items/page",
  "series/[id]",
  "collections/[collectionId]",
  "[libraryId]",
  "music/album/[albumId]",
  "music/artist/[artistId]",
  "music/playlist/[playlistId]",
  "audiobooks/book/[bookId]",
  "audiobooks/author/[author]",
  "favorites/see-all",
  // The Seerr page opens from library series pages too, not only from search —
  // an undeclared screen falls back to the route name as its title.
  "seerr/page",
  "seerr/person/[personId]",
  "seerr/company/[companyId]",
  "seerr/genre/[genreId]",
  "watchlists/[watchlistId]",
];

export const nestedTabPageScreenOptions: Record<string, ICommonScreenOptions> =
  Object.fromEntries(routes.map((route) => [route, commonScreenOptions]));

const withAuthPrefix = (
  entries: Record<string, ICommonScreenOptions>,
): Record<string, ICommonScreenOptions> =>
  Object.fromEntries(
    Object.entries(entries).map(([name, options]) => [
      `(auth)/${name}`,
      options,
    ]),
  );

const watchlistSheetOptions: ICommonScreenOptions = {
  presentation: "modal",
  headerShown: !Platform.isTV,
  ...transparentHeaderOptions,
  headerTintColor: "white",
  contentStyle: { backgroundColor: "#171717" },
};

/**
 * The watchlist create and edit sheets, presented as modals on the root stack.
 */
export const watchlistSheetScreenOptions = (
  t: TFunction,
): Record<string, ICommonScreenOptions> => ({
  "watchlists/create": {
    ...watchlistSheetOptions,
    title: t("watchlists.create_title"),
  },
  "watchlists/edit/[watchlistId]": {
    ...watchlistSheetOptions,
    title: t("watchlists.edit_title"),
  },
});

const titledScreen = (title: string): ICommonScreenOptions => ({
  title,
  headerShown: !Platform.isTV,
  ...transparentHeaderOptions,
});

/**
 * Every secondary screen pushed over the tab bar on the root `(auth)` stack.
 * Keeping all sub-pages here prevents each tab from accumulating its own
 * duplicate stack of detail screens and hides the floating tab bar underneath.
 */
export const rootSecondaryScreenOptions = (
  t: TFunction,
): Record<string, ICommonScreenOptions> => ({
  ...withAuthPrefix(nestedTabPageScreenOptions),
  ...withAuthPrefix(watchlistSheetScreenOptions(t)),
  "(auth)/search": titledScreen(t("tabs.search")),
  "(auth)/downloads/index": titledScreen(t("home.downloads.downloads_title")),
  "(auth)/upcoming": titledScreen(t("upcoming.title")),
  "(auth)/favorites/index": titledScreen(t("tabs.favorites")),
  "(auth)/watchlists/index": titledScreen(t("watchlists.title")),
  "(auth)/sessions/index": titledScreen(t("home.sessions.title")),
  "(auth)/settings": titledScreen(t("home.settings.settings_title")),
  "(auth)/companion-login": titledScreen(t("companion_login.title")),
  "(auth)/settings/playback-controls/page": titledScreen(
    t("home.settings.playback_controls.title"),
  ),
  "(auth)/settings/audio-subtitles/page": titledScreen(
    t("home.settings.audio_subtitles.title"),
  ),
  "(auth)/settings/segment-skip/page": titledScreen(
    t("home.settings.other.segment_skip_settings"),
  ),
  "(auth)/settings/appearance/page": titledScreen(
    t("home.settings.appearance.title"),
  ),
  "(auth)/settings/music/page": titledScreen(t("home.settings.music.title")),
  "(auth)/settings/audiobooks/page": titledScreen(t("audiobooks.title")),
  "(auth)/settings/appearance/hide-libraries/page": titledScreen(
    t("home.settings.other.hide_libraries"),
  ),
  "(auth)/settings/hide-libraries/page": titledScreen(
    t("home.settings.other.hide_libraries"),
  ),
  "(auth)/settings/plugins/page": titledScreen(
    t("home.settings.plugins.plugins_title"),
  ),
  "(auth)/settings/plugins/marlin-search/page": titledScreen("Marlin Search"),
  "(auth)/settings/plugins/seerr/page": titledScreen("Seerr"),
  "(auth)/settings/plugins/streamystats/page": titledScreen("Streamystats"),
  "(auth)/settings/plugins/kefinTweaks/page": titledScreen("KefinTweaks"),
  "(auth)/settings/intro/page": titledScreen(t("home.settings.intro.title")),
  "(auth)/settings/logs/page": titledScreen(t("home.settings.logs.logs_title")),
  "(auth)/settings/network/page": titledScreen(
    t("home.settings.network.title"),
  ),
  "(auth)/settings/notifications/page": titledScreen(
    t("home.settings.notifications.title"),
  ),
});
