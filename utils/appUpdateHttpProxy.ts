import { type NativeModule, requireNativeModule } from "expo-modules-core";
import type { LanHttpUpdateProxy } from "./appUpdateProxy";

export interface UpdateDownloadBytes {
  bytesWritten: number;
  totalBytes: number;
}

type UpdateProxyProgress = UpdateDownloadBytes & { requestId: number };

declare class AndroidUpdateProxyModule extends NativeModule<{
  onProxiedUpdateProgress: (event: UpdateProxyProgress) => void;
}> {
  fetchUpdateThroughHttpProxy(
    url: string,
    host: string,
    port: number,
    headers: Record<string, string>,
    timeoutMs: number,
  ): Promise<string>;
  downloadUpdateThroughHttpProxy(
    url: string,
    host: string,
    port: number,
    fileName: string,
    headers: Record<string, string> | null,
    requestId: number | null,
  ): Promise<void>;
}

let downloadRequestId = 0;

export async function fetchReleaseThroughHttpProxy(
  url: string,
  proxy: LanHttpUpdateProxy,
  headers: Record<string, string>,
  timeoutMs: number,
): Promise<unknown> {
  const native = requireNativeModule<AndroidUpdateProxyModule>(
    "BackgroundDownloader",
  );
  const payload = await native.fetchUpdateThroughHttpProxy(
    url,
    proxy.host,
    proxy.port,
    headers,
    timeoutMs,
  );
  return JSON.parse(payload);
}

export async function downloadThroughHttpProxy(
  url: string,
  proxy: LanHttpUpdateProxy,
  fileName: string,
  headers?: Record<string, string>,
  onProgress?: (event: UpdateDownloadBytes) => void,
): Promise<void> {
  const native = requireNativeModule<AndroidUpdateProxyModule>(
    "BackgroundDownloader",
  );
  const requestId = onProgress ? ++downloadRequestId : null;
  const listener = onProgress
    ? native.addListener("onProxiedUpdateProgress", (event) => {
        if (event.requestId === requestId) onProgress(event);
      })
    : undefined;
  try {
    await native.downloadUpdateThroughHttpProxy(
      url,
      proxy.host,
      proxy.port,
      fileName,
      headers ?? null,
      requestId,
    );
  } finally {
    listener?.remove();
  }
}
