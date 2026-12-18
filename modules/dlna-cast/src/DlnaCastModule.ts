import { type NativeModule, requireNativeModule } from "expo";
import type {
  DlnaDevice,
  DlnaLoadMediaOptions,
  DlnaNativeEvents,
  DlnaPlaybackStatus,
} from "./DlnaCast.types";

export declare class DlnaCastNativeModule extends NativeModule<DlnaNativeEvents> {
  isAvailable(): boolean;
  startDiscovery(): Promise<void>;
  stopDiscovery(): Promise<void>;
  getDevices(): DlnaDevice[];
  loadMedia(
    options: DlnaLoadMediaOptions & { omitMetadata?: boolean },
  ): Promise<void>;
  play(deviceId: string): Promise<void>;
  pause(deviceId: string): Promise<void>;
  stop(deviceId: string): Promise<void>;
  seek(deviceId: string, positionSec: number): Promise<void>;
  getPlaybackStatus(deviceId: string): Promise<DlnaPlaybackStatus>;
  setVolume(deviceId: string, volume: number): Promise<void>;
  setMute(deviceId: string, muted: boolean): Promise<void>;
}

let native: DlnaCastNativeModule | null = null;
try {
  native = requireNativeModule<DlnaCastNativeModule>("LumaDlnaCast");
} catch {
  native = null;
}

export const DlnaCastNative: DlnaCastNativeModule | null = native;
