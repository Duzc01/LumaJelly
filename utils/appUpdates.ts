import axios from "axios";
import { Platform } from "react-native";
import {
  DEVELOPER_RELEASE_TAG,
  DEVELOPER_TV_RELEASE_TAG,
  GITHUB_API_BASE,
  GITHUB_API_VERSION,
  LUMAFIN_REPOSITORY,
  UPDATE_CHANNEL,
  UPDATE_CHECK_TIMEOUT_MS,
  type UpdateChannel,
} from "@/constants/AppUpdates";
import { getVersionInfo, type VersionInfo } from "./version";

export interface ReleaseAsset {
  name: string;
  browser_download_url: string;
  size?: number;
  updated_at?: string;
}

export interface GitHubRelease {
  tag_name: string;
  name?: string | null;
  body?: string | null;
  prerelease?: boolean;
  draft?: boolean;
  published_at?: string | null;
  assets?: ReleaseAsset[];
}

export interface InstalledBuild {
  version: string | null;
  runNumber: string | null;
  builtAt: string | null;
}

export interface AppUpdateInfo {
  /** Human label for the Settings row, e.g. "0.57.0" or "dev #7". */
  version: string;
  tag: string;
  channel: UpdateChannel;
  assetName: string;
  downloadUrl: string;
  size: number | null;
  /** Developer snapshots only: the Actions run number stamped in the asset. */
  runNumber: number | null;
}

export type UpdateCheckResult =
  | { status: "available"; update: AppUpdateInfo }
  | { status: "up-to-date" };

export interface UpdateSource {
  channel: UpdateChannel;
  repo: string;
}

type UpdateMeta = Pick<
  VersionInfo,
  "version" | "runNumber" | "builtAt" | "updateChannel" | "updateRepo"
>;

/** Which release train this build follows and which repository it asks. */
export function resolveUpdateSource(
  info: Pick<UpdateMeta, "updateChannel" | "updateRepo">,
): UpdateSource {
  return {
    channel:
      info.updateChannel === UPDATE_CHANNEL.Developer
        ? UPDATE_CHANNEL.Developer
        : UPDATE_CHANNEL.Stable,
    repo: info.updateRepo ?? LUMAFIN_REPOSITORY,
  };
}

/** Parses "v0.57.0", "0.57.0" to [0, 57, 0]; prerelease suffixes are ignored. */
export function parseStableVersion(
  tag: string | null | undefined,
): [number, number, number] | null {
  const match = (tag ?? "")
    .trim()
    .replace(/^v/i, "")
    .match(/^(\d+)\.(\d+)\.(\d+)/);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

export function isStableVersionNewer(
  remoteTag: string,
  installedVersion: string | null | undefined,
): boolean {
  const remote = parseStableVersion(remoteTag);
  const installed = parseStableVersion(installedVersion);
  if (remote && installed) {
    for (let index = 0; index < 3; index++) {
      if (remote[index] !== installed[index])
        return remote[index] > installed[index];
    }
    return false;
  }
  const normalize = (value: string | null | undefined) =>
    (value ?? "").trim().replace(/^v/i, "");
  return normalize(remoteTag) !== normalize(installedVersion);
}

/**
 * Reads the Actions run number the workflow stamps into snapshot asset names,
 * e.g. "Lumafin-0.56.0-dev-7-3c77653.apk" -> 7.
 */
export function parseDeveloperRunNumber(assetName: string): number | null {
  const match = assetName.match(/-dev-(\d+)(?:-|\.apk$)/i);
  return match ? Number(match[1]) : null;
}

export function parseReleaseBodyRunNumber(
  body: string | null | undefined,
): number | null {
  const match = (body ?? "").match(/\brun\s+\[?#(\d+)/i);
  return match ? Number(match[1]) : null;
}

/**
 * Picks the phone APK from a release. Releases may also carry a TV APK, which
 * must never be offered to phone installs.
 */
export function pickAndroidPhoneAsset(
  assets: ReleaseAsset[] | undefined,
): ReleaseAsset | null {
  const apks = (assets ?? []).filter((asset) =>
    asset.name.toLowerCase().endsWith(".apk"),
  );
  if (apks.length === 0) return null;
  const phones = apks.filter(
    (asset) => !/(^|[-_.])tv([-_.]|$)/i.test(asset.name),
  );
  const phoneNamed = phones.find((asset) => /phone/i.test(asset.name));
  return phoneNamed ?? phones[0] ?? apks[0] ?? null;
}

/**
 * Picks the Android TV APK from a release. Phone-only releases return null so
 * TV builds never install a phone package by mistake.
 */
export function pickAndroidTvAsset(
  assets: ReleaseAsset[] | undefined,
): ReleaseAsset | null {
  const apks = (assets ?? []).filter((asset) =>
    asset.name.toLowerCase().endsWith(".apk"),
  );
  if (apks.length === 0) return null;
  const tvAssets = apks.filter((asset) =>
    /(^|[-_.])tv([-_.]|$)/i.test(asset.name),
  );
  return tvAssets[0] ?? null;
}

export function resolveDeveloperReleaseTag(isTV = Platform.isTV): string {
  return isTV ? DEVELOPER_TV_RELEASE_TAG : DEVELOPER_RELEASE_TAG;
}

/** Decides whether a fetched release is a newer install than this build. */
export function selectUpdate(
  release: GitHubRelease,
  installed: InstalledBuild,
  channel: UpdateChannel,
  isTV = Platform.isTV,
): AppUpdateInfo | null {
  const asset = isTV
    ? pickAndroidTvAsset(release.assets)
    : pickAndroidPhoneAsset(release.assets);
  if (!asset) return null;

  if (channel === UPDATE_CHANNEL.Developer) {
    const runNumber =
      parseDeveloperRunNumber(asset.name) ??
      parseReleaseBodyRunNumber(release.body);
    const installedRun = Number.parseInt(installed.runNumber ?? "", 10);
    let newer: boolean;
    if (runNumber !== null && Number.isFinite(installedRun)) {
      newer = runNumber > installedRun;
    } else {
      const remoteTime = Date.parse(
        asset.updated_at ?? release.published_at ?? "",
      );
      const installedTime = Date.parse(installed.builtAt ?? "");
      newer =
        Number.isFinite(remoteTime) && Number.isFinite(installedTime)
          ? remoteTime > installedTime
          : true;
    }
    if (!newer) return null;
    return {
      version: runNumber !== null ? `dev #${runNumber}` : release.tag_name,
      tag: release.tag_name,
      channel,
      assetName: asset.name,
      downloadUrl: asset.browser_download_url,
      size: asset.size ?? null,
      runNumber,
    };
  }

  const stableTag = release.tag_name.trim().replace(/^v/i, "");
  if (release.prerelease || release.draft || stableTag.includes("-"))
    return null;
  if (!isStableVersionNewer(release.tag_name, installed.version)) return null;
  return {
    version: stableTag,
    tag: release.tag_name,
    channel,
    assetName: asset.name,
    downloadUrl: asset.browser_download_url,
    size: asset.size ?? null,
    runNumber: null,
  };
}

export async function fetchUpdateRelease(
  channel: UpdateChannel,
  repo: string,
  isTV = Platform.isTV,
): Promise<GitHubRelease> {
  const path =
    channel === UPDATE_CHANNEL.Developer
      ? `releases/tags/${resolveDeveloperReleaseTag(isTV)}`
      : "releases/latest";
  const response = await axios.get<GitHubRelease>(
    `${GITHUB_API_BASE}/repos/${repo}/${path}`,
    {
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": GITHUB_API_VERSION,
      },
      timeout: UPDATE_CHECK_TIMEOUT_MS,
    },
  );
  return response.data;
}

export async function checkForUpdate(
  info: UpdateMeta = getVersionInfo(),
  isTV = Platform.isTV,
): Promise<UpdateCheckResult> {
  const { channel, repo } = resolveUpdateSource(info);
  const release = await fetchUpdateRelease(channel, repo, isTV);
  const update = selectUpdate(
    release,
    {
      version: info.version,
      runNumber: info.runNumber,
      builtAt: info.builtAt,
    },
    channel,
    isTV,
  );
  return update ? { status: "available", update } : { status: "up-to-date" };
}
