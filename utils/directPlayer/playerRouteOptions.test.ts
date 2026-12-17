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
    statusBarHidden: true,
    navigationBarHidden: true,
  });
  expect(options.headerBackground).toBeUndefined();
});

test("iOS mobile hides the status bar and TV leaves system bar options unset", () => {
  asPlatform("ios", false);
  expect(playerRouteOptions()).toMatchObject({ statusBarHidden: true });
  expect(playerRouteOptions()).not.toHaveProperty("navigationBarHidden");

  asPlatform("android", true);
  expect(playerRouteOptions()).not.toHaveProperty("statusBarHidden");
  expect(playerRouteOptions()).not.toHaveProperty("navigationBarHidden");
});
