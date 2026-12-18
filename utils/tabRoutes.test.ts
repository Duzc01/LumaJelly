// Which tab a route opens in, run through the linking Expo Router builds from
// the app's own routes. It lives here rather than under app/ because Expo
// Router turns every file there into a route.
import path from "node:path";
import { getLinkingConfig } from "expo-router/build/getLinkingConfig";
import { getRoutes } from "expo-router/build/getRoutes";
import requireContext from "expo-router/build/testing-library/require-context-ponyfill";
import { Platform } from "react-native";

const APP_DIR = path.join(__dirname, "..", "app");
// What a native bundle takes routes from (expo-router/_ctx.ios.js).
const NATIVE_ROUTE_FILE =
  /^(?:\.\/)(?!(?:(?:(?:.*\+api)|(?:\+html)|(?:\+middleware)))\.[tj]sx?$).*\.[tj]sx?$/;

// The app's routes with every screen and layout stubbed: what matters is where
// a route lands, and the screens would pull in the whole app.
const appLinking = () => {
  const files = requireContext(APP_DIR, true, NATIVE_ROUTE_FILE);
  const context = Object.assign(() => ({ default: () => null }), {
    keys: files.keys,
    resolve: (key: string) => key,
    id: "0",
  });
  const routes = getRoutes(context as never, {
    skipGenerated: true,
    ignoreEntryPoints: true,
    platform: Platform.OS,
    preserveRedirectAndRewrites: true,
  });
  if (!routes) throw new Error("No routes found in app/");
  return getLinkingConfig(routes, context as never, {
    metaOnly: true,
    skipGenerated: false,
    sitemap: true,
    notFound: true,
  });
};

type NavigationState = {
  index?: number;
  routes: { name: string; state?: NavigationState }[];
};

const linking = appLinking();

/**
 * The tab group and the screen a push of `pathname` mounts, from the screen
 * whose segments are `from`: the router ranks the routes a path matches by how
 * many groups they share with where the app is.
 */
const landing = (pathname: string, from: string[]) => {
  let state = linking.getStateFromPath?.(
    pathname,
    linking.config,
    from as never,
  ) as NavigationState | undefined;
  const names: string[] = [];
  while (state) {
    const route = state.routes[state.index ?? state.routes.length - 1];
    names.push(route.name);
    state = route.state;
  }
  // ["__root", "(auth)/(tabs)", "(home)", "series/[id]"]
  return { tab: names[2], screen: names.at(-1) };
};

const IN = (tab: string, ...rest: string[]) => [
  "(auth)",
  "(tabs)",
  tab,
  ...rest,
];

describe("tab routes", () => {
  test("every secondary detail route opens on the root stack above the tabs", () => {
    expect(landing("/series/1", IN("(home)"))).toEqual({
      tab: undefined,
      screen: "(auth)/series/[id]",
    });
    expect(landing("/series/1", IN("(libraries)"))).toEqual({
      tab: undefined,
      screen: "(auth)/series/[id]",
    });
    expect(landing("/series/1", IN("(watching)"))).toEqual({
      tab: undefined,
      screen: "(auth)/series/[id]",
    });
    expect(landing("/series/1", IN("(search)"))).toEqual({
      tab: undefined,
      screen: "(auth)/series/[id]",
    });
    expect(landing("/series/1", IN("(more)"))).toEqual({
      tab: undefined,
      screen: "(auth)/series/[id]",
    });
    expect(landing("/items/page", IN("(watching)"))).toEqual({
      tab: undefined,
      screen: "(auth)/items/page",
    });
  });

  test("music and library detail routes open on the root stack from anywhere", () => {
    expect(landing("/music/artist/1", ["(auth)", "now-playing"])).toEqual({
      tab: undefined,
      screen: "(auth)/music/artist/[artistId]",
    });
    expect(landing("/music/album/1", [])).toEqual({
      tab: undefined,
      screen: "(auth)/music/album/[albumId]",
    });
    expect(landing("/lib-1", IN("(libraries)"))).toEqual({
      tab: undefined,
      screen: "(auth)/[libraryId]",
    });
    expect(landing("/upcoming", IN("(home)"))).toEqual({
      tab: undefined,
      screen: "(auth)/upcoming",
    });
  });

  test("favorites, watchlists, sessions, settings, search and downloads open on the root stack", () => {
    for (const [pathname, screen] of [
      ["/favorites", "(auth)/favorites/index"],
      ["/favorites/see-all", "(auth)/favorites/see-all"],
      ["/watchlists", "(auth)/watchlists/index"],
      ["/sessions", "(auth)/sessions/index"],
      ["/settings", "(auth)/settings"],
      ["/settings/logs/page", "(auth)/settings/logs/page"],
      ["/companion-login", "(auth)/companion-login"],
      ["/downloads", "(auth)/downloads/index"],
      ["/search", "(auth)/search"],
    ]) {
      expect(landing(pathname, IN("(home)"))).toEqual({
        tab: undefined,
        screen,
      });
    }
  });

  test("a watchlist and its sheets open on the root stack", () => {
    expect(landing("/watchlists/7", IN("(home)"))).toEqual({
      tab: undefined,
      screen: "(auth)/watchlists/[watchlistId]",
    });
    expect(landing("/watchlists/create", IN("(more)"))).toEqual({
      tab: undefined,
      screen: "(auth)/watchlists/create",
    });
    expect(landing("/watchlists/edit/7", ["(auth)", "watchlists"])).toEqual({
      tab: undefined,
      screen: "(auth)/watchlists/edit/[watchlistId]",
    });
  });

  test("tab roots keep only their own index pages", () => {
    expect(landing("/(auth)/(tabs)/(home)", IN("(home)"))).toEqual({
      tab: "(home)",
      screen: "index",
    });
    expect(landing("/(auth)/(tabs)/(libraries)", IN("(home)"))).toEqual({
      tab: "(libraries)",
      screen: "index",
    });
    expect(landing("/(auth)/(tabs)/(watching)", IN("(home)"))).toEqual({
      tab: "(watching)",
      screen: "index",
    });
    expect(landing("/(auth)/(tabs)/(more)", IN("(home)"))).toEqual({
      tab: "(more)",
      screen: "index",
    });
    expect(landing("/(auth)/(tabs)/(tv-favorites)", IN("(home)"))).toEqual({
      tab: "(tv-favorites)",
      screen: "index",
    });
    expect(landing("/(auth)/(tabs)/(tv-watchlists)", IN("(home)"))).toEqual({
      tab: "(tv-watchlists)",
      screen: "index",
    });
  });

  test("servers and add-server open on the root stack instead of hijacking the More tab", () => {
    expect(landing("/servers", IN("(home)"))).toEqual({
      tab: undefined,
      screen: "(auth)/servers",
    });
    expect(landing("/add-server", IN("(home)"))).toEqual({
      tab: undefined,
      screen: "(auth)/add-server",
    });
    expect(landing("/add-server", IN("(watching)"))).toEqual({
      tab: undefined,
      screen: "(auth)/add-server",
    });
  });
});
