import type { Api } from "@jellyfin/sdk";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client";
import { useStore } from "jotai";
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Platform } from "react-native";
import useRouter from "@/hooks/useAppRouter";
import type { DlnaCastController } from "@/hooks/useDlnaCast";
import {
  type DlnaDevice,
  getDlnaDevices,
  onDlnaDevicesChanged,
} from "@/modules/dlna-cast";
import {
  castClientFor,
  dismissOutputPicker,
  onOutputPickerAction,
  onOutputPickerDismissed,
  presentOutputPicker,
  remoteTarget,
  showExpandedControls,
  updateOutputPickerDlnaDevices,
  useRemoteTarget,
} from "@/modules/mpv-player/src/cast";
import { useSyncPlay } from "@/providers/SyncPlayProvider";
import { buildOutputPickerStrings } from "@/utils/cast/outputPickerStrings";
import { currentPlayChoice, isLatestPlayChoice } from "@/utils/cast/playTarget";
import { remotePlayerRouted } from "@/utils/cast/remotePlayerGate";
import { sendToReceiver } from "@/utils/cast/sendToReceiver";
import { logAndCaptureError } from "@/utils/log";
import { nextStepAfterSend } from "@/utils/nativePlayer/resolveCastHandOff";
import { openRemotePlayer } from "@/utils/remotePlayer/openRemotePlayer";
import { toServerSubtitleIndex } from "@/utils/subtitles/subtitleIndex";

interface UseDirectPlayerCastParams {
  api: Api | null;
  userId?: string;
  item?: BaseItemDto | null;
  offline: boolean;
  mediaSourceId?: string;
  audioIndex?: number;
  subtitleIndex: number;
  isPlayingRef: React.MutableRefObject<boolean>;
  getSessionPositionTicks: () => number;
  play: () => void;
  pause: () => void;
  setPlaying: (playing: boolean) => void;
  dlna?: DlnaCastController;
}

export interface DirectPlayerCastState {
  canCast: boolean;
  castConnected: boolean;
  castConnecting: boolean;
  castDeviceName: string | null;
  openCastPicker: () => Promise<void>;
}

/**
 * Connects the JS direct player to the native Cast / AirPlay output sheet and hands
 * the currently playing video off to a picked receiver from the live playback position.
 */
export function useDirectPlayerCast({
  api,
  userId,
  item,
  offline,
  mediaSourceId,
  audioIndex,
  subtitleIndex,
  isPlayingRef,
  getSessionPositionTicks,
  play,
  pause,
  setPlaying,
  dlna,
}: UseDirectPlayerCastParams): DirectPlayerCastState {
  const { t } = useTranslation();
  const store = useStore();
  const router = useRouter();
  const syncPlay = useSyncPlay();
  const targetState = useRemoteTarget();

  const isMac = Platform.OS === "ios" && Platform.isMacCatalyst;
  const canCast =
    (!Platform.isTV &&
      !isMac &&
      !offline &&
      Boolean(api) &&
      Boolean(userId) &&
      !syncPlay.enabled &&
      Boolean(item?.Id)) ||
    (!isMac && Boolean(dlna?.canDlna));

  const mountedRef = useRef(true);
  const handOffPendingRef = useRef(false);
  const sheetOpenedRef = useRef(false);
  const handOffCountRef = useRef(0);
  const dlnaDevicesRef = useRef<DlnaDevice[]>([]);

  const latestRef = useRef({
    api,
    userId,
    item,
    offline,
    mediaSourceId,
    audioIndex,
    subtitleIndex,
    syncPlayEnabled: syncPlay.enabled,
    getSessionPositionTicks,
    play,
    pause,
    setPlaying,
    router,
    t,
    dlna,
  });
  useLayoutEffect(() => {
    latestRef.current = {
      api,
      userId,
      item,
      offline,
      mediaSourceId,
      audioIndex,
      subtitleIndex,
      syncPlayEnabled: syncPlay.enabled,
      getSessionPositionTicks,
      play,
      pause,
      setPlaying,
      router,
      t,
      dlna,
    };
  }, [
    api,
    userId,
    item,
    offline,
    mediaSourceId,
    audioIndex,
    subtitleIndex,
    syncPlay.enabled,
    getSessionPositionTicks,
    play,
    pause,
    setPlaying,
    router,
    t,
    dlna,
  ]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      handOffPendingRef.current = false;
      if (sheetOpenedRef.current) {
        sheetOpenedRef.current = false;
        void dismissOutputPicker().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    const subscription = onOutputPickerAction((action, deviceId) => {
      if (!mountedRef.current) return;

      if (action === "dlnaCast" || action === "dlnaRemote") {
        const controller = latestRef.current.dlna;
        if (!controller) return;
        if (action === "dlnaRemote") {
          controller.openRemoteSheet();
          return;
        }
        const findDevice = (list: DlnaDevice[]) =>
          deviceId
            ? list.find((candidate) => candidate.id === deviceId)
            : undefined;
        const device =
          findDevice(controller.devices) ??
          findDevice(dlnaDevicesRef.current) ??
          findDevice(getDlnaDevices());
        if (!device) return;
        void controller
          .castToDevice(device)
          .then(() => {
            if (mountedRef.current) controller.openRemoteSheet();
          })
          .catch(() => {
            if (mountedRef.current) {
              const { t } = latestRef.current;
              Alert.alert(t("dlna.title"), t("dlna.load_failed"));
            }
          });
        return;
      }

      if (action !== "handOff" || !handOffPendingRef.current) return;
      handOffPendingRef.current = false;

      const latest = latestRef.current;
      const currentTarget = remoteTarget();
      if (
        !latest.api ||
        !latest.userId ||
        !latest.item?.Id ||
        latest.offline ||
        latest.syncPlayEnabled ||
        currentTarget.state !== "connected" ||
        !currentTarget.target
      ) {
        return;
      }

      const originItem = latest.item;
      const originItemId = originItem.Id;
      const wasPlaying = isPlayingRef.current;
      const activeTarget = currentTarget.target;
      const handOffId = ++handOffCountRef.current;
      const positionTicks =
        originItem.Type === "TvChannel" ? 0 : latest.getSessionPositionTicks();

      latest.setPlaying(false);
      latest.pause();

      void sendToReceiver(
        {
          api: latest.api,
          userId: latest.userId,
          store,
          t: latest.t,
        },
        {
          item: originItem,
          positionTicks,
          mediaSourceId: latest.mediaSourceId,
          audioIndex: latest.audioIndex,
          subtitleIndex: toServerSubtitleIndex(latest.subtitleIndex),
        },
        activeTarget,
        () =>
          !mountedRef.current ||
          latestRef.current.syncPlayEnabled ||
          latestRef.current.item?.Id !== originItemId,
      ).then((result) => {
        if (!mountedRef.current) return;
        const now = latestRef.current;
        const step = nextStepAfterSend(result, {
          latest: handOffId === handOffCountRef.current,
          inSyncPlay: now.syncPlayEnabled,
          wasPlaying,
          movedOn: now.item?.Id !== originItemId || isPlayingRef.current,
        });
        switch (step.kind) {
          case "dismiss": {
            const choice = currentPlayChoice();
            now.router.back();
            if (!isLatestPlayChoice(choice)) return;
            if (
              remotePlayerRouted() &&
              activeTarget.kind === "cast" &&
              now.api &&
              now.userId
            ) {
              void openRemotePlayer(
                {
                  api: now.api,
                  userId: now.userId,
                  store,
                  t: now.t,
                  openMusicPlayer: () => now.router.push("/(auth)/now-playing"),
                },
                activeTarget,
              ).catch((error) => {
                logAndCaptureError("The remote player failed to open", error);
              });
            } else {
              void showExpandedControls().catch((error) => {
                logAndCaptureError(
                  "The Cast expanded controls failed to open",
                  error,
                );
              });
            }
            return;
          }
          case "notice":
            Alert.alert(now.t("cast.output.title"), step.message);
            if (step.resume) {
              now.setPlaying(true);
              now.play();
            }
            return;
          case "resume":
            now.setPlaying(true);
            now.play();
            return;
          case "stopReceiver":
            if (result.status === "loaded") {
              void castClientFor(result.session)
                .stop()
                .catch(() => {});
            }
            return;
          case "none":
            return;
        }
      });
    });
    return () => subscription.remove();
  }, [isPlayingRef, store]);

  useEffect(() => {
    const subscription = onOutputPickerDismissed(() => {
      sheetOpenedRef.current = false;
      handOffPendingRef.current = false;
      latestRef.current.dlna?.stopDiscovery();
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const subscription = onDlnaDevicesChanged((nextDevices) => {
      dlnaDevicesRef.current = nextDevices;
      if (!mountedRef.current || !sheetOpenedRef.current) return;
      const activeId = latestRef.current.dlna?.activeDevice?.id ?? null;
      void updateOutputPickerDlnaDevices(
        nextDevices.map((device) => ({
          id: device.id,
          name: device.name,
          connected: device.id === activeId,
        })),
      ).catch(() => {});
    });
    return () => subscription.remove();
  }, []);

  const dlnaDevices = dlna?.devices;
  const dlnaActiveId = dlna?.activeDevice?.id ?? null;
  useEffect(() => {
    if (!sheetOpenedRef.current || !dlnaDevices) return;
    dlnaDevicesRef.current = dlnaDevices;
    void updateOutputPickerDlnaDevices(
      dlnaDevices.map((device) => ({
        id: device.id,
        name: device.name,
        connected: device.id === dlnaActiveId,
      })),
    ).catch(() => {});
  }, [dlnaDevices, dlnaActiveId]);

  const openCastPicker = useCallback(async () => {
    if (!canCast) return;
    const controller = latestRef.current.dlna;
    if (controller?.canDlna) {
      controller.startDiscovery();
    }
    const initialDevices =
      controller?.devices && controller.devices.length > 0
        ? controller.devices
        : dlnaDevicesRef.current.length > 0
          ? dlnaDevicesRef.current
          : getDlnaDevices();
    try {
      const opened = await presentOutputPicker({
        strings: buildOutputPickerStrings(t),
        playingHere: item?.Name ?? null,
        playHere: false,
        handOff: true,
        dlnaDevices: controller?.canDlna
          ? initialDevices.map((device) => ({
              id: device.id,
              name: device.name,
              connected: device.id === controller.activeDevice?.id,
            }))
          : undefined,
      });
      if (opened && mountedRef.current) {
        sheetOpenedRef.current = true;
        handOffPendingRef.current = true;
        const current = latestRef.current.dlna;
        if (current?.canDlna) {
          const latestDevices =
            dlnaDevicesRef.current.length > 0
              ? dlnaDevicesRef.current
              : current.devices.length > 0
                ? current.devices
                : getDlnaDevices();
          void updateOutputPickerDlnaDevices(
            latestDevices.map((device) => ({
              id: device.id,
              name: device.name,
              connected: device.id === current.activeDevice?.id,
            })),
          ).catch(() => {});
        }
      }
    } catch (error) {
      logAndCaptureError("The output sheet failed to open", error);
    }
  }, [canCast, item?.Name, t]);

  return {
    canCast,
    castConnected:
      targetState.state === "connected" || Boolean(dlna?.activeDevice),
    castConnecting: targetState.state === "connecting",
    castDeviceName:
      dlna?.activeDevice?.name ?? targetState.target?.name ?? null,
    openCastPicker,
  };
}
