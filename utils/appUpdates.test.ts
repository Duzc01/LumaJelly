import axios from "axios";
import { fetchReleaseThroughHttpProxy } from "./appUpdateHttpProxy";
import {
  checkForUpdate,
  isSameCommit,
  isStableVersionNewer,
  parseDeveloperRunNumber,
  parseReleaseBodyCommit,
  parseReleaseBodyRunNumber,
  pickAndroidPhoneAsset,
  pickAndroidTvAsset,
  resolveUpdateSource,
  resolveUpdateTarget,
  selectUpdate,
} from "./appUpdates";

jest.mock("axios");
jest.mock("./appUpdateHttpProxy", () => ({
  fetchReleaseThroughHttpProxy: jest.fn(),
}));

const mockedGet = jest.mocked(axios.get);
const mockFetchReleaseThroughHttpProxy = jest.mocked(
  fetchReleaseThroughHttpProxy,
);
const installed = {
  version: "0.56.0",
  runNumber: "6",
  builtAt: "2026-12-17T04:00:00.000Z",
};
const apk = (name: string) => ({
  name,
  browser_download_url: `https://example.com/${name}`,
  size: 100,
  updated_at: "2026-12-17T05:00:00.000Z",
});

describe("resolveUpdateSource", () => {
  test("developer builds ask the dev-snapshot release on the build repo", () => {
    expect(
      resolveUpdateSource({
        updateChannel: "developer",
        updateRepo: "example/Lumafin",
      }),
    ).toEqual({ channel: "developer", repo: "example/Lumafin" });
  });

  test("builds without a channel follow the stable release of the fallback repo", () => {
    expect(
      resolveUpdateSource({ updateChannel: null, updateRepo: null }),
    ).toEqual({ channel: "stable", repo: "Duzc01/Lumafin" });
  });
});

describe("isStableVersionNewer", () => {
  test("compares semantic versions, with or without a v prefix", () => {
    expect(isStableVersionNewer("v0.57.0", "0.56.0")).toBe(true);
    expect(isStableVersionNewer("0.56.1", "0.56.0")).toBe(true);
    expect(isStableVersionNewer("v0.56.0", "0.56.0")).toBe(false);
    expect(isStableVersionNewer("v0.55.9", "0.56.0")).toBe(false);
  });
});

describe("parseDeveloperRunNumber", () => {
  test("reads the Actions run number from the snapshot asset name", () => {
    expect(parseDeveloperRunNumber("Lumafin-0.56.0-dev-7-3c77653.apk")).toBe(7);
    expect(parseDeveloperRunNumber("LumaJelly-0.56.0-dev-12.apk")).toBe(12);
    expect(parseDeveloperRunNumber("Lumafin-0.56.0.apk")).toBeNull();
  });
});

describe("parseReleaseBodyRunNumber", () => {
  test("reads the Actions run number from release notes", () => {
    expect(
      parseReleaseBodyRunNumber(
        "Developer snapshot from `abc1234` on `develop` (run [#42](https://github.com/Duzc01/Lumafin/actions/runs/999)).",
      ),
    ).toBe(42);
    expect(parseReleaseBodyRunNumber("No run number here")).toBeNull();
    expect(parseReleaseBodyRunNumber(undefined)).toBeNull();
  });
});

describe("parseReleaseBodyCommit", () => {
  test("reads the git commit SHA from release notes and compares prefixes", () => {
    const commit = parseReleaseBodyCommit(
      "Developer Android TV snapshot from `4f4c297c451db09ff43b66fcc0ca2027961c6b41` on `develop` (run [#21](https://github.com/Duzc01/Lumafin/actions/runs/1)).",
    );
    expect(commit).toBe("4f4c297c451db09ff43b66fcc0ca2027961c6b41");
    expect(isSameCommit(commit, "4f4c297")).toBe(true);
    expect(isSameCommit(commit, "fef9218")).toBe(false);
    expect(isSameCommit("4f4c29", "4f4c297")).toBe(false);
    expect(parseReleaseBodyCommit("No commit here")).toBeNull();
  });
});

describe("resolveUpdateTarget", () => {
  test("pins TV and phone developer channels from build updateTag regardless of Platform.isTV", () => {
    expect(
      resolveUpdateTarget({ updateTag: "dev-tv-snapshot" }, false),
    ).toEqual({
      isTV: true,
      developerTag: "dev-tv-snapshot",
    });
    expect(resolveUpdateTarget({ updateTag: "dev-snapshot" }, true)).toEqual({
      isTV: false,
      developerTag: "dev-snapshot",
    });
    expect(resolveUpdateTarget({ updateTag: null }, true)).toEqual({
      isTV: true,
      developerTag: "dev-tv-snapshot",
    });
  });
});

describe("pickAndroidPhoneAsset", () => {
  test("never offers the TV APK when a phone APK exists", () => {
    const picked = pickAndroidPhoneAsset([
      apk("streamyfin-android-tv-apk.apk"),
      apk("streamyfin-android-phone-apk.apk"),
    ]);
    expect(picked?.name).toBe("streamyfin-android-phone-apk.apk");
    expect(pickAndroidPhoneAsset([apk("Lumafin-tv-0.56.0.apk")])).toBeNull();
  });

  test("takes the only snapshot APK and skips non-APK assets", () => {
    const picked = pickAndroidPhoneAsset([
      { name: "checksums.txt", browser_download_url: "https://example.com/x" },
      apk("Lumafin-0.56.0-dev-7-3c77653.apk"),
    ]);
    expect(picked?.name).toBe("Lumafin-0.56.0-dev-7-3c77653.apk");
  });

  test("returns null when the release has no APK", () => {
    expect(
      pickAndroidPhoneAsset([{ name: "notes.md", browser_download_url: "x" }]),
    ).toBeNull();
    expect(pickAndroidPhoneAsset(undefined)).toBeNull();
  });
});

describe("pickAndroidTvAsset", () => {
  test("picks only the TV APK and never falls back to a phone APK", () => {
    const picked = pickAndroidTvAsset([
      apk("streamyfin-android-phone-apk.apk"),
      apk("Lumafin-tv-0.56.0.apk"),
    ]);
    expect(picked?.name).toBe("Lumafin-tv-0.56.0.apk");
    expect(pickAndroidTvAsset([apk("Lumafin-0.56.0.apk")])).toBeNull();
  });
});

describe("selectUpdate", () => {
  const release = {
    tag_name: "v0.57.0",
    prerelease: false,
    draft: false,
    assets: [apk("streamyfin-android-phone-apk.apk")],
  };

  test("offers a newer stable release", () => {
    expect(selectUpdate(release, installed, "stable")).toMatchObject({
      version: "0.57.0",
      tag: "v0.57.0",
      assetName: "streamyfin-android-phone-apk.apk",
      runNumber: null,
    });
  });

  test("treats the installed version as up to date", () => {
    expect(
      selectUpdate({ ...release, tag_name: "v0.56.0" }, installed, "stable"),
    ).toBeNull();
  });

  test("ignores prereleases on the stable channel", () => {
    expect(
      selectUpdate({ ...release, prerelease: true }, installed, "stable"),
    ).toBeNull();
  });

  test("offers a developer snapshot with a higher run number", () => {
    const devRelease = {
      tag_name: "dev-snapshot",
      prerelease: true,
      assets: [apk("Lumafin-0.56.0-dev-7-3c77653.apk")],
    };
    expect(selectUpdate(devRelease, installed, "developer")).toMatchObject({
      version: "dev #7",
      runNumber: 7,
      channel: "developer",
    });
    expect(
      selectUpdate(
        { ...devRelease, assets: [apk("Lumafin-0.56.0-dev-6-1111111.apk")] },
        installed,
        "developer",
      ),
    ).toBeNull();
    const namedRelease = {
      tag_name: "dev-snapshot",
      prerelease: true,
      body: "Developer snapshot from `3c77653` on `develop` (run [#8](https://github.com/Duzc01/Lumafin/actions/runs/1)).",
      assets: [apk("Lumafin-0.56.0.apk")],
    };
    expect(selectUpdate(namedRelease, installed, "developer")).toMatchObject({
      version: "dev #8",
      runNumber: 8,
      assetName: "Lumafin-0.56.0.apk",
    });
    expect(
      selectUpdate(
        {
          ...namedRelease,
          body: "Developer snapshot from `1111111` on `develop` (run [#6](https://github.com/Duzc01/Lumafin/actions/runs/1)).",
        },
        installed,
        "developer",
      ),
    ).toBeNull();
  });

  test("falls back to asset time when no run number is stamped", () => {
    const devRelease = {
      tag_name: "dev-snapshot",
      prerelease: true,
      assets: [apk("custom.apk")],
    };
    expect(selectUpdate(devRelease, installed, "developer")).not.toBeNull();
    expect(
      selectUpdate(
        {
          ...devRelease,
          assets: [
            { ...apk("custom.apk"), updated_at: "2026-12-17T03:00:00.000Z" },
          ],
        },
        installed,
        "developer",
      ),
    ).toBeNull();
    expect(
      selectUpdate(
        devRelease,
        { ...installed, runNumber: null, builtAt: null },
        "developer",
      ),
    ).toBeNull();
  });

  test("treats the same commit as up to date even when timestamps differ or run number is missing", () => {
    const tvRelease = {
      tag_name: "dev-tv-snapshot",
      prerelease: true,
      body: "Developer Android TV snapshot from `4f4c297c451db09ff43b66fcc0ca2027961c6b41` on `develop`.",
      assets: [apk("Lumafin-tv-0.56.0.apk")],
    };
    expect(
      selectUpdate(
        tvRelease,
        {
          version: "0.56.0",
          commit: "4f4c297",
          runNumber: null,
          builtAt: "2026-12-17T04:00:00.000Z",
        },
        "developer",
        true,
      ),
    ).toBeNull();
    expect(
      selectUpdate(
        tvRelease,
        {
          version: "0.56.0",
          commit: "fef9218",
          runNumber: null,
          builtAt: "2026-12-17T04:00:00.000Z",
        },
        "developer",
        true,
      ),
    ).toMatchObject({
      version: "dev 4f4c297",
      assetName: "Lumafin-tv-0.56.0.apk",
    });
  });
});

describe("checkForUpdate", () => {
  afterEach(() => {
    mockedGet.mockReset();
    mockFetchReleaseThroughHttpProxy.mockReset();
  });

  test("checks for TV updates through the configured LAN HTTP proxy", async () => {
    mockFetchReleaseThroughHttpProxy.mockResolvedValue({
      tag_name: "dev-tv-snapshot",
      prerelease: true,
      body: "Developer Android TV snapshot from `3c77653` (run [#9](https://github.com/Duzc01/Lumafin/actions/runs/2)).",
      assets: [apk("Lumafin-tv-0.56.0.apk")],
    });

    const result = await checkForUpdate(
      {
        ...installed,
        updateChannel: "developer",
        updateRepo: "Duzc01/Lumafin",
      },
      true,
      { proxyUrl: "http://192.168.31.151:7890" },
    );

    expect(mockFetchReleaseThroughHttpProxy).toHaveBeenCalledWith(
      "https://api.github.com/repos/Duzc01/Lumafin/releases/tags/dev-tv-snapshot",
      { host: "192.168.31.151", port: 7890 },
      expect.objectContaining({ Accept: "application/vnd.github+json" }),
      15_000,
    );
    expect(mockedGet).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      status: "available",
      update: { assetName: "Lumafin-tv-0.56.0.apk", version: "dev #9" },
    });
  });

  test("reports a failure to reach the LAN proxy without checking directly", async () => {
    mockFetchReleaseThroughHttpProxy.mockRejectedValue(new Error("timeout"));

    await expect(
      checkForUpdate(
        { ...installed, updateChannel: "developer", updateRepo: null },
        true,
        { proxyUrl: "http://192.168.31.151:7890" },
      ),
    ).rejects.toThrow("timeout");
    expect(mockedGet).not.toHaveBeenCalled();
  });

  test("developer builds query the dev-snapshot tag release", async () => {
    mockedGet.mockResolvedValue({
      data: {
        tag_name: "dev-snapshot",
        prerelease: true,
        assets: [apk("Lumafin-0.56.0-dev-7-3c77653.apk")],
      },
    } as never);

    const result = await checkForUpdate({
      ...installed,
      updateChannel: "developer",
      updateRepo: "Duzc01/Lumafin",
    });

    expect(mockedGet).toHaveBeenCalledWith(
      "https://api.github.com/repos/Duzc01/Lumafin/releases/tags/dev-snapshot",
      expect.objectContaining({
        timeout: 15_000,
        headers: expect.objectContaining({
          Accept: "application/vnd.github+json",
        }),
      }),
    );
    expect(result).toMatchObject({
      status: "available",
      update: { version: "dev #7" },
    });
  });

  test("stable builds query the latest non-prerelease release", async () => {
    mockedGet.mockResolvedValue({
      data: {
        tag_name: "v0.57.0",
        prerelease: false,
        assets: [apk("streamyfin-android-phone-apk.apk")],
      },
    } as never);

    const result = await checkForUpdate({
      ...installed,
      updateChannel: null,
      updateRepo: null,
    });

    expect(mockedGet).toHaveBeenCalledWith(
      "https://api.github.com/repos/Duzc01/Lumafin/releases/latest",
      expect.anything(),
    );
    expect(result).toMatchObject({
      status: "available",
      update: { version: "0.57.0" },
    });
  });

  test("Android TV developer builds query dev-tv-snapshot and pick TV APKs", async () => {
    mockedGet.mockResolvedValue({
      data: {
        tag_name: "dev-tv-snapshot",
        prerelease: true,
        body: "Developer Android TV snapshot from `3c77653` on `develop` (run [#9](https://github.com/Duzc01/Lumafin/actions/runs/2), ABIs: `arm64-v8a`).",
        assets: [apk("Lumafin-tv-0.56.0.apk")],
      },
    } as never);

    const result = await checkForUpdate(
      {
        ...installed,
        updateChannel: "developer",
        updateRepo: "Duzc01/Lumafin",
      },
      true,
    );

    expect(mockedGet).toHaveBeenCalledWith(
      "https://api.github.com/repos/Duzc01/Lumafin/releases/tags/dev-tv-snapshot",
      expect.anything(),
    );
    expect(result).toMatchObject({
      status: "available",
      update: {
        version: "dev #9",
        assetName: "Lumafin-tv-0.56.0.apk",
      },
    });
  });

  test("uses pinned updateTag on TV builds even if Platform.isTV reports false", async () => {
    mockedGet.mockResolvedValue({
      data: {
        tag_name: "dev-tv-snapshot",
        prerelease: true,
        body: "Developer Android TV snapshot from `4f4c297c451db09ff43b66fcc0ca2027961c6b41` on `develop` (run [#21](https://github.com/Duzc01/Lumafin/actions/runs/2), ABIs: `arm64-v8a`).",
        assets: [apk("Lumafin-tv-0.56.0.apk")],
      },
    } as never);

    const result = await checkForUpdate(
      {
        version: "0.56.0",
        commit: "4f4c297",
        runNumber: "21",
        builtAt: "2026-12-17T04:00:00.000Z",
        updateChannel: "developer",
        updateRepo: "Duzc01/Lumafin",
        updateTag: "dev-tv-snapshot",
      },
      false,
    );

    expect(mockedGet).toHaveBeenCalledWith(
      "https://api.github.com/repos/Duzc01/Lumafin/releases/tags/dev-tv-snapshot",
      expect.anything(),
    );
    expect(result).toEqual({ status: "up-to-date" });
  });

  test("checks releases through a proxy and keeps the original APK endpoints", async () => {
    mockedGet.mockResolvedValue({
      data: {
        tag_name: "dev-tv-snapshot",
        prerelease: true,
        body: "Developer Android TV snapshot from `3c77653` on `develop` (run [#9](https://github.com/Duzc01/Lumafin/actions/runs/2)).",
        assets: [
          {
            name: "Lumafin-tv-0.56.0.apk",
            browser_download_url:
              "https://github.com/Duzc01/Lumafin/releases/download/dev-tv-snapshot/Lumafin-tv-0.56.0.apk",
            url: "https://api.github.com/repos/Duzc01/Lumafin/releases/assets/123",
            size: 100,
          },
        ],
      },
    } as never);

    const result = await checkForUpdate(
      {
        ...installed,
        updateChannel: "developer",
        updateRepo: "Duzc01/Lumafin",
      },
      true,
      { proxyUrl: "https://proxy.example.com/fetch?url={url}" },
    );

    expect(mockedGet).toHaveBeenCalledWith(
      "https://proxy.example.com/fetch?url=https%3A%2F%2Fapi.github.com%2Frepos%2FDuzc01%2FLumafin%2Freleases%2Ftags%2Fdev-tv-snapshot",
      expect.anything(),
    );
    expect(result).toMatchObject({
      status: "available",
      update: {
        downloadUrl:
          "https://github.com/Duzc01/Lumafin/releases/download/dev-tv-snapshot/Lumafin-tv-0.56.0.apk",
        assetApiUrl:
          "https://api.github.com/repos/Duzc01/Lumafin/releases/assets/123",
      },
    });
  });

  test("falls back to the direct GitHub API when a download-only proxy rejects metadata", async () => {
    mockedGet
      .mockRejectedValueOnce({ response: { status: 403 } })
      .mockResolvedValueOnce({
        data: {
          tag_name: "dev-tv-snapshot",
          prerelease: true,
          body: "Developer Android TV snapshot from `3c77653` on `develop` (run [#9](https://github.com/Duzc01/Lumafin/actions/runs/2)).",
          assets: [
            {
              name: "Lumafin-tv-0.56.0.apk",
              browser_download_url:
                "https://github.com/Duzc01/Lumafin/releases/download/dev-tv-snapshot/Lumafin-tv-0.56.0.apk",
              size: 100,
            },
          ],
        },
      } as never);

    const result = await checkForUpdate(
      {
        ...installed,
        updateChannel: "developer",
        updateRepo: "Duzc01/Lumafin",
      },
      true,
      { proxyUrl: "https://ghfast.top/" },
    );

    expect(mockedGet).toHaveBeenNthCalledWith(
      1,
      "https://ghfast.top/https://api.github.com/repos/Duzc01/Lumafin/releases/tags/dev-tv-snapshot",
      expect.anything(),
    );
    expect(mockedGet).toHaveBeenNthCalledWith(
      2,
      "https://api.github.com/repos/Duzc01/Lumafin/releases/tags/dev-tv-snapshot",
      expect.anything(),
    );
    expect(result).toMatchObject({
      status: "available",
      update: {
        downloadUrl:
          "https://github.com/Duzc01/Lumafin/releases/download/dev-tv-snapshot/Lumafin-tv-0.56.0.apk",
      },
    });
  });

  test("does not silently bypass the proxy on transport errors", async () => {
    mockedGet.mockRejectedValueOnce(new Error("ECONNREFUSED"));

    await expect(
      checkForUpdate(
        {
          ...installed,
          updateChannel: "developer",
          updateRepo: "Duzc01/Lumafin",
        },
        true,
        { proxyUrl: "https://proxy.offline.example/" },
      ),
    ).rejects.toThrow("ECONNREFUSED");
    expect(mockedGet).toHaveBeenCalledTimes(1);
  });
});
