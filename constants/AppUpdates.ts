/**
 * In-app update policy: where builds look for updates, how a release is
 * compared with the installed build, and the download/install targets.
 */

/**
 * The project links and client badge always use this repository. For updates,
 * a build can override it with EXPO_PUBLIC_UPDATE_REPO (set by CI).
 */
export const LUMAFIN_REPOSITORY = "Duzc01/Lumafin";

/** Rolling prerelease tag the developer snapshot workflow keeps updated. */
export const DEVELOPER_RELEASE_TAG = "dev-snapshot";

/** Rolling prerelease tag the Android TV developer snapshot workflow updates. */
export const DEVELOPER_TV_RELEASE_TAG = "dev-tv-snapshot";

export type UpdateChannel = "stable" | "developer";

/** Build-channel values written into extra.build by app.config.ts. */
export const UPDATE_CHANNEL = {
  Stable: "stable",
  Developer: "developer",
} as const satisfies Record<string, UpdateChannel>;

export const GITHUB_API_BASE = "https://api.github.com";
export const GITHUB_API_VERSION = "2022-11-28";
/** A check must not hang a settings row on a dead network. */
export const UPDATE_CHECK_TIMEOUT_MS = 15_000;

/** Cache file a downloaded APK takes before the installer opens. */
export const UPDATE_APK_FILE_NAME = "lumafin-update.apk";

export const ANDROID_APK_MIME_TYPE = "application/vnd.android.package-archive";
/** Intent.ACTION_VIEW */
export const ANDROID_ACTION_VIEW = "android.intent.action.VIEW";
/** Intent.FLAG_GRANT_READ_URI_PERMISSION, so the installer may read the APK. */
export const ANDROID_FLAG_GRANT_READ_URI_PERMISSION = 1;
