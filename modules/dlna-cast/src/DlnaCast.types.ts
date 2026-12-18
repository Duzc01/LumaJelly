export interface DlnaDevice {
  id: string;
  name: string;
  manufacturer?: string | null;
  modelName?: string | null;
  location: string;
  avTransportUrl: string;
  renderingControlUrl?: string | null;
  host?: string | null;
}

export type DlnaTransportState =
  | "PLAYING"
  | "PAUSED_PLAYBACK"
  | "STOPPED"
  | "TRANSITIONING"
  | "NO_MEDIA_PRESENT"
  | "UNKNOWN";

export interface DlnaPlaybackStatus {
  transportState: DlnaTransportState;
  positionSec: number;
  durationSec: number;
  volume: number | null;
  muted: boolean | null;
}

export interface DlnaLoadMediaOptions {
  deviceId: string;
  url: string;
  title: string;
  mimeType?: string;
  durationSec?: number;
  startPositionSec?: number;
}

export interface DlnaSubscription {
  remove(): void;
}

export type DlnaNativeEvents = {
  onDevicesChanged: (payload: { devices: DlnaDevice[] }) => void;
};
