import { act, renderHook } from "@testing-library/react-native";
import type { AppUpdateInfo } from "@/utils/appUpdates";
import { useAppUpdate } from "./useAppUpdate";

const mockCheckForUpdate = jest.fn();
const mockDownloadAndInstallUpdate = jest.fn();
let mockSettings = {
  updateProxyEnabled: false,
  updateProxyUrl: "",
};

jest.mock("@/utils/appUpdates", () => ({
  checkForUpdate: (...args: unknown[]) => mockCheckForUpdate(...args),
  resolveUpdateSource: () => ({
    channel: "developer",
    repo: "Duzc01/Lumafin",
  }),
}));
jest.mock("@/utils/appUpdateInstall", () => ({
  downloadAndInstallUpdate: (...args: unknown[]) =>
    mockDownloadAndInstallUpdate(...args),
}));
jest.mock("@/utils/atoms/settings", () => ({
  useSettings: () => ({ settings: mockSettings }),
}));
jest.mock("@/utils/version", () => ({
  getVersionInfo: () => ({
    version: "0.56.0",
    runNumber: "6",
    builtAt: "2026-12-17T04:00:00.000Z",
    updateChannel: "developer",
    updateRepo: "Duzc01/Lumafin",
  }),
}));

const update: AppUpdateInfo = {
  version: "dev #7",
  tag: "dev-snapshot",
  channel: "developer",
  assetName: "Lumafin-0.56.0-dev-7-3c77653.apk",
  downloadUrl: "https://example.com/app.apk",
  size: 100,
  runNumber: 7,
};

describe("useAppUpdate", () => {
  beforeEach(() => {
    mockCheckForUpdate.mockReset();
    mockDownloadAndInstallUpdate.mockReset();
    mockSettings = {
      updateProxyEnabled: false,
      updateProxyUrl: "",
    };
  });

  test("starts idle on the build's channel", async () => {
    const { result } = await renderHook(() => useAppUpdate());
    expect(result.current.status).toBe("idle");
    expect(result.current.channel).toBe("developer");
  });

  test("offers an available update after checking", async () => {
    mockCheckForUpdate.mockResolvedValue({ status: "available", update });
    const { result } = await renderHook(() => useAppUpdate());

    await act(async () => {
      await result.current.check();
    });

    expect(result.current.status).toBe("available");
    expect(result.current.update).toEqual(update);
  });

  test("reports up to date and check errors", async () => {
    mockCheckForUpdate.mockResolvedValueOnce({ status: "up-to-date" });
    const { result } = await renderHook(() => useAppUpdate());

    await act(async () => {
      await result.current.check();
    });
    expect(result.current.status).toBe("up-to-date");
    expect(result.current.update).toBeNull();

    mockCheckForUpdate.mockRejectedValueOnce(new Error("network"));
    await act(async () => {
      await result.current.check();
    });
    expect(result.current.status).toBe("error");
    expect(result.current.error).toBe("check");
  });

  test("downloads and returns to the update offer when the installer closes", async () => {
    mockCheckForUpdate.mockResolvedValue({ status: "available", update });
    mockDownloadAndInstallUpdate.mockImplementation(
      async (_update: unknown, onProgress: (fraction: number) => void) => {
        onProgress(0.42);
      },
    );
    const { result } = await renderHook(() => useAppUpdate());
    await act(async () => {
      await result.current.check();
    });

    await act(async () => {
      await result.current.install();
    });

    expect(mockDownloadAndInstallUpdate).toHaveBeenCalledWith(
      update,
      expect.any(Function),
    );
    expect(result.current.status).toBe("available");
    expect(result.current.progress).toBeNull();
  });

  test("keeps the update for retry when download or install fails", async () => {
    mockCheckForUpdate.mockResolvedValue({ status: "available", update });
    mockDownloadAndInstallUpdate.mockRejectedValue(new Error("download"));
    const { result } = await renderHook(() => useAppUpdate());
    await act(async () => {
      await result.current.check();
    });

    await act(async () => {
      await result.current.install();
    });

    expect(result.current.status).toBe("error");
    expect(result.current.error).toBe("install");
    expect(result.current.update).toEqual(update);
  });

  test("passes the normalized proxy URL to check and install when enabled", async () => {
    mockSettings = {
      updateProxyEnabled: true,
      updateProxyUrl: "https://gh-proxy.com",
    };
    mockCheckForUpdate.mockResolvedValue({ status: "available", update });
    mockDownloadAndInstallUpdate.mockResolvedValue(undefined);

    const { result } = await renderHook(() => useAppUpdate());
    expect(result.current.activeProxyUrl).toBe("https://gh-proxy.com/");

    await act(async () => {
      await result.current.check();
    });
    expect(mockCheckForUpdate).toHaveBeenCalledWith(undefined, undefined, {
      proxyUrl: "https://gh-proxy.com/",
    });

    await act(async () => {
      await result.current.install();
    });
    expect(mockDownloadAndInstallUpdate).toHaveBeenCalledWith(
      update,
      expect.any(Function),
      { proxyUrl: "https://gh-proxy.com/" },
    );
  });

  test("reports invalid-proxy when proxy is enabled without a valid URL", async () => {
    mockSettings = {
      updateProxyEnabled: true,
      updateProxyUrl: "invalid",
    };
    const { result } = await renderHook(() => useAppUpdate());

    await act(async () => {
      await result.current.check();
    });

    expect(result.current.status).toBe("error");
    expect(result.current.error).toBe("invalid-proxy");
    expect(mockCheckForUpdate).not.toHaveBeenCalled();
  });

  test("resets a stale available update when proxy settings change", async () => {
    mockCheckForUpdate.mockResolvedValue({ status: "available", update });
    const { result, rerender } = await renderHook(() => useAppUpdate());

    await act(async () => {
      await result.current.check();
    });
    expect(result.current.status).toBe("available");

    mockSettings = {
      updateProxyEnabled: true,
      updateProxyUrl: "https://gh-proxy.com/",
    };
    await rerender({});

    expect(result.current.status).toBe("idle");
    expect(result.current.update).toBeNull();
  });
});
