import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { atom, createStore, Provider } from "jotai";
import type { ReactNode } from "react";
import { StyleSheet } from "react-native";
import { ServersManager } from "@/components/servers/ServersManager";
import { buildServerSessionKey } from "@/utils/multiServer";
import type { SavedServer } from "@/utils/secureCredentials";

const mockApiAtom = atom<{ basePath: string } | null>(null);
const mockUserAtom = atom<{ Id: string; Name?: string } | null>(null);
const mockRouterPush = jest.fn();
const mockLoginWithSavedCredential = jest.fn();
const mockLogout = jest.fn();
const mockUpdateServerPrivacy = jest.fn();
const mockUpdateAccountPrivacy = jest.fn();
let mockSavedServers: SavedServer[] = [];
let capturedHeaderTitle: (() => ReactNode) | undefined;

jest.mock("expo-router", () => ({
  useNavigation: () => ({
    setOptions: (options: { headerTitle?: () => ReactNode }) => {
      capturedHeaderTitle = options.headerTitle;
    },
  }),
}));

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: "success" },
}));

jest.mock("sonner-native", () => ({
  toast: { success: jest.fn() },
}));

jest.mock("@/hooks/useAppRouter", () => ({
  __esModule: true,
  default: () => ({ push: mockRouterPush }),
}));

jest.mock("@/providers/GlobalModalProvider", () => ({
  useGlobalModal: () => ({ showModal: jest.fn(), hideModal: jest.fn() }),
}));

jest.mock("@/providers/JellyfinProvider", () => ({
  get apiAtom() {
    return mockApiAtom;
  },
  get userAtom() {
    return mockUserAtom;
  },
  useJellyfin: () => ({
    loginWithSavedCredential: (...args: unknown[]) =>
      mockLoginWithSavedCredential(...args),
    logout: (...args: unknown[]) => mockLogout(...args),
  }),
}));

jest.mock("@/hooks/useMultiServerSessions", () => ({
  useMultiServerSessions: () => ({
    savedServers: mockSavedServers,
    ensureCurrentAccountSaved: jest.fn(() => Promise.resolve()),
  }),
}));

jest.mock("@/utils/secureCredentials", () => ({
  deleteAccountCredential: jest.fn(() => Promise.resolve()),
  getServerCustomHeaders: jest.fn(() => []),
  removeServerFromList: jest.fn(() => Promise.resolve()),
  updateAccountPrivacy: (...args: unknown[]) =>
    mockUpdateAccountPrivacy(...args),
  updateServerCustomHeaders: jest.fn(),
  updateServerPrivacy: (...args: unknown[]) => mockUpdateServerPrivacy(...args),
}));

async function renderServersManager() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const store = createStore();
  store.set(mockApiAtom, { basePath: "https://public.example.com" });
  store.set(mockUserAtom, { Id: "user-1", Name: "Alice" });

  const HeaderHarness = () =>
    capturedHeaderTitle ? capturedHeaderTitle() : null;

  const view = await render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <ServersManager />
        <HeaderHarness />
      </QueryClientProvider>
    </Provider>,
  );

  return {
    store,
    queryClient,
    ...view,
  };
}

beforeEach(() => {
  mockRouterPush.mockReset();
  mockLoginWithSavedCredential.mockReset();
  mockLogout.mockReset();
  mockUpdateServerPrivacy.mockReset();
  mockUpdateAccountPrivacy.mockReset();
  capturedHeaderTitle = undefined;
  mockSavedServers = [
    {
      address: "https://public.example.com",
      name: "Public Server",
      accounts: [
        {
          userId: "user-1",
          username: "Alice",
          securityType: "none",
          savedAt: 100,
        },
        {
          userId: "user-1b",
          username: "Bob",
          securityType: "none",
          savedAt: 150,
          isPrivate: true,
        },
      ],
    },
    {
      address: "https://secret.example.com",
      name: "Secret Server",
      isPrivate: true,
      accounts: [
        {
          userId: "user-2",
          username: "HiddenUser",
          securityType: "none",
          savedAt: 200,
        },
      ],
    },
  ];
});

describe("ServersManager private server unlock", () => {
  test("hides private servers and eye icons by default, reveals all after 7 title taps, and toggles privacy", async () => {
    const aliceKey = buildServerSessionKey(
      "https://public.example.com",
      "user-1",
    );
    const bobKey = buildServerSessionKey(
      "https://public.example.com",
      "user-1b",
    );
    const secretKey = buildServerSessionKey(
      "https://secret.example.com",
      "user-2",
    );

    const view = await renderServersManager();
    // Re-render once so HeaderHarness picks up the headerTitle set in useLayoutEffect.
    await view.rerender(
      <Provider store={view.store}>
        <QueryClientProvider client={view.queryClient}>
          <ServersManager />
          {capturedHeaderTitle ? capturedHeaderTitle() : null}
        </QueryClientProvider>
      </Provider>,
    );

    expect(screen.getByTestId(`server-card-${aliceKey}`)).toBeTruthy();
    expect(screen.getByText("Public Server")).toBeTruthy();
    expect(screen.queryByTestId(`server-card-${bobKey}`)).toBeNull();
    expect(screen.queryByTestId(`server-card-${secretKey}`)).toBeNull();
    expect(screen.queryByText("Secret Server")).toBeNull();
    expect(screen.queryByText("HiddenUser")).toBeNull();
    expect(
      screen.queryByTestId(`server-privacy-toggle-${aliceKey}`),
    ).toBeNull();

    const headerTitle = screen.getByTestId("servers-header-title");
    for (let index = 0; index < 6; index++) {
      await fireEvent.press(headerTitle);
    }
    expect(screen.queryByText("Secret Server")).toBeNull();

    await fireEvent.press(headerTitle);
    expect(screen.getByTestId("servers-private-mode-banner")).toBeTruthy();
    expect(screen.getByText("Public Server (Alice)")).toBeTruthy();
    expect(screen.getByTestId(`server-card-${bobKey}`)).toBeTruthy();
    expect(screen.getByText("Secret Server")).toBeTruthy();
    expect(screen.queryByText("HiddenUser")).toBeNull();
    expect(
      screen.getByTestId(`server-privacy-toggle-${aliceKey}`),
    ).toBeTruthy();
    expect(
      screen.queryByTestId(`server-temp-reveal-toggle-${aliceKey}`),
    ).toBeNull();
    expect(screen.getByTestId(`server-privacy-toggle-${bobKey}`)).toBeTruthy();
    expect(
      screen.getByTestId(`server-temp-reveal-toggle-${bobKey}`),
    ).toBeTruthy();
    expect(
      screen.getByTestId(`server-privacy-toggle-${secretKey}`),
    ).toBeTruthy();
    expect(
      screen.getByTestId(`server-temp-reveal-toggle-${secretKey}`),
    ).toBeTruthy();

    // Eye icon temporarily reveals a private server in memory without modifying persisted privacy.
    await fireEvent.press(
      screen.getByTestId(`server-temp-reveal-toggle-${secretKey}`),
    );
    expect(mockUpdateAccountPrivacy).not.toHaveBeenCalled();
    expect(
      screen.getByTestId(`server-temp-public-tag-${secretKey}`),
    ).toBeTruthy();
    expect(
      screen.getByText("HiddenUser · https://secret.example.com"),
    ).toBeTruthy();

    // Exiting 7-tap mode keeps temporarily revealed private server visible with its eye button so it can be re-hidden.
    await fireEvent.press(screen.getByTestId("servers-private-mode-done"));
    expect(screen.getByTestId(`server-card-${secretKey}`)).toBeTruthy();
    expect(
      screen.getByTestId(`server-temp-reveal-toggle-${secretKey}`),
    ).toBeTruthy();
    expect(
      screen.queryByTestId(`server-privacy-toggle-${secretKey}`),
    ).toBeNull();

    // Re-hiding via eye icon hides the private server again immediately.
    await fireEvent.press(
      screen.getByTestId(`server-temp-reveal-toggle-${secretKey}`),
    );
    expect(screen.queryByTestId(`server-card-${secretKey}`)).toBeNull();

    // Re-unlock private mode to verify the lock icon persists privacy changes.
    for (let index = 0; index < 7; index++) {
      await fireEvent.press(headerTitle);
    }

    await fireEvent.press(
      screen.getByTestId(`server-privacy-toggle-${bobKey}`),
    );
    expect(mockUpdateAccountPrivacy).toHaveBeenCalledWith(
      "https://public.example.com",
      "user-1b",
      false,
    );

    await fireEvent.press(
      screen.getByTestId(`server-privacy-toggle-${secretKey}`),
    );
    expect(mockUpdateAccountPrivacy).toHaveBeenCalledWith(
      "https://secret.example.com",
      "user-2",
      false,
    );

    await fireEvent.press(
      screen.getByTestId(`server-privacy-toggle-${aliceKey}`),
    );
    expect(mockUpdateAccountPrivacy).toHaveBeenCalledWith(
      "https://public.example.com",
      "user-1",
      true,
    );
  });

  test("keeps the custom header title vertically centred in the native header", async () => {
    const view = await renderServersManager();
    await view.rerender(
      <Provider store={view.store}>
        <QueryClientProvider client={view.queryClient}>
          <ServersManager />
          {capturedHeaderTitle ? capturedHeaderTitle() : null}
        </QueryClientProvider>
      </Provider>,
    );

    const headerTitle = screen.getByTestId("servers-header-title");
    expect(StyleSheet.flatten(headerTitle.props.style)).toMatchObject({
      justifyContent: "center",
    });
    expect(
      StyleSheet.flatten(screen.getByText("servers.title").props.style),
    ).toMatchObject({
      includeFontPadding: false,
      textAlignVertical: "center",
    });
  });
});
