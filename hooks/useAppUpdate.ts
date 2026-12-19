import { useCallback, useEffect, useRef, useState } from "react";
import type { UpdateChannel } from "@/constants/AppUpdates";
import { downloadAndInstallUpdate } from "@/utils/appUpdateInstall";
import { resolveActiveUpdateProxyUrl } from "@/utils/appUpdateProxy";
import {
  type AppUpdateInfo,
  checkForUpdate,
  resolveUpdateSource,
} from "@/utils/appUpdates";
import { useSettings } from "@/utils/atoms/settings";
import { getVersionInfo } from "@/utils/version";

export type AppUpdateStatus =
  | "idle"
  | "checking"
  | "up-to-date"
  | "available"
  | "installing"
  | "error";

export type AppUpdateError = "check" | "install" | "invalid-proxy";

export interface AppUpdateController {
  status: AppUpdateStatus;
  channel: UpdateChannel;
  update: AppUpdateInfo | null;
  error: AppUpdateError | null;
  /** Download progress in whole percent, null until Content-Length is known. */
  progress: number | null;
  /** Normalized active proxy URL when proxy updates are enabled and valid. */
  activeProxyUrl: string | null;
  check: () => Promise<void>;
  install: () => Promise<void>;
}

export function useAppUpdate(): AppUpdateController {
  const { settings } = useSettings();
  const [channel] = useState<UpdateChannel>(
    () => resolveUpdateSource(getVersionInfo()).channel,
  );
  const [status, setStatus] = useState<AppUpdateStatus>("idle");
  const [update, setUpdate] = useState<AppUpdateInfo | null>(null);
  const [error, setError] = useState<AppUpdateError | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  const proxyEnabled = settings?.updateProxyEnabled === true;
  const rawProxyUrl = settings?.updateProxyUrl ?? "";
  const activeProxyUrl = resolveActiveUpdateProxyUrl(proxyEnabled, rawProxyUrl);
  const proxyConfigKey = `${proxyEnabled ? "1" : "0"}:${rawProxyUrl.trim()}`;
  const lastProxyConfigRef = useRef(proxyConfigKey);

  useEffect(() => {
    if (lastProxyConfigRef.current === proxyConfigKey) return;
    lastProxyConfigRef.current = proxyConfigKey;
    if (status === "checking" || status === "installing") return;
    setUpdate(null);
    setError(null);
    setProgress(null);
    setStatus("idle");
  }, [proxyConfigKey, status]);

  const check = useCallback(async () => {
    if (proxyEnabled && !activeProxyUrl) {
      setUpdate(null);
      setProgress(null);
      setError("invalid-proxy");
      setStatus("error");
      return;
    }
    setStatus("checking");
    setError(null);
    setProgress(null);
    try {
      const result = activeProxyUrl
        ? await checkForUpdate(undefined, undefined, {
            proxyUrl: activeProxyUrl,
          })
        : await checkForUpdate();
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
  }, [activeProxyUrl, proxyEnabled]);

  const install = useCallback(async () => {
    if (!update) return;
    if (proxyEnabled && !activeProxyUrl) {
      setProgress(null);
      setError("invalid-proxy");
      setStatus("error");
      return;
    }
    setStatus("installing");
    setError(null);
    setProgress(null);
    try {
      const handleProgress = (fraction: number | null) => {
        setProgress(
          fraction === null
            ? null
            : Math.round(Math.min(1, Math.max(0, fraction)) * 100),
        );
      };
      if (activeProxyUrl) {
        await downloadAndInstallUpdate(update, handleProgress, {
          proxyUrl: activeProxyUrl,
        });
      } else {
        await downloadAndInstallUpdate(update, handleProgress);
      }
      // Back from the installer without the app being replaced: usually the
      // user cancelled, so keep the update on offer for another attempt.
      setProgress(null);
      setStatus("available");
    } catch {
      setProgress(null);
      setError("install");
      setStatus("error");
    }
  }, [activeProxyUrl, proxyEnabled, update]);

  return {
    status,
    channel,
    update,
    error,
    progress,
    activeProxyUrl,
    check,
    install,
  };
}
