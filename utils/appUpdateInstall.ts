import { File, Paths } from "expo-file-system";
import * as IntentLauncher from "expo-intent-launcher";
import { Platform } from "react-native";
import {
  ANDROID_ACTION_VIEW,
  ANDROID_APK_MIME_TYPE,
  ANDROID_FLAG_GRANT_READ_URI_PERMISSION,
  UPDATE_APK_FILE_NAME,
} from "@/constants/AppUpdates";
import {
  downloadThroughHttpProxy,
  type UpdateDownloadBytes,
} from "./appUpdateHttpProxy";
import {
  applyUpdateProxy,
  normalizeUpdateProxyUrl,
  resolveLanHttpUpdateProxy,
} from "./appUpdateProxy";
import type { AppUpdateInfo } from "./appUpdates";

/** Download progress as a 0..1 fraction, or null when the size is unknown. */
export type UpdateDownloadProgress = (fraction: number | null) => void;

export interface DownloadAndInstallUpdateOptions {
  proxyUrl?: string | null;
}

/**
 * Downloads the release APK into the cache and hands its FileProvider content
 * URI to the system package installer. Resolves when the installer activity
 * closes (the app restarts after a successful install).
 */
export async function downloadAndInstallUpdate(
  update: AppUpdateInfo,
  onProgress?: UpdateDownloadProgress,
  options?: DownloadAndInstallUpdateOptions,
): Promise<void> {
  if (Platform.OS !== "android") {
    throw new Error("In-app APK installation is only supported on Android");
  }
  const destination = new File(Paths.cache, UPDATE_APK_FILE_NAME);
  const proxyUrl = normalizeUpdateProxyUrl(options?.proxyUrl);
  const forwardProxy = resolveLanHttpUpdateProxy(proxyUrl);
  const reportProgress = onProgress
    ? ({ bytesWritten, totalBytes }: UpdateDownloadBytes) => {
        onProgress(
          totalBytes > 0
            ? Math.min(1, Math.max(0, bytesWritten / totalBytes))
            : null,
        );
      }
    : undefined;
  const download = async (url: string, headers?: Record<string, string>) => {
    try {
      let file: File;
      if (forwardProxy) {
        await downloadThroughHttpProxy(
          url,
          forwardProxy,
          destination.name,
          headers,
          reportProgress,
        );
        file = destination;
      } else {
        file = await File.downloadFileAsync(
          applyUpdateProxy(url, proxyUrl),
          destination,
          {
            idempotent: true,
            headers,
            onProgress: reportProgress,
          },
        );
      }
      const size = file.size;
      if (!size || (update.size !== null && size !== update.size)) {
        throw new Error("Downloaded APK size does not match the release");
      }
      return file;
    } catch (error) {
      if (destination.exists) destination.delete();
      throw error;
    }
  };

  let downloaded: File;
  try {
    downloaded = await download(update.downloadUrl);
  } catch (error) {
    if (!proxyUrl || !update.assetApiUrl) throw error;
    onProgress?.(null);
    downloaded = await download(update.assetApiUrl, {
      Accept: "application/octet-stream",
    });
  }
  if (!downloaded.contentUri) {
    throw new Error("Downloaded APK has no content URI");
  }
  await IntentLauncher.startActivityAsync(ANDROID_ACTION_VIEW, {
    data: downloaded.contentUri,
    type: ANDROID_APK_MIME_TYPE,
    flags: ANDROID_FLAG_GRANT_READ_URI_PERMISSION,
  });
}
