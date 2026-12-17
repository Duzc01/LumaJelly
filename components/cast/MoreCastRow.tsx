import { useAtomValue, useStore } from "jotai";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Platform, View, type ViewInstance } from "react-native";
import { ListItem } from "@/components/list/ListItem";
import {
  presentOutputPicker,
  useRemoteTarget,
} from "@/modules/mpv-player/src/cast";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import { useOfflineMode } from "@/providers/OfflineModeProvider";
import { useSyncPlay } from "@/providers/SyncPlayProvider";
import { measureInWindow, nativeTagOf } from "@/utils/cast/measureInWindow";
import { buildOutputPickerStrings } from "@/utils/cast/outputPickerStrings";
import { musicPlayingHere } from "@/utils/cast/playingHere";
import { logAndCaptureError } from "@/utils/log";

export const MoreCastRow: React.FC = () => {
  const { t } = useTranslation();
  const api = useAtomValue(apiAtom);
  const user = useAtomValue(userAtom);
  const store = useStore();
  const offline = useOfflineMode();
  const remoteTarget = useRemoteTarget();
  const syncPlay = useSyncPlay();
  const anchorRef = useRef<ViewInstance>(null);

  const isMac = Platform.OS === "ios" && Platform.isMacCatalyst;
  if (Platform.isTV || isMac || offline || !api || !user) return null;

  const handleOpenCast = async () => {
    try {
      const [frame, playingHere] = await Promise.all([
        measureInWindow(anchorRef.current),
        musicPlayingHere(),
      ]);
      if (!anchorRef.current || !store.get(apiAtom) || !store.get(userAtom))
        return;
      await presentOutputPicker({
        strings: buildOutputPickerStrings(t),
        anchor: frame,
        anchorTag: nativeTagOf(anchorRef.current),
        playingHere,
        playHere: !syncPlay.enabled,
      });
    } catch (error) {
      logAndCaptureError("The output sheet failed to open", error);
    }
  };

  const castStatusValue =
    remoteTarget.state === "connected"
      ? t("cast.output.connected")
      : remoteTarget.state === "connecting"
        ? t("cast.output.connecting")
        : undefined;

  return (
    <View ref={anchorRef} collapsable={false}>
      <ListItem
        icon='tv-outline'
        title={t("cast.output.title")}
        value={castStatusValue}
        showArrow
        onPress={handleOpenCast}
      />
    </View>
  );
};
