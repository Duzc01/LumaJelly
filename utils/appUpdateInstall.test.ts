import { stubReactNative } from "@/test-utils/reactNative";
import { downloadAndInstallUpdate } from "./appUpdateInstall";
import type { AppUpdateInfo } from "./appUpdates";

const mockDownloadFileAsync = jest.fn();
const mockStartActivityAsync = jest.fn();
let mockContentUri: string | undefined = "content://com.example.apk";

class mockFakeFile {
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

const update: AppUpdateInfo = {
  version: "dev #7",
  tag: "dev-snapshot",
  channel: "developer",
  assetName: "Lumafin-0.56.0-dev-7-3c77653.apk",
  downloadUrl: "https://example.com/app.apk",
  size: 100,
  runNumber: 7,
};

describe("downloadAndInstallUpdate", () => {
  beforeEach(() => {
    stubReactNative({ OS: "android" });
    mockContentUri = "content://com.example.apk";
    mockDownloadFileAsync
      .mockReset()
      .mockResolvedValue({ contentUri: mockContentUri });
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
    mockDownloadFileAsync.mockResolvedValue({ contentUri: undefined });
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
  });
});
