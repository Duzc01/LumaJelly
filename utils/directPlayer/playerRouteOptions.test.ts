import { Platform } from "react-native";
import { playerRouteOptions } from "./playerRouteOptions";

const asPlatform = (os: "ios" | "android", isTV: boolean) => {
  jest.replaceProperty(Platform, "OS", os);
  jest.spyOn(Platform, "isTV", "get").mockReturnValue(isTV);
};

afterEach(() => jest.restoreAllMocks());

// On iOS 26 react-native-screens turns the full width back swipe on for every
// screen that leaves it unset, and a horizontal swipe in the player closed it.
test("a swipe cannot close the player on an iPhone or an iPad", () => {
  asPlatform("ios", false);

  expect(playerRouteOptions().gestureEnabled).toBe(false);
});

test.each([
  ["Apple TV", "ios", true],
  ["Android", "android", false],
  ["Android TV", "android", true],
] as const)("%s keeps its back as it was", (_name, os, isTV) => {
  asPlatform(os, isTV);

  expect(playerRouteOptions()).not.toHaveProperty("gestureEnabled");
});

test("the player route keeps its hidden header without a touch-blocking headerBackground overlay", () => {
  asPlatform("android", false);

  const options = playerRouteOptions();
  expect(options).toMatchObject({
    headerShown: false,
    headerTransparent: false,
    title: "",
    contentStyle: { backgroundColor: "#000000" },
    animation: "slide_from_right",
    statusBarHidden: true,
    navigationBarHidden: true,
  });
  expect(options.headerBackground).toBeUndefined();
});

test("iOS mobile slides in from the right and hides the status bar, while TV leaves mobile transition and system bar options unset", () => {
  asPlatform("ios", false);
  expect(playerRouteOptions()).toMatchObject({
    animation: "slide_from_right",
    contentStyle: { backgroundColor: "#000000" },
    statusBarHidden: true,
  });
  expect(playerRouteOptions()).not.toHaveProperty("navigationBarHidden");

  asPlatform("android", true);
  expect(playerRouteOptions()).toMatchObject({
    contentStyle: { backgroundColor: "#000000" },
  });
  expect(playerRouteOptions()).not.toHaveProperty("animation");
  expect(playerRouteOptions()).not.toHaveProperty("statusBarHidden");
  expect(playerRouteOptions()).not.toHaveProperty("navigationBarHidden");
});
