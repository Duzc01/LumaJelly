import {
  type AndroidConfig,
  type ConfigPlugin,
  withAndroidStyles,
} from "expo/config-plugins";

/**
 * Material 3 sets `?attr/actionBarSize` to `64dp` while AppCompat's `Toolbar`
 * defaults to `buttonGravity="top"` and `Widget.AppCompat.Toolbar.Button.Navigation`
 * specifies no `android:minHeight`.
 *
 * Because `react-native-screens`' `CustomToolbar` adds `paddingTop = statusBarHeight`
 * for edge-to-edge, `Toolbar.onMeasure` compares `maxChildHeight + paddingTop`
 * against `64dp`, leaving usable content height `space < 64dp`. In `onLayout`,
 * `mNavButtonView` (`Gravity.TOP`) still aligns against `alignmentHeight = 64dp`
 * (`centerY = paddingTop + 32dp`), whereas the native title, custom `headerTitle`
 * (`ScreenStackHeaderLeftView`), and `headerRight` (`ScreenStackHeaderRightView`)
 * center within `space` (`centerY = paddingTop + space / 2`), making every header
 * title sit visibly higher than the back arrow.
 *
 * Setting `buttonGravity="center_vertical"` aligns the back button with the same
 * `paddingTop + space / 2` centre line as the title and right actions, while
 * `android:minHeight="56dp"` on the navigation button guarantees a full `56dp`
 * content row (matching Material touch targets and `useTransparentHeaderPadding`).
 */
export const TOOLBAR_STYLE_NAME = "LumaToolbar";
export const TOOLBAR_NAV_BUTTON_STYLE_NAME = "LumaToolbarNavigationButton";
export const TOOLBAR_NAV_BUTTON_MIN_HEIGHT = "56dp";

type StyleEntry = NonNullable<
  AndroidConfig.Resources.ResourceXML["resources"]["style"]
>[number];

const upsertStyleItem = (
  style: StyleEntry,
  name: string,
  value: string,
): void => {
  const items = style.item ?? [];
  const existing = items.find((item) => item.$?.name === name);
  if (existing) {
    existing._ = value;
  } else {
    items.push({ $: { name }, _: value });
  }
  style.item = items;
};

const upsertStyleDefinition = (
  stylesList: StyleEntry[],
  nextStyle: StyleEntry,
): StyleEntry[] => {
  const filtered = stylesList.filter(
    (style) => style.$?.name !== nextStyle.$.name,
  );
  filtered.push(nextStyle);
  return filtered;
};

export const applyAndroidToolbarAlignment = (
  styles: AndroidConfig.Resources.ResourceXML,
): void => {
  let stylesList = styles.resources.style ?? [];

  const appTheme = stylesList.find((style) => style.$?.name === "AppTheme");
  if (appTheme) {
    upsertStyleItem(appTheme, "toolbarStyle", `@style/${TOOLBAR_STYLE_NAME}`);
    upsertStyleItem(
      appTheme,
      "toolbarNavigationButtonStyle",
      `@style/${TOOLBAR_NAV_BUTTON_STYLE_NAME}`,
    );
  }

  stylesList = upsertStyleDefinition(stylesList, {
    $: { name: TOOLBAR_STYLE_NAME, parent: "Widget.Material3.Toolbar" },
    item: [{ $: { name: "buttonGravity" }, _: "center_vertical" }],
  });

  stylesList = upsertStyleDefinition(stylesList, {
    $: {
      name: TOOLBAR_NAV_BUTTON_STYLE_NAME,
      parent: "Widget.AppCompat.Toolbar.Button.Navigation",
    },
    item: [
      { $: { name: "android:minHeight" }, _: TOOLBAR_NAV_BUTTON_MIN_HEIGHT },
    ],
  });

  styles.resources.style = stylesList;
};

const withAndroidToolbarAlignment: ConfigPlugin = (expoConfig) =>
  withAndroidStyles(expoConfig, (modConfig) => {
    applyAndroidToolbarAlignment(modConfig.modResults);
    return modConfig;
  });

export default withAndroidToolbarAlignment;
