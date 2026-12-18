import type { Api } from "@jellyfin/sdk";
import type {
  BaseItemDto,
  MediaSourceInfo,
} from "@jellyfin/sdk/lib/generated-client";
import { act, renderHook } from "@testing-library/react-native";
import type {
  DlnaDevice,
  DlnaLoadMediaOptions,
  DlnaPlaybackStatus,
} from "@/modules/dlna-cast";
import { useDlnaCast } from "./useDlnaCast";

let mockSyncPlayEnabled = false;
jest.mock("@/providers/SyncPlayProvider", () => ({
  useSyncPlay: () => ({ enabled: mockSyncPlayEnabled }),
}));

const mockWriteErrorLog = jest.fn();
jest.mock("@/utils/log", () => ({
  writeErrorLog: (...args: unknown[]) => mockWriteErrorLog(...args),
}));

let mockDlnaAvailable = true;
let mockInitialDevices: DlnaDevice[] = [];
const mockDeviceListeners = new Set<(devices: DlnaDevice[]) => void>();
const mockStartDiscovery = jest.fn(async () => {});
const mockStopDiscovery = jest.fn(async () => {});
const mockLoadMedia = jest.fn<Promise<void>, [DlnaLoadMediaOptions]>(
  async () => {},
);
const mockPlay = jest.fn<Promise<void>, [string]>(async () => {});
const mockPause = jest.fn<Promise<void>, [string]>(async () => {});
const mockStop = jest.fn<Promise<void>, [string]>(async () => {});
const mockSeek = jest.fn<Promise<void>, [string, number]>(async () => {});
const mockGetStatus = jest.fn<Promise<DlnaPlaybackStatus>, [string]>(
  async () => ({
    transportState: "PLAYING",
    positionSec: 120,
    durationSec: 3600,
    volume: 40,
    muted: false,
  }),
);
const mockSetVolume = jest.fn<Promise<void>, [string, number]>(async () => {});
const mockSetMute = jest.fn<Promise<void>, [string, boolean]>(async () => {});

jest.mock("@/modules/dlna-cast", () => ({
  isDlnaAvailable: () => mockDlnaAvailable,
  getDlnaDevices: () => mockInitialDevices,
  startDlnaDiscovery: () => mockStartDiscovery(),
  stopDlnaDiscovery: () => mockStopDiscovery(),
  loadDlnaMedia: (options: DlnaLoadMediaOptions) => mockLoadMedia(options),
  playDlna: (id: string) => mockPlay(id),
  pauseDlna: (id: string) => mockPause(id),
  stopDlna: (id: string) => mockStop(id),
  seekDlna: (id: string, sec: number) => mockSeek(id, sec),
  getDlnaPlaybackStatus: (id: string) => mockGetStatus(id),
  setDlnaVolume: (id: string, vol: number) => mockSetVolume(id, vol),
  setDlnaMute: (id: string, muted: boolean) => mockSetMute(id, muted),
  onDlnaDevicesChanged: (listener: (devices: DlnaDevice[]) => void) => {
    mockDeviceListeners.add(listener);
    return {
      remove: () => {
        mockDeviceListeners.delete(listener);
      },
    };
  },
}));

const mockApi = {
  basePath: "http://192.168.1.10:8096",
  accessToken: "token-123",
} as Api;

const mockItem: BaseItemDto = {
  Id: "movie-1",
  Name: "Dune",
  Type: "Movie",
  RunTimeTicks: 3600 * 10_000_000,
};

const mockMediaSource: MediaSourceInfo = {
  Id: "ms-1",
  Container: "mkv",
  RunTimeTicks: 3600 * 10_000_000,
};

const mockTv: DlnaDevice = {
  id: "uuid:living-tv",
  name: "Living Room TV",
  manufacturer: "Sony",
  modelName: "Bravia",
  location: "http://192.168.1.50:49152/description.xml",
  avTransportUrl: "http://192.168.1.50:49152/AVTransport/control",
  renderingControlUrl: "http://192.168.1.50:49152/RenderingControl/control",
  host: "192.168.1.50",
};

beforeEach(() => {
  jest.clearAllMocks();
  mockDeviceListeners.clear();
  mockSyncPlayEnabled = false;
  mockDlnaAvailable = true;
  mockInitialDevices = [];
});

test("gates canDlna on availability, offline mode, SyncPlay, and HTTP stream URL", async () => {
  const baseParams = {
    api: mockApi,
    item: mockItem,
    streamUrl: "http://192.168.1.10:8096/Videos/movie-1/stream.mkv",
    mediaSource: mockMediaSource,
    offline: false,
    getSessionPositionTicks: () => 0,
    pause: jest.fn(),
    setPlaying: jest.fn(),
  };

  const { result, rerender, unmount } = await renderHook(
    (props: typeof baseParams) => useDlnaCast(props),
    { initialProps: baseParams },
  );
  expect(result.current.canDlna).toBe(true);

  await rerender({ ...baseParams, offline: true });
  expect(result.current.canDlna).toBe(false);

  await rerender({ ...baseParams, streamUrl: "file:///local/movie.mkv" });
  expect(result.current.canDlna).toBe(false);

  mockSyncPlayEnabled = true;
  await rerender({ ...baseParams });
  expect(result.current.canDlna).toBe(false);

  mockSyncPlayEnabled = false;
  mockDlnaAvailable = false;
  await rerender({ ...baseParams });
  expect(result.current.canDlna).toBe(false);

  await unmount();
  expect(mockStopDiscovery).toHaveBeenCalled();
});

test("a rejected load leaves playback local and reports failure to the picker", async () => {
  const pause = jest.fn();
  mockLoadMedia.mockRejectedValueOnce(
    new Error("Call to function 'LumaDlnaCast.loadMedia' has been rejected"),
  );
  const { result } = await renderHook(() =>
    useDlnaCast({
      api: mockApi,
      item: mockItem,
      streamUrl: "http://server/video.mp4",
      mediaSource: mockMediaSource,
      offline: false,
      getSessionPositionTicks: () => 0,
      pause,
      setPlaying: jest.fn(),
    }),
  );
  await act(async () => {
    await expect(result.current.castToDevice(mockTv)).rejects.toThrow(
      "dlna.load_failed",
    );
  });
  expect(result.current.error).toBe("dlna.load_failed");
  expect(result.current.activeDevice).toBeNull();
  expect(pause).not.toHaveBeenCalled();
});

test("discovers devices, casts from live ticks, controls remote playback, and disconnects", async () => {
  const pause = jest.fn();
  const setPlaying = jest.fn();

  const { result, unmount } = await renderHook(() =>
    useDlnaCast({
      api: mockApi,
      item: mockItem,
      streamUrl:
        "http://192.168.1.10:8096/Videos/movie-1/stream.mkv?Static=true",
      mediaSource: mockMediaSource,
      offline: false,
      getSessionPositionTicks: () => 120 * 10_000_000,
      pause,
      setPlaying,
    }),
  );

  await act(async () => {
    result.current.openSheet();
  });
  expect(result.current.sheetOpen).toBe(true);
  expect(mockStartDiscovery).toHaveBeenCalledTimes(1);

  await act(async () => {
    for (const listener of mockDeviceListeners) {
      listener([mockTv]);
    }
  });
  expect(result.current.devices).toEqual([mockTv]);

  await act(async () => {
    await result.current.castToDevice(mockTv);
  });
  expect(mockLoadMedia).toHaveBeenCalledWith({
    deviceId: mockTv.id,
    url: "http://192.168.1.10:8096/Videos/movie-1/stream.mkv?Static=true&ApiKey=token-123",
    title: "Dune",
    mimeType: "video/x-matroska",
    durationSec: 3600,
    startPositionSec: 120,
  });
  expect(setPlaying).toHaveBeenCalledWith(false);
  expect(pause).toHaveBeenCalledTimes(1);
  expect(result.current.activeDevice).toEqual(mockTv);
  expect(result.current.showingList).toBe(false);

  await act(async () => {
    await result.current.togglePlayPause();
  });
  expect(mockPause).toHaveBeenCalledWith(mockTv.id);

  await act(async () => {
    await result.current.seekBy(15);
  });
  expect(mockSeek).toHaveBeenCalledWith(mockTv.id, 135);

  await act(async () => {
    await result.current.adjustVolume(10);
  });
  expect(mockSetVolume).toHaveBeenCalledWith(mockTv.id, 50);

  await act(async () => {
    await result.current.toggleMute();
  });
  expect(mockSetMute).toHaveBeenCalledWith(mockTv.id, true);

  await act(async () => {
    await result.current.stopAndDisconnect();
  });
  expect(mockStop).toHaveBeenCalledWith(mockTv.id);
  expect(result.current.activeDevice).toBeNull();
  expect(result.current.showingList).toBe(true);

  await unmount();
});

test("allows discovery before streamUrl is ready and reads live stream context when casting", async () => {
  const pause = jest.fn();
  const setPlaying = jest.fn();
  let liveStreamUrl: string | null = null;

  const { result, unmount } = await renderHook(() =>
    useDlnaCast({
      api: mockApi,
      item: null,
      streamUrl: null,
      mediaSource: null,
      offline: false,
      getStreamContext: () => ({
        item: mockItem,
        streamUrl: liveStreamUrl,
        mediaSource: mockMediaSource,
        offline: false,
      }),
      getSessionPositionTicks: () => 60 * 10_000_000,
      pause,
      setPlaying,
    }),
  );

  await act(async () => {
    result.current.startDiscovery();
  });
  expect(mockStartDiscovery).toHaveBeenCalledTimes(1);

  liveStreamUrl = "http://192.168.1.10:8096/Videos/movie-1/stream?static=true";
  await act(async () => {
    await result.current.castToDevice(mockTv);
  });
  expect(mockLoadMedia).toHaveBeenCalledWith(
    expect.objectContaining({
      deviceId: mockTv.id,
      title: "Dune",
      startPositionSec: 60,
    }),
  );

  mockLoadMedia.mockRejectedValueOnce(
    Object.assign(new Error("DLNA SetAVTransportURI failed: 714"), {
      code: "ERR_DLNA_SET_URI",
    }),
  );
  await expect(
    act(async () => {
      await result.current.castToDevice(mockTv);
    }),
  ).rejects.toThrow("dlna.load_failed");
  expect(mockWriteErrorLog).toHaveBeenCalledWith(
    "DLNA cast loadMedia failed",
    expect.objectContaining({
      deviceId: mockTv.id,
      deviceName: mockTv.name,
      code: "ERR_DLNA_SET_URI",
    }),
  );

  await unmount();
});
