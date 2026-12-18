import type {
  DlnaDevice,
  DlnaLoadMediaOptions,
  DlnaPlaybackStatus,
  DlnaSubscription,
} from "./DlnaCast.types";
import { DlnaCastNative, type DlnaCastNativeModule } from "./DlnaCastModule";

const UNAVAILABLE = "DLNA casting is not available on this device";

const native = (): DlnaCastNativeModule | null =>
  DlnaCastNative?.isAvailable() ? DlnaCastNative : null;

export const isDlnaAvailable = (): boolean => native() !== null;

export const getDlnaDevices = (): DlnaDevice[] => native()?.getDevices() ?? [];

export const startDlnaDiscovery = (): Promise<void> =>
  native()?.startDiscovery() ?? Promise.resolve();

export const stopDlnaDiscovery = (): Promise<void> =>
  native()?.stopDiscovery() ?? Promise.resolve();

export const loadDlnaMedia = (options: DlnaLoadMediaOptions): Promise<void> => {
  const mod = native();
  if (!mod) return Promise.reject(new Error(UNAVAILABLE));
  return mod.loadMedia(options);
};

export const playDlna = (deviceId: string): Promise<void> => {
  const mod = native();
  if (!mod) return Promise.reject(new Error(UNAVAILABLE));
  return mod.play(deviceId);
};

export const pauseDlna = (deviceId: string): Promise<void> => {
  const mod = native();
  if (!mod) return Promise.reject(new Error(UNAVAILABLE));
  return mod.pause(deviceId);
};

export const stopDlna = (deviceId: string): Promise<void> => {
  const mod = native();
  if (!mod) return Promise.reject(new Error(UNAVAILABLE));
  return mod.stop(deviceId);
};

export const seekDlna = (
  deviceId: string,
  positionSec: number,
): Promise<void> => {
  const mod = native();
  if (!mod) return Promise.reject(new Error(UNAVAILABLE));
  return mod.seek(deviceId, Math.max(0, Math.floor(positionSec)));
};

export const getDlnaPlaybackStatus = (
  deviceId: string,
): Promise<DlnaPlaybackStatus> => {
  const mod = native();
  if (!mod) return Promise.reject(new Error(UNAVAILABLE));
  return mod.getPlaybackStatus(deviceId);
};

export const setDlnaVolume = (
  deviceId: string,
  volume: number,
): Promise<void> => {
  const mod = native();
  if (!mod) return Promise.reject(new Error(UNAVAILABLE));
  const clamped = Math.max(0, Math.min(100, Math.round(volume)));
  return mod.setVolume(deviceId, clamped);
};

export const setDlnaMute = (
  deviceId: string,
  muted: boolean,
): Promise<void> => {
  const mod = native();
  if (!mod) return Promise.reject(new Error(UNAVAILABLE));
  return mod.setMute(deviceId, muted);
};

export const onDlnaDevicesChanged = (
  listener: (devices: DlnaDevice[]) => void,
): DlnaSubscription => {
  const mod = DlnaCastNative;
  if (!mod) {
    return { remove: () => {} };
  }
  const sub = mod.addListener("onDevicesChanged", ({ devices }) => {
    listener(devices);
  });
  return { remove: () => sub.remove() };
};
