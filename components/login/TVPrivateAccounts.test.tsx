import { fireEvent, render, screen } from "@testing-library/react-native";
import { createStore, Provider } from "jotai";
import { useState } from "react";
import { storage } from "@/utils/mmkv";
import type { SavedServer } from "@/utils/secureCredentials";
import { TVServerSelectionScreen } from "./TVServerSelectionScreen";
import { TVUserSelectionScreen } from "./TVUserSelectionScreen";

const mockMmkvValues = new Map<string, string>();

jest.mock("react-native-mmkv", () => ({
  ...jest.requireActual("@/test-utils/mmkv").mmkvModule,
  useMMKVString: (key: string) => [
    mockMmkvValues.get(key),
    (value: string | undefined) => {
      if (value === undefined) mockMmkvValues.delete(key);
      else mockMmkvValues.set(key, value);
    },
  ],
}));

jest.mock("@/components/tv/hooks/useTVFocusAnimation", () => ({
  useTVFocusAnimation: () => ({
    focused: false,
    handleFocus: jest.fn(),
    handleBlur: jest.fn(),
    animatedStyle: {},
  }),
}));

jest.mock("@/constants/TVTypography", () => ({
  useScaledTVTypography: () => ({
    title: 32,
    heading: 24,
    body: 18,
    callout: 16,
  }),
}));

const savedServers: SavedServer[] = [
  {
    address: "https://public.example.com",
    name: "Public Server",
    accounts: [
      {
        userId: "u-pub",
        username: "PublicUser",
        securityType: "none",
        savedAt: 1,
      },
      {
        userId: "u-sec",
        username: "HiddenUser",
        securityType: "none",
        savedAt: 2,
        isPrivate: true,
      },
    ],
  },
  {
    address: "https://secret.example.com",
    name: "Secret Server",
    accounts: [
      {
        userId: "u-priv",
        username: "SecretOnly",
        securityType: "none",
        savedAt: 3,
        isPrivate: true,
      },
    ],
  },
];

function ServerSelectionHarness({
  onSelect,
}: {
  onSelect: (server: SavedServer) => void;
}) {
  const [unlocked, setUnlocked] = useState(false);
  return (
    <TVServerSelectionScreen
      onServerSelect={onSelect}
      onAddServer={jest.fn()}
      onDeleteServer={jest.fn()}
      privateModeUnlocked={unlocked}
      onTogglePrivateMode={() => setUnlocked((previous) => !previous)}
    />
  );
}

function UserSelectionHarness({ server }: { server: SavedServer }) {
  const [unlocked, setUnlocked] = useState(false);
  return (
    <TVUserSelectionScreen
      server={server}
      onUserSelect={jest.fn()}
      onAddUser={jest.fn()}
      onChangeServer={jest.fn()}
      privateModeUnlocked={unlocked}
      onTogglePrivateMode={() => setUnlocked((previous) => !previous)}
    />
  );
}

beforeEach(() => {
  storage.clearAll();
  mockMmkvValues.clear();
  mockMmkvValues.set("previousServers", JSON.stringify(savedServers));
});

test("hides private servers until the Lumafin title is pressed 7 times", async () => {
  const onSelect = jest.fn();
  await render(
    <Provider store={createStore()}>
      <ServerSelectionHarness onSelect={onSelect} />
    </Provider>,
  );

  expect(screen.getByText("Public Server")).toBeTruthy();
  expect(screen.queryByText("Secret Server")).toBeNull();

  const title = screen.getByTestId("tv-server-selection-title");
  expect(title.props.focusable).toBe(true);
  for (let index = 0; index < 7; index += 1) {
    await fireEvent.press(title);
  }

  expect(screen.getByText("Secret Server")).toBeTruthy();
  await fireEvent.press(screen.getByText("Public Server"));
  expect(onSelect).toHaveBeenCalledWith(savedServers[0]);
});

test("hides private accounts until the server title is pressed 7 times", async () => {
  await render(
    <Provider store={createStore()}>
      <UserSelectionHarness server={savedServers[0]} />
    </Provider>,
  );

  expect(screen.getByText("PublicUser")).toBeTruthy();
  expect(screen.queryByText("HiddenUser")).toBeNull();

  const title = screen.getByTestId("tv-user-selection-title");
  expect(title.props.focusable).toBe(true);
  for (let index = 0; index < 7; index += 1) {
    await fireEvent.press(title);
  }

  expect(screen.getByText("HiddenUser")).toBeTruthy();
});
