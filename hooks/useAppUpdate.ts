import { useCallback, useState } from "react";
import type { UpdateChannel } from "@/constants/AppUpdates";
import { downloadAndInstallUpdate } from "@/utils/appUpdateInstall";
import {
  type AppUpdateInfo,
  checkForUpdate,
  resolveUpdateSource,
} from "@/utils/appUpdates";
import { getVersionInfo } from "@/utils/version";

export type AppUpdateStatus =
  | "idle"
  | "checking"
  | "up-to-date"
  | "available"
  | "installing"
  | "error";

export type AppUpdateError = "check" | "install";

export interface AppUpdateController {
  status: AppUpdateStatus;
  channel: UpdateChannel;
  update: AppUpdateInfo | null;
  error: AppUpdateError | null;
  /** Download progress in whole percent, null until Content-Length is known. */
  progress: number | null;
  check: () => Promise<void>;
  install: () => Promise<void>;
}

export function useAppUpdate(): AppUpdateController {
  const [channel] = useState<UpdateChannel>(
    () => resolveUpdateSource(getVersionInfo()).channel,
  );
  const [status, setStatus] = useState<AppUpdateStatus>("idle");
  const [update, setUpdate] = useState<AppUpdateInfo | null>(null);
  const [error, setError] = useState<AppUpdateError | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  const check = useCallback(async () => {
    setStatus("checking");
    setError(null);
    setProgress(null);
    try {
      const result = await checkForUpdate();
      if (result.status === "available") {
        setUpdate(result.update);
        setStatus("available");
      } else {
        setUpdate(null);
        setStatus("up-to-date");
      }
    } catch {
      setUpdate(null);
      setError("check");
      setStatus("error");
    }
  }, []);

  const install = useCallback(async () => {
    if (!update) return;
    setStatus("installing");
    setError(null);
    setProgress(null);
    try {
      await downloadAndInstallUpdate(update, (fraction) => {
        setProgress(
          fraction === null
            ? null
            : Math.round(Math.min(1, Math.max(0, fraction)) * 100),
        );
      });
      // Back from the installer without the app being replaced: usually the
      // user cancelled, so keep the update on offer for another attempt.
      setProgress(null);
      setStatus("available");
    } catch {
      setProgress(null);
      setError("install");
      setStatus("error");
    }
  }, [update]);

  return { status, channel, update, error, progress, check, install };
}
