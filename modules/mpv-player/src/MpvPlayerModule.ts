import { NativeModule, requireNativeModule } from "expo";

import { MpvPlayerModuleEvents } from "./MpvPlayer.types";

declare class MpvPlayerModule extends NativeModule<MpvPlayerModuleEvents> {
  hello(): string;
  setValueAsync(value: string): Promise<void>;
  /**
   * Whether this device has a hardware AV1 decoder: `VTIsHardwareDecodeSupported`
   * on iOS/tvOS, a hardware MediaCodec decoder for `video/av01` on Android.
   * Prefer `supportsAv1HardwareDecode` and `supportsAv1Transcode` from
   * `@/utils/profiles/codecSupport`, which handle the platform and
   * older-binary cases.
   */
  supportsAv1HardwareDecode(): boolean;
  /**
   * Android-only native WindowInsetsController + display-cutout short-edges
   * immersive full-screen helper. Optional on iOS / older binaries where the
   * native method is absent.
   */
  setImmersiveMode?: (enabled: boolean) => void;
  /** Returns current device battery status on mobile, or null on TV/unsupported platforms. */
  getBatteryStatus?: () => { percent: number; isCharging: boolean } | null;
}

// This call loads the native module object from the JSI.
export default requireNativeModule<MpvPlayerModule>("MpvPlayer");
