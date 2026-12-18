// Registers the tsx require hook so the TypeScript config plugins referenced
// from app.json ("./plugins/*.ts") can be loaded by Node during config evaluation.
import "tsx/cjs";
import { execFileSync } from "node:child_process";
import type { ConfigContext, ExpoConfig } from "expo/config";

// Build metadata, injected into `extra.build` and read at runtime via
// expo-constants (see utils/version.ts). Sources in priority order:
// EAS cloud build → GitHub Actions → explicit EXPO_PUBLIC_* → local git → null.
const git = (args: string[]): string | null => {
  try {
    return execFileSync("git", args, { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return null;
  }
};

const buildMeta = {
  commit:
    (
      process.env.EAS_BUILD_GIT_COMMIT_HASH ||
      process.env.GITHUB_SHA ||
      process.env.EXPO_PUBLIC_GIT_COMMIT ||
      git(["rev-parse", "HEAD"]) ||
      ""
    ).slice(0, 7) || null,
  branch:
    process.env.EAS_BUILD_GIT_BRANCH ||
    process.env.GITHUB_HEAD_REF ||
    process.env.GITHUB_REF_NAME ||
    process.env.EXPO_PUBLIC_GIT_BRANCH ||
    git(["rev-parse", "--abbrev-ref", "HEAD"]) ||
    null,
  profile:
    process.env.EAS_BUILD_PROFILE ||
    process.env.EXPO_PUBLIC_BUILD_PROFILE ||
    null,
  // GitHub Actions run number (#2098) — lets anyone map a sideloaded CI build back
  // to its Actions run (artifacts + logs) without Expo access. Null outside CI.
  runNumber:
    process.env.GITHUB_RUN_NUMBER ||
    process.env.EXPO_PUBLIC_GIT_RUN_NUMBER ||
    null,
  // The in-app updater reads these: CI snapshot builds opt into the developer
  // channel (rolling dev-snapshot prerelease) and record which repository to
  // ask; official builds leave them unset and get the stable channel.
  updateChannel: process.env.EXPO_PUBLIC_UPDATE_CHANNEL || null,
  updateRepo: process.env.EXPO_PUBLIC_UPDATE_REPO || null,
  builtAt: new Date().toISOString(),
};

export default ({ config }: ConfigContext): ExpoConfig => {
  if (process.env.EXPO_TV !== "1") {
    config.plugins?.push("expo-background-task");

    // F007D354 is Jellyfin's own Cast receiver: unlike the default Google
    // receiver it authenticates against the server and reports playback, so a
    // cast shows up in the dashboard and in the user's watch history. The
    // native module configures the Cast SDK itself; the plugin only writes
    // what the module reads at launch.
    config.plugins?.push([
      "./plugins/withCast.ts",
      { receiverAppId: "F007D354" },
    ]);

    config.plugins?.push([
      "expo-camera",
      {
        cameraPermission: `Allow ${config.name} to access the camera to scan QR codes for TV login.`,
      },
    ]);
  } else {
    // Android 14+ TV omits OS starting windows, so expo-splash-screen's
    // pre-draw gate freezes the launcher while Hermes boots. Paint a branded
    // windowBackground immediately and hand off to TVLaunchCover in JS.
    config.plugins?.push("./plugins/withAndroidTVLaunchBackground.ts");
  }

  if (process.env.GOOGLE_SERVICES_JSON) {
    config.android = {
      ...config.android,
      googleServicesFile: process.env.GOOGLE_SERVICES_JSON,
    };
  }

  config.extra = { ...config.extra, build: buildMeta };

  // A repack (scripts/ci) passes the build number of the IPA it starts from:
  // repack-app writes the config's, or "1", into the app and its extensions,
  // and an EAS build's number would be lost.
  if (process.env.REPACK_IOS_BUILD_NUMBER) {
    config.ios = {
      ...config.ios,
      buildNumber: process.env.REPACK_IOS_BUILD_NUMBER,
    };
  }

  return config as ExpoConfig;
};
