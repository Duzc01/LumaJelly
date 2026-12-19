import { stubReactNative } from "@/test-utils/reactNative";
import { downloadThroughHttpProxy } from "./appUpdateHttpProxy";
import { downloadAndInstallUpdate } from "./appUpdateInstall";
import type { AppUpdateInfo } from "./appUpdates";

const mockDownloadFileAsync = jest.fn();
const mockStartActivityAsync = jest.fn();
const mockDelete = jest.fn();
const mockDownloadThroughHttpProxy = jest.mocked(downloadThroughHttpProxy);
let mockContentUri: string | undefined = "content://com.example.apk";

class mockFakeFile {
  exists = true;
  delete = mockDelete;
  name = "lumafin-update.apk";
  size = 100;

  get contentUri() {
    return mockContentUri;
  }
  static async downloadFileAsync(...args: unknown[]) {
    return mockDownloadFileAsync(...args);
  }
}

jest.mock("expo-file-system", () => ({
  get File() {
    return mockFakeFile;
  },
  Paths: { cache: "file:///cache" },
}));
jest.mock("expo-intent-launcher", () => ({
  startActivityAsync: (...args: unknown[]) => mockStartActivityAsync(...args),
}));
jest.mock("./appUpdateHttpProxy", () => ({
  downloadThroughHttpProxy: jest.fn(),
}));

const update: AppUpdateInfo = {
  version: "dev #7",
  tag: "dev-snapshot",
  channel: "developer",
  assetName: "Lumafin-0.56.0-dev-7-3c77653.apk",
  downloadUrl: "https://example.com/app.apk",
  assetApiUrl:
    "https://api.github.com/repos/Duzc01/Lumafin/releases/assets/123",
  size: 100,
  runNumber: 7,
};

describe("downloadAndInstallUpdate", () => {
  beforeEach(() => {
    stubReactNative({ OS: "android" });
    mockContentUri = "content://com.example.apk";
    mockDelete.mockClear();
    mockDownloadThroughHttpProxy.mockReset().mockResolvedValue(undefined);
    mockDownloadFileAsync
      .mockReset()
      .mockResolvedValue({ contentUri: mockContentUri, size: update.size });
    mockStartActivityAsync.mockReset().mockResolvedValue({ resultCode: -1 });
  });

  test("downloads the APK and opens the system installer", async () => {
    const onProgress = jest.fn();

    await downloadAndInstallUpdate(update, onProgress);

    expect(mockDownloadFileAsync).toHaveBeenCalledWith(
      "https://example.com/app.apk",
      expect.anything(),
      expect.objectContaining({
        idempotent: true,
        onProgress: expect.any(Function),
      }),
    );
    const options = mockDownloadFileAsync.mock.calls[0]?.[2] as {
      onProgress: (progress: {
        bytesWritten: number;
        totalBytes: number;
      }) => void;
    };
    options.onProgress({ bytesWritten: 50, totalBytes: 100 });
    options.onProgress({ bytesWritten: 50, totalBytes: -1 });
    expect(onProgress).toHaveBeenNthCalledWith(1, 0.5);
    expect(onProgress).toHaveBeenNthCalledWith(2, null);

    expect(mockStartActivityAsync).toHaveBeenCalledWith(
      "android.intent.action.VIEW",
      {
        data: "content://com.example.apk",
        type: "application/vnd.android.package-archive",
        flags: 1,
      },
    );
  });

  test("fails when the downloaded file has no content URI", async () => {
    mockContentUri = undefined;
    mockDownloadFileAsync.mockResolvedValue({
      contentUri: undefined,
      size: update.size,
    });
    await expect(downloadAndInstallUpdate(update)).rejects.toThrow(
      /content URI/,
    );
    expect(mockStartActivityAsync).not.toHaveBeenCalled();
  });

  test("does not attempt APK installation on iOS", async () => {
    stubReactNative({ OS: "ios" });
    await expect(downloadAndInstallUpdate(update)).rejects.toThrow(/Android/);
    expect(mockDownloadFileAsync).not.toHaveBeenCalled();
  });

  test("rewrites the download URL through the provided proxy", async () => {
    await downloadAndInstallUpdate(update, undefined, {
      proxyUrl: "https://gh-proxy.com",
    });

    expect(mockDownloadFileAsync).toHaveBeenCalledWith(
      "https://gh-proxy.com/https://example.com/app.apk",
      expect.anything(),
      expect.objectContaining({ idempotent: true }),
    );
    expect(mockDownloadFileAsync).toHaveBeenCalledTimes(1);
  });

  test("downloads and retries through the configured LAN HTTP proxy", async () => {
    const onProgress = jest.fn();
    mockDownloadThroughHttpProxy
      .mockRejectedValueOnce(new Error("timeout"))
      .mockImplementationOnce(
        async (_url, _proxy, _name, _headers, progress) => {
          progress?.({ bytesWritten: 50, totalBytes: 100 });
        },
      );

    await downloadAndInstallUpdate(update, onProgress, {
      proxyUrl: "http://192.168.31.151:7890",
    });

    const proxy = { host: "192.168.31.151", port: 7890 };
    expect(mockDownloadThroughHttpProxy).toHaveBeenNthCalledWith(
      1,
      update.downloadUrl,
      proxy,
      "lumafin-update.apk",
      undefined,
      expect.any(Function),
    );
    expect(mockDownloadThroughHttpProxy).toHaveBeenNthCalledWith(
      2,
      update.assetApiUrl,
      proxy,
      "lumafin-update.apk",
      { Accept: "application/octet-stream" },
      expect.any(Function),
    );
    expect(onProgress.mock.calls).toEqual([[null], [0.5]]);
    expect(mockDownloadFileAsync).not.toHaveBeenCalled();
    expect(mockStartActivityAsync).toHaveBeenCalledTimes(1);
  });

  test("retries the binary asset API through the same proxy when the APK link fails", async () => {
    const onProgress = jest.fn();
    mockDownloadFileAsync.mockRejectedValueOnce(new Error("timeout"));

    await downloadAndInstallUpdate(update, onProgress, {
      proxyUrl: "https://proxy.example.com/fetch?url={url}",
    });

    expect(mockDownloadFileAsync).toHaveBeenNthCalledWith(
      1,
      "https://proxy.example.com/fetch?url=https%3A%2F%2Fexample.com%2Fapp.apk",
      expect.anything(),
      expect.objectContaining({ idempotent: true }),
    );
    expect(mockDownloadFileAsync).toHaveBeenNthCalledWith(
      2,
      "https://proxy.example.com/fetch?url=https%3A%2F%2Fapi.github.com%2Frepos%2FDuzc01%2FLumafin%2Freleases%2Fassets%2F123",
      expect.anything(),
      expect.objectContaining({
        idempotent: true,
        headers: { Accept: "application/octet-stream" },
      }),
    );
    expect(mockDownloadFileAsync).toHaveBeenCalledTimes(2);
    expect(mockDelete).toHaveBeenCalledTimes(1);
    expect(onProgress).toHaveBeenCalledWith(null);
    expect(mockStartActivityAsync).toHaveBeenCalledTimes(1);
  });

  test("does not hand an incomplete download or a proxy error page to Android", async () => {
    mockDownloadFileAsync.mockResolvedValue({
      contentUri: mockContentUri,
      size: 24,
    });

    await expect(
      downloadAndInstallUpdate(update, undefined, {
        proxyUrl: "https://gh-proxy.com/",
      }),
    ).rejects.toThrow(/APK size/);

    expect(mockDownloadFileAsync).toHaveBeenCalledTimes(2);
    expect(mockDelete).toHaveBeenCalledTimes(2);
    expect(mockStartActivityAsync).not.toHaveBeenCalled();
  });

  test("does not retry the download when Android rejects the installer launch", async () => {
    mockStartActivityAsync.mockRejectedValueOnce(new Error("installer"));

    await expect(
      downloadAndInstallUpdate(update, undefined, {
        proxyUrl: "https://gh-proxy.com/",
      }),
    ).rejects.toThrow("installer");

    expect(mockDownloadFileAsync).toHaveBeenCalledTimes(1);
  });
});
