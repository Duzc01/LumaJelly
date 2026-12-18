import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { BackHandler } from "react-native";
import { stubReactNative } from "@/test-utils/reactNative";
import { TVAddUserForm } from "./TVAddUserForm";

jest.mock("@/utils/jellyfin/publicUsers", () => ({
  getPublicLoginUsers: async () => [
    { name: "Alice", hasPassword: true },
    { name: "Bob", hasPassword: false },
  ],
}));

afterEach(() => jest.restoreAllMocks());

test("the remote back button closes the open list first", async () => {
  stubReactNative({ isTV: true, OS: "android" });
  const onBack = jest.fn();
  const subscriptions = jest.spyOn(BackHandler, "addEventListener");
  await render(
    <TVAddUserForm
      serverName='Media'
      serverAddress='https://media.example.com'
      onLogin={jest.fn()}
      onBack={onBack}
      onQuickConnect={jest.fn()}
    />,
  );
  await fireEvent.press(await screen.findByLabelText("login.select_user"));
  expect(screen.getByText("Alice")).toBeTruthy();
  const latest = subscriptions.mock.calls.at(-1);
  expect(latest?.[0]).toBe("hardwareBackPress");
  await act(async () => {
    expect(latest?.[1]({ type: "hardwareBackPress", timeStamp: 0 })).toBe(true);
  });
  expect(screen.queryByText("Alice")).toBeNull();
  expect(onBack).not.toHaveBeenCalled();
});

test("the Apple TV menu button closes the open list first", async () => {
  stubReactNative({ isTV: true, OS: "ios" });
  const onBack = jest.fn();
  const subscriptions = jest.spyOn(BackHandler, "addEventListener");
  await render(
    <TVAddUserForm
      serverName='Media'
      serverAddress='https://media.example.com'
      onLogin={jest.fn()}
      onBack={onBack}
      onQuickConnect={jest.fn()}
    />,
  );
  await fireEvent.press(await screen.findByLabelText("login.select_user"));
  expect(screen.getByText("Alice")).toBeTruthy();
  const latest = subscriptions.mock.calls.at(-1);
  expect(latest?.[0]).toBe("hardwareBackPress");
  await act(async () => {
    expect(latest?.[1]({ type: "hardwareBackPress", timeStamp: 0 })).toBe(true);
  });
  expect(screen.queryByText("Alice")).toBeNull();
  expect(onBack).not.toHaveBeenCalled();
});

test.each(["ios", "android"] as const)(
  "a remote can select a public user and submit on %s TV",
  async (OS) => {
    stubReactNative({ isTV: true, OS });
    const onLogin = jest.fn();
    await render(
      <TVAddUserForm
        serverName='Media'
        serverAddress='https://media.example.com'
        onLogin={onLogin}
        onBack={jest.fn()}
        onQuickConnect={jest.fn()}
      />,
    );
    await fireEvent.press(await screen.findByLabelText("login.select_user"));
    expect(
      screen.getByRole("button", { name: "Alice" }).props.hasTVPreferredFocus,
    ).toBe(true);
    await fireEvent.press(screen.getByText("Bob"));
    expect(screen.getByDisplayValue("Bob")).toBeTruthy();
    expect(screen.queryByText("Alice")).toBeNull();
    expect(onLogin).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText("login.login_button"));
    expect(onLogin).toHaveBeenCalledWith("Bob", "", false);
  },
);
