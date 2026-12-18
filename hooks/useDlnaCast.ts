import type { Api } from "@jellyfin/sdk";
import type {
  BaseItemDto,
  MediaSourceInfo,
} from "@jellyfin/sdk/lib/generated-client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform } from "react-native";
import {
  type DlnaDevice,
  type DlnaPlaybackStatus,
  getDlnaDevices,
  getDlnaPlaybackStatus,
  isDlnaAvailable,
  loadDlnaMedia,
  onDlnaDevicesChanged,
  pauseDlna,
  playDlna,
  seekDlna,
  setDlnaMute,
  setDlnaVolume,
  startDlnaDiscovery,
  stopDlna,
  stopDlnaDiscovery,
} from "@/modules/dlna-cast";
import { useSyncPlay } from "@/providers/SyncPlayProvider";
import {
  resolveDlnaMimeType,
  resolveDlnaStreamUrl,
} from "@/utils/dlna/dlnaMedia";
import { ticksToSeconds } from "@/utils/time";

const STATUS_POLL_INTERVAL_MS = 1500;
const DISCOVERY_SPINNER_MS = 6000;

interface UseDlnaCastParams {
  api: Api | null;
  item?: BaseItemDto | null;
  streamUrl?: string | null;
  mediaSource?: MediaSourceInfo | null;
  offline: boolean;
  getSessionPositionTicks: () => number;
  pause: () => void;
  setPlaying: (playing: boolean) => void;
}

export interface DlnaCastController {
  canDlna: boolean;
  sheetOpen: boolean;
  openSheet: () => void;
  closeSheet: () => void;
  devices: DlnaDevice[];
  discovering: boolean;
  refreshDiscovery: () => void;
  activeDevice: DlnaDevice | null;
  castingDeviceId: string | null;
  status: DlnaPlaybackStatus | null;
  error: string | null;
  castToDevice: (device: DlnaDevice) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  seekBy: (deltaSec: number) => Promise<void>;
  seekTo: (positionSec: number) => Promise<void>;
  adjustVolume: (delta: number) => Promise<void>;
  toggleMute: () => Promise<void>;
  stopAndDisconnect: () => Promise<void>;
  showDeviceList: () => void;
  showingList: boolean;
  startDiscovery: () => void;
  stopDiscovery: () => void;
  openRemoteSheet: () => void;
}

export function useDlnaCast({
  api,
  item,
  streamUrl,
  mediaSource,
  offline,
  getSessionPositionTicks,
  pause,
  setPlaying,
}: UseDlnaCastParams): DlnaCastController {
  const { t } = useTranslation();
  const syncPlay = useSyncPlay();
  const resolvedUrl = useMemo(
    () => resolveDlnaStreamUrl(streamUrl, api),
    [streamUrl, api],
  );
  const mimeType = useMemo(
    () => resolveDlnaMimeType(mediaSource?.Container, resolvedUrl),
    [mediaSource?.Container, resolvedUrl],
  );
  const durationSec = useMemo(() => {
    const ticks = mediaSource?.RunTimeTicks ?? item?.RunTimeTicks ?? 0;
    return ticks > 0 ? ticksToSeconds(ticks) : 0;
  }, [mediaSource?.RunTimeTicks, item?.RunTimeTicks]);

  const canDlna =
    !Platform.isTV &&
    !offline &&
    !syncPlay.enabled &&
    Boolean(resolvedUrl) &&
    isDlnaAvailable();

  const [sheetOpen, setSheetOpen] = useState(false);
  const [devices, setDevices] = useState<DlnaDevice[]>(() => getDlnaDevices());
  const [discovering, setDiscovering] = useState(false);
  const [activeDevice, setActiveDevice] = useState<DlnaDevice | null>(null);
  const [castingDeviceId, setCastingDeviceId] = useState<string | null>(null);
  const [status, setStatus] = useState<DlnaPlaybackStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showingList, setShowingList] = useState(true);

  const spinnerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (spinnerTimerRef.current) {
        clearTimeout(spinnerTimerRef.current);
        spinnerTimerRef.current = null;
      }
      void stopDlnaDiscovery().catch(() => {});
    };
  }, []);

  useEffect(() => {
    const subscription = onDlnaDevicesChanged((nextDevices) => {
      if (mountedRef.current) {
        setDevices(nextDevices);
      }
    });
    return () => subscription.remove();
  }, []);

  const beginDiscovery = useCallback(() => {
    if (!canDlna) return;
    setError(null);
    setDiscovering(true);
    setDevices(getDlnaDevices());
    if (spinnerTimerRef.current) {
      clearTimeout(spinnerTimerRef.current);
    }
    spinnerTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setDiscovering(false);
      }
    }, DISCOVERY_SPINNER_MS);
    void startDlnaDiscovery().catch((err) => {
      if (mountedRef.current) {
        setDiscovering(false);
        setError(err instanceof Error ? err.message : String(err));
      }
    });
  }, [canDlna]);

  const stopDiscovery = useCallback(() => {
    setDiscovering(false);
    if (spinnerTimerRef.current) {
      clearTimeout(spinnerTimerRef.current);
      spinnerTimerRef.current = null;
    }
    void stopDlnaDiscovery().catch(() => {});
  }, []);

  const openSheet = useCallback(() => {
    if (!canDlna) return;
    setSheetOpen(true);
    if (!activeDevice) {
      setShowingList(true);
      beginDiscovery();
    } else {
      setShowingList(false);
    }
  }, [canDlna, activeDevice, beginDiscovery]);

  const closeSheet = useCallback(() => {
    setSheetOpen(false);
    stopDiscovery();
  }, [stopDiscovery]);

  const openRemoteSheet = useCallback(() => {
    setSheetOpen(true);
    setShowingList(false);
  }, []);

  const refreshDiscovery = useCallback(() => {
    setShowingList(true);
    beginDiscovery();
  }, [beginDiscovery]);

  const showDeviceList = useCallback(() => {
    setShowingList(true);
    beginDiscovery();
  }, [beginDiscovery]);

  const pollStatus = useCallback(async (deviceId: string) => {
    try {
      const next = await getDlnaPlaybackStatus(deviceId);
      if (mountedRef.current) {
        setStatus(next);
      }
    } catch {
      // Keep last known status across transient poll errors.
    }
  }, []);

  useEffect(() => {
    if (!sheetOpen || !activeDevice || showingList) return;
    void pollStatus(activeDevice.id);
    const interval = setInterval(() => {
      void pollStatus(activeDevice.id);
    }, STATUS_POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [sheetOpen, activeDevice, showingList, pollStatus]);

  const castToDevice = useCallback(
    async (device: DlnaDevice) => {
      if (!resolvedUrl || !canDlna) {
        const message = t("dlna.load_failed");
        if (mountedRef.current) setError(message);
        throw new Error(message);
      }
      setError(null);
      setCastingDeviceId(device.id);
      const startPositionSec =
        item?.Type === "TvChannel"
          ? 0
          : ticksToSeconds(getSessionPositionTicks());
      try {
        await loadDlnaMedia({
          deviceId: device.id,
          url: resolvedUrl,
          title: item?.Name || "Video",
          mimeType,
          ...(durationSec > 0 ? { durationSec } : {}),
          startPositionSec,
        });
        if (!mountedRef.current) return;
        setPlaying(false);
        pause();
        setActiveDevice(device);
        setShowingList(false);
        setStatus({
          transportState: "PLAYING",
          positionSec: startPositionSec,
          durationSec,
          volume: null,
          muted: null,
        });
        stopDiscovery();
        void pollStatus(device.id);
      } catch (cause) {
        const message = t("dlna.load_failed");
        if (mountedRef.current) setError(message);
        throw new Error(message, { cause });
      } finally {
        if (mountedRef.current) {
          setCastingDeviceId(null);
        }
      }
    },
    [
      canDlna,
      t,
      resolvedUrl,
      item?.Type,
      item?.Name,
      getSessionPositionTicks,
      mimeType,
      durationSec,
      setPlaying,
      pause,
      pollStatus,
      stopDiscovery,
    ],
  );

  const togglePlayPause = useCallback(async () => {
    if (!activeDevice) return;
    setError(null);
    try {
      if (status?.transportState === "PLAYING") {
        await pauseDlna(activeDevice.id);
      } else {
        await playDlna(activeDevice.id);
      }
      await pollStatus(activeDevice.id);
    } catch (err) {
      if (mountedRef.current) {
        setError(err instanceof Error ? err.message : String(err));
      }
    }
  }, [activeDevice, status?.transportState, pollStatus]);

  const seekTo = useCallback(
    async (positionSec: number) => {
      if (!activeDevice) return;
      setError(null);
      const maxSec = status?.durationSec || durationSec;
      const clamped =
        maxSec > 0
          ? Math.max(0, Math.min(maxSec, Math.floor(positionSec)))
          : Math.max(0, Math.floor(positionSec));
      try {
        await seekDlna(activeDevice.id, clamped);
        await pollStatus(activeDevice.id);
      } catch (err) {
        if (mountedRef.current) {
          setError(err instanceof Error ? err.message : String(err));
        }
      }
    },
    [activeDevice, status?.durationSec, durationSec, pollStatus],
  );

  const seekBy = useCallback(
    async (deltaSec: number) => {
      const current = status?.positionSec ?? 0;
      await seekTo(current + deltaSec);
    },
    [status?.positionSec, seekTo],
  );

  const adjustVolume = useCallback(
    async (delta: number) => {
      if (!activeDevice) return;
      const current = status?.volume ?? 50;
      const next = Math.max(0, Math.min(100, current + delta));
      setError(null);
      try {
        await setDlnaVolume(activeDevice.id, next);
        if (mountedRef.current) {
          setStatus((prev) => (prev ? { ...prev, volume: next } : prev));
        }
      } catch (err) {
        if (mountedRef.current) {
          setError(err instanceof Error ? err.message : String(err));
        }
      }
    },
    [activeDevice, status?.volume],
  );

  const toggleMute = useCallback(async () => {
    if (!activeDevice) return;
    const nextMuted = !(status?.muted ?? false);
    setError(null);
    try {
      await setDlnaMute(activeDevice.id, nextMuted);
      if (mountedRef.current) {
        setStatus((prev) => (prev ? { ...prev, muted: nextMuted } : prev));
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(err instanceof Error ? err.message : String(err));
      }
    }
  }, [activeDevice, status?.muted]);

  const stopAndDisconnect = useCallback(async () => {
    const device = activeDevice;
    setActiveDevice(null);
    setStatus(null);
    setShowingList(true);
    if (device) {
      await stopDlna(device.id).catch(() => {});
    }
  }, [activeDevice]);

  return {
    canDlna,
    sheetOpen,
    openSheet,
    closeSheet,
    devices,
    discovering,
    refreshDiscovery,
    activeDevice,
    castingDeviceId,
    status,
    error,
    castToDevice,
    togglePlayPause,
    seekBy,
    seekTo,
    adjustVolume,
    toggleMute,
    stopAndDisconnect,
    showDeviceList,
    showingList,
    startDiscovery: beginDiscovery,
    stopDiscovery,
    openRemoteSheet,
  };
}
