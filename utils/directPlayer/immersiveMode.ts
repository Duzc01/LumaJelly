import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

type MpvImmersiveModule = {
  setImmersiveMode?: (enabled: boolean) => void;
};

export const setAndroidImmersiveMode = (enabled: boolean): void => {
  if (Platform.OS !== "android" || Platform.isTV) return;
  const mpv = requireOptionalNativeModule<MpvImmersiveModule>("MpvPlayer");
  if (typeof mpv?.setImmersiveMode !== "function") return;
  try {
    mpv.setImmersiveMode(enabled);
  } catch {
    // Best-effort: older native binaries or non-native harnesses may omit this hook.
  }
};
