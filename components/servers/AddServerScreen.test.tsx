import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { Alert } from "react-native";
import { AddServerScreen } from "@/components/servers/AddServerScreen";
import zhCN from "@/translations/zh-CN.json";

const mockPublicUsers = jest.fn();
jest.mock("@/utils/jellyfin/publicUsers", () => ({
  getPublicLoginUsers: (...args: unknown[]) => mockPublicUsers(...args),
}));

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

describe("AddServerScreen", () => {
  beforeEach(() => {
    mockCheckJellyfinServer.mockReset();
    mockAuthenticateAndSaveServer
      .mockReset()
      .mockResolvedValue({ serverName: "Media Server" });
    mockPublicUsers.mockReset().mockResolvedValue([]);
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

  async function connect(url = "https://media.example.com") {
    mockCheckJellyfinServer.mockResolvedValueOnce({
      url,
      name: "Media Server",
    });
    await fireEvent.changeText(screen.getByTestId("add-server-url-input"), url);
    await fireEvent.press(screen.getByTestId("add-server-connect-button"));
    await screen.findByPlaceholderText("用户名");
  }

  test("only offers public users after connection and waits for explicit sign-in", async () => {
    mockPublicUsers.mockResolvedValueOnce([
      { name: "Alice", hasPassword: true },
      { name: "Bob", hasPassword: false },
    ]);
    await renderScreen();
    expect(mockPublicUsers).not.toHaveBeenCalled();
    await connect();
    const toggle = await screen.findByLabelText("选择要登录的用户");
    expect(screen.queryByText("Alice")).toBeNull();
    await fireEvent.press(toggle);
    await fireEvent.press(screen.getByText("Alice"));
    expect(screen.getByDisplayValue("Alice")).toBeTruthy();
    expect(screen.queryByText("Bob")).toBeNull();
    await fireEvent.changeText(
      screen.getByPlaceholderText("密码"),
      "alice-secret",
    );
    await fireEvent.press(toggle);
    expect(
      screen.getByRole("button", { name: "Alice", selected: true }),
    ).toBeTruthy();
    await fireEvent.press(screen.getByText("Alice"));
    expect(screen.getByPlaceholderText("密码").props.value).toBe(
      "alice-secret",
    );
    await fireEvent.press(toggle);
    await fireEvent.press(screen.getByText("Bob"));
    expect(screen.getByPlaceholderText("密码").props.value).toBe("");
    expect(mockAuthenticateAndSaveServer).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText("添加服务器"));
    expect(mockAuthenticateAndSaveServer).toHaveBeenCalledWith({
      serverName: "Media Server",
      serverUrl: "https://media.example.com",
      username: "Bob",
      password: "",
    });
  });

  test("a long list can be dismissed to type or reopened to choose the last account", async () => {
    mockPublicUsers.mockResolvedValueOnce(
      Array.from({ length: 30 }, (_, i) => ({ name: `用户 ${i + 1}` })),
    );
    await renderScreen();
    await connect();
    const username = screen.getByPlaceholderText("用户名");
    const toggle = await screen.findByLabelText("选择要登录的用户");
    await fireEvent.changeText(username, "manual");
    await fireEvent.press(toggle);
    await fireEvent(username, "focus");
    expect(screen.queryByText("用户 30")).toBeNull();
    expect(screen.getByDisplayValue("manual")).toBeTruthy();
    await fireEvent.press(toggle);
    await fireEvent.press(screen.getByText("用户 30"));
    expect(screen.getByDisplayValue("用户 30")).toBeTruthy();
    expect(mockPublicUsers).toHaveBeenCalledTimes(1);
  });

  test.each(["empty", "error"])(
    "manual login still works when the user list is %s",
    async (reply) => {
      if (reply === "empty") mockPublicUsers.mockResolvedValueOnce([]);
      else mockPublicUsers.mockRejectedValueOnce(new Error("Unavailable"));
      await renderScreen();
      await connect();
      expect(screen.queryByLabelText("选择要登录的用户")).toBeNull();
      await fireEvent.changeText(
        screen.getByPlaceholderText("用户名"),
        "hidden",
      );
      await fireEvent.changeText(screen.getByPlaceholderText("密码"), "pw");
      await fireEvent.press(screen.getByText("添加服务器"));
      expect(mockAuthenticateAndSaveServer).toHaveBeenCalledWith(
        expect.objectContaining({ username: "hidden", password: "pw" }),
      );
    },
  );

  test("changing servers discards credentials and a late response cannot replace the new choices", async () => {
    let finish!: (value: { name: string }[]) => void;
    mockPublicUsers.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await renderScreen();
    await connect();
    await fireEvent.changeText(screen.getByPlaceholderText("用户名"), "old");
    await fireEvent.changeText(screen.getByPlaceholderText("密码"), "old-pw");
    await fireEvent.press(screen.getByText("修改"));
    expect(mockPublicUsers.mock.calls[0][1].aborted).toBe(true);
    mockPublicUsers.mockResolvedValueOnce([{ name: "New user" }]);
    await connect("https://other.example.com/jellyfin");
    expect(mockPublicUsers.mock.calls[1][0]).toBe(
      "https://other.example.com/jellyfin",
    );
    expect(screen.getByPlaceholderText("用户名").props.value).toBe("");
    expect(screen.getByPlaceholderText("密码").props.value).toBe("");
    await act(async () => finish([{ name: "Old user" }]));
    await fireEvent.press(await screen.findByLabelText("选择要登录的用户"));
    expect(screen.getByText("New user")).toBeTruthy();
    expect(screen.queryByText("Old user")).toBeNull();
  });
});
