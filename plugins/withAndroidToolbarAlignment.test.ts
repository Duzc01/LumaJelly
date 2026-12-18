import {
  applyAndroidToolbarAlignment,
  TOOLBAR_NAV_BUTTON_MIN_HEIGHT,
  TOOLBAR_NAV_BUTTON_STYLE_NAME,
  TOOLBAR_STYLE_NAME,
} from "./withAndroidToolbarAlignment";

jest.mock("expo/config-plugins", () => ({
  withAndroidStyles: (config: unknown) => config,
}));

test("wires centered Toolbar buttonGravity and 56dp navigation button height into AppTheme", () => {
  const styles = {
    resources: {
      style: [
        {
          $: { name: "AppTheme", parent: "Theme.EdgeToEdge.Material3" },
          item: [{ $: { name: "colorPrimary" }, _: "@color/colorPrimary" }],
        },
      ],
    },
  };

  applyAndroidToolbarAlignment(styles);
  // Idempotent across repeated prebuilds.
  applyAndroidToolbarAlignment(styles);

  const appTheme = styles.resources.style.find(
    (style) => style.$.name === "AppTheme",
  );
  expect(appTheme?.item).toEqual(
    expect.arrayContaining([
      { $: { name: "toolbarStyle" }, _: `@style/${TOOLBAR_STYLE_NAME}` },
      {
        $: { name: "toolbarNavigationButtonStyle" },
        _: `@style/${TOOLBAR_NAV_BUTTON_STYLE_NAME}`,
      },
    ]),
  );

  const toolbarStyles = styles.resources.style.filter(
    (style) => style.$.name === TOOLBAR_STYLE_NAME,
  );
  expect(toolbarStyles).toHaveLength(1);
  expect(toolbarStyles[0].$.parent).toBe("Widget.Material3.Toolbar");
  expect(toolbarStyles[0].item).toEqual([
    { $: { name: "buttonGravity" }, _: "center_vertical" },
  ]);

  const navButtonStyles = styles.resources.style.filter(
    (style) => style.$.name === TOOLBAR_NAV_BUTTON_STYLE_NAME,
  );
  expect(navButtonStyles).toHaveLength(1);
  expect(navButtonStyles[0].$.parent).toBe(
    "Widget.Material3.Toolbar.Button.Navigation",
  );
  expect(navButtonStyles[0].item).toEqual([
    { $: { name: "android:minHeight" }, _: TOOLBAR_NAV_BUTTON_MIN_HEIGHT },
  ]);
});
