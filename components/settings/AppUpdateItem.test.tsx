import { fireEvent, render, screen } from "@testing-library/react-native";
import { stubReactNative } from "@/test-utils/reactNative";
import { AppUpdateItem } from "./AppUpdateItem";

const mockCheck = jest.fn();
const mockInstall = jest.fn();
let mockState: {
  status:
    | "idle"
    | "checking"
    | "up-to-date"
    | "available"
    | "installing"
    | "error";
  channel: "developer" | "stable";
  update: { version: string } | null;
  error: "check" | "install" | null;
  progress: number | null;
  check: () => Promise<void>;
  install: () => Promise<void>;
};

jest.mock("@/hooks/useAppUpdate", () => ({
  useAppUpdate: () => mockState,
}));

const baseState = () => ({
  status: "idle" as const,
  channel: "developer" as const,
  update: null,
  error: null,
  progress: null,
  check: mockCheck,
  install: mockInstall,
});

describe("AppUpdateItem", () => {
  const devFlag = __DEV__;
  beforeEach(() => {
    (globalThis as { __DEV__?: boolean }).__DEV__ = false;
    stubReactNative({ OS: "android" });
    mockCheck.mockReset();
    mockInstall.mockReset();
    mockState = baseState();
  });
  afterAll(() => {
    (globalThis as { __DEV__?: boolean }).__DEV__ = devFlag;
  });

  test("checks for updates from the developer channel row", async () => {
    await render(<AppUpdateItem />);
    expect(
      screen.getByText("home.settings.user_info.check_for_updates"),
    ).toBeTruthy();
    expect(
      screen.getByText("home.settings.user_info.developer_channel"),
    ).toBeTruthy();

    fireEvent.press(
      screen.getByText("home.settings.user_info.check_for_updates"),
    );
    expect(mockCheck).toHaveBeenCalledTimes(1);
    expect(mockInstall).not.toHaveBeenCalled();
  });

  test("shows an available version and installs on tap", async () => {
    mockState = {
      ...baseState(),
      status: "available",
      update: { version: "dev #7" },
    };
    await render(<AppUpdateItem />);
    expect(
      screen.getByText("home.settings.user_info.update_available_tap"),
    ).toBeTruthy();
    expect(screen.getByText("dev #7")).toBeTruthy();

    fireEvent.press(
      screen.getByText("home.settings.user_info.check_for_updates"),
    );
    expect(mockInstall).toHaveBeenCalledTimes(1);
    expect(mockCheck).not.toHaveBeenCalled();
  });

  test("retries a failed install instead of re-checking", async () => {
    mockState = {
      ...baseState(),
      status: "error",
      error: "install",
      update: { version: "dev #7" },
    };
    await render(<AppUpdateItem />);
    expect(
      screen.getByText("home.settings.user_info.update_install_error"),
    ).toBeTruthy();

    fireEvent.press(
      screen.getByText("home.settings.user_info.check_for_updates"),
    );
    expect(mockInstall).toHaveBeenCalledTimes(1);
    expect(mockCheck).not.toHaveBeenCalled();
  });

  test("shows download progress while installing", async () => {
    mockState = {
      ...baseState(),
      status: "installing",
      progress: 42,
      update: { version: "dev #7" },
    };
    await render(<AppUpdateItem />);
    expect(
      screen.getByText("home.settings.user_info.update_downloading_progress"),
    ).toBeTruthy();
  });

  test("is hidden on iOS, TV and local debug builds", async () => {
    const { rerender } = await render(<AppUpdateItem />);
    expect(
      screen.queryByText("home.settings.user_info.check_for_updates"),
    ).toBeTruthy();

    stubReactNative({ OS: "ios" });
    await rerender(<AppUpdateItem />);
    expect(
      screen.queryByText("home.settings.user_info.check_for_updates"),
    ).toBeNull();

    stubReactNative({ OS: "android" });
    await rerender(<AppUpdateItem />);
    stubReactNative({ OS: "android", isTV: true });
    await rerender(<AppUpdateItem />);
    expect(
      screen.queryByText("home.settings.user_info.check_for_updates"),
    ).toBeNull();

    stubReactNative({ OS: "android" });
    (globalThis as { __DEV__?: boolean }).__DEV__ = true;
    await rerender(<AppUpdateItem />);
    expect(
      screen.queryByText("home.settings.user_info.check_for_updates"),
    ).toBeNull();
  });
});
