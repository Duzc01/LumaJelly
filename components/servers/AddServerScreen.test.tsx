import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { Alert } from "react-native";
import { AddServerScreen } from "@/components/servers/AddServerScreen";
import zhCN from "@/translations/zh-CN.json";

const mockCheckJellyfinServer = jest.fn();
const mockAuthenticateAndSaveServer = jest.fn();
const mockRouterBack = jest.fn();

class MockServerTooOldError extends Error {}

function mockLookupZhCN(key: string): string {
  const value = key.split(".").reduce<unknown>((acc, part) => {
    if (acc && typeof acc === "object" && part in acc) {
      return (acc as Record<string, unknown>)[part];
    }
    return undefined;
  }, zhCN);
  return typeof value === "string" ? value : key;
}

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => mockLookupZhCN(key),
    i18n: { language: "zh-CN" },
  }),
}));

jest.mock("sonner-native", () => ({
  toast: { success: jest.fn() },
}));

jest.mock("@/hooks/useAppRouter", () => ({
  __esModule: true,
  default: () => ({ back: mockRouterBack }),
}));

jest.mock("@/hooks/useJellyfinDiscovery", () => ({
  useJellyfinDiscovery: () => ({
    servers: [],
    isSearching: false,
    startDiscovery: jest.fn(),
  }),
}));

jest.mock("@/hooks/useMultiServerSessions", () => ({
  useMultiServerSessions: () => ({
    ensureCurrentAccountSaved: jest.fn(() => Promise.resolve()),
  }),
}));

jest.mock("@/providers/GlobalModalProvider", () => ({
  useGlobalModal: () => ({ showModal: jest.fn(), hideModal: jest.fn() }),
}));

jest.mock("@/providers/JellyfinProvider", () => ({
  useJellyfin: () => ({
    loginWithSavedCredential: jest.fn(() => Promise.resolve()),
  }),
}));

jest.mock("@/utils/jellyfin/checkServer", () => ({
  checkJellyfinServer: (...args: unknown[]) => mockCheckJellyfinServer(...args),
  get ServerTooOldError() {
    return MockServerTooOldError;
  },
}));

jest.mock("@/utils/multiServer", () => ({
  authenticateAndSaveServer: (...args: unknown[]) =>
    mockAuthenticateAndSaveServer(...args),
}));

async function renderScreen() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  await render(
    <QueryClientProvider client={queryClient}>
      <AddServerScreen />
    </QueryClientProvider>,
  );
}

describe("AddServerScreen translations", () => {
  beforeEach(() => {
    mockCheckJellyfinServer.mockReset();
    mockAuthenticateAndSaveServer.mockReset();
    mockRouterBack.mockReset();
  });

  test("renders localized connect button, url placeholder, and discovery button without raw keys", async () => {
    await renderScreen();

    expect(screen.getByText("连接新的 Jellyfin 服务器")).toBeTruthy();
    expect(screen.getByText("自定义请求头")).toBeTruthy();
    expect(screen.getByText("连接")).toBeTruthy();
    expect(screen.getByText("搜索本地服务器")).toBeTruthy();
    expect(
      screen.getByPlaceholderText("http(s)://your-server.com"),
    ).toBeTruthy();
    expect(screen.queryByText("login.connect_button")).toBeNull();
    expect(
      screen.queryByPlaceholderText("login.server_url_placeholder"),
    ).toBeNull();
  });

  test("shows localized alert when server version is too old", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    mockCheckJellyfinServer.mockRejectedValueOnce(new MockServerTooOldError());

    await renderScreen();
    await fireEvent.changeText(
      screen.getByTestId("add-server-url-input"),
      "https://old.example.com",
    );
    await fireEvent.press(screen.getByTestId("add-server-connect-button"));

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith(
        "发现不受支持的 Jellyfin 服务器",
        "请将 Jellyfin 更新到最新版本",
      );
    });
    alertSpy.mockRestore();
  });

  test("renders localized authentication form buttons after server probe succeeds", async () => {
    mockCheckJellyfinServer.mockResolvedValueOnce({
      url: "https://media.example.com",
      name: "Media Server",
    });

    await renderScreen();
    await fireEvent.changeText(
      screen.getByTestId("add-server-url-input"),
      "https://media.example.com",
    );
    await fireEvent.press(screen.getByTestId("add-server-connect-button"));

    await waitFor(() => {
      expect(screen.getByText("修改")).toBeTruthy();
    });
    expect(screen.getByPlaceholderText("服务器名称（可选）")).toBeTruthy();
    expect(screen.getByPlaceholderText("用户名")).toBeTruthy();
    expect(screen.getByPlaceholderText("密码")).toBeTruthy();
    expect(screen.getByText("添加服务器")).toBeTruthy();
    expect(screen.getByText("添加并切换")).toBeTruthy();
  });
});
