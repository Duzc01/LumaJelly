import type { DlnaDevice, DlnaPlaybackStatus } from "./DlnaCast.types";
import type { DlnaCastNativeModule } from "./DlnaCastModule";

let mockNativeModule: jest.Mocked<DlnaCastNativeModule> | null = null;

jest.mock("./DlnaCastModule", () => ({
  get DlnaCastNative() {
    return mockNativeModule;
  },
}));

import {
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
} from "./dlnaCast";

const mockDevice: DlnaDevice = {
  id: "uuid:tv-1",
  name: "Bedroom TV",
  manufacturer: "Xiaomi",
  modelName: "MiTV",
  location: "http://192.168.1.20:49152/description.xml",
  avTransportUrl: "http://192.168.1.20:49152/AVTransport/control",
  renderingControlUrl: "http://192.168.1.20:49152/RenderingControl/control",
  host: "192.168.1.20",
};

const createMockNative = (): jest.Mocked<DlnaCastNativeModule> =>
  ({
    isAvailable: jest.fn(() => true),
    getDevices: jest.fn(() => [mockDevice]),
    startDiscovery: jest.fn(async () => {}),
    stopDiscovery: jest.fn(async () => {}),
    loadMedia: jest.fn(async (_options) => {}),
    play: jest.fn(async (_deviceId: string) => {}),
    pause: jest.fn(async (_deviceId: string) => {}),
    stop: jest.fn(async (_deviceId: string) => {}),
    seek: jest.fn(async (_deviceId: string, _positionSec: number) => {}),
    getPlaybackStatus: jest.fn<Promise<DlnaPlaybackStatus>, [string]>(
      async () => ({
        transportState: "PLAYING",
        positionSec: 42,
        durationSec: 1200,
        volume: 50,
        muted: false,
      }),
    ),
    setVolume: jest.fn(async (_deviceId: string, _volume: number) => {}),
    setMute: jest.fn(async (_deviceId: string, _muted: boolean) => {}),
    addListener: jest.fn((_eventName, _listener) => ({ remove: jest.fn() })),
    removeListener: jest.fn(),
    removeAllListeners: jest.fn(),
    emit: jest.fn(),
    listenerCount: jest.fn(() => 0),
  }) as unknown as jest.Mocked<DlnaCastNativeModule>;

beforeEach(() => {
  mockNativeModule = createMockNative();
});

test("reports availability and forwards discovery and playback calls", async () => {
  expect(isDlnaAvailable()).toBe(true);
  expect(getDlnaDevices()).toEqual([mockDevice]);

  await startDlnaDiscovery();
  await stopDlnaDiscovery();
  await loadDlnaMedia({
    deviceId: mockDevice.id,
    url: "http://192.168.1.10:8096/stream.mp4",
    title: "Demo",
  });
  await playDlna(mockDevice.id);
  await pauseDlna(mockDevice.id);
  await stopDlna(mockDevice.id);
  await getDlnaPlaybackStatus(mockDevice.id);
  await setDlnaMute(mockDevice.id, true);

  expect(mockNativeModule?.startDiscovery).toHaveBeenCalledTimes(1);
  expect(mockNativeModule?.stopDiscovery).toHaveBeenCalledTimes(1);
  expect(mockNativeModule?.loadMedia).toHaveBeenCalledTimes(1);
  expect(mockNativeModule?.play).toHaveBeenCalledWith(mockDevice.id);
  expect(mockNativeModule?.pause).toHaveBeenCalledWith(mockDevice.id);
  expect(mockNativeModule?.stop).toHaveBeenCalledWith(mockDevice.id);
  expect(mockNativeModule?.setMute).toHaveBeenCalledWith(mockDevice.id, true);
});

test("clamps seek positions and volume values before calling native", async () => {
  await seekDlna(mockDevice.id, -15.8);
  await seekDlna(mockDevice.id, 99.9);
  await setDlnaVolume(mockDevice.id, -8);
  await setDlnaVolume(mockDevice.id, 130.6);
  await setDlnaVolume(mockDevice.id, 44.6);

  expect(mockNativeModule?.seek).toHaveBeenNthCalledWith(1, mockDevice.id, 0);
  expect(mockNativeModule?.seek).toHaveBeenNthCalledWith(2, mockDevice.id, 99);
  expect(mockNativeModule?.setVolume).toHaveBeenNthCalledWith(
    1,
    mockDevice.id,
    0,
  );
  expect(mockNativeModule?.setVolume).toHaveBeenNthCalledWith(
    2,
    mockDevice.id,
    100,
  );
  expect(mockNativeModule?.setVolume).toHaveBeenNthCalledWith(
    3,
    mockDevice.id,
    45,
  );
});

test("forwards onDevicesChanged listener and removes subscription", () => {
  const remove = jest.fn();
  const listeners: Array<(payload: { devices: DlnaDevice[] }) => void> = [];
  mockNativeModule?.addListener.mockImplementation((_event, listener) => {
    listeners.push(listener);
    return { remove };
  });

  const received = jest.fn();
  const sub = onDlnaDevicesChanged(received);
  for (const listener of listeners) {
    listener({ devices: [mockDevice] });
  }
  expect(received).toHaveBeenCalledWith([mockDevice]);

  sub.remove();
  expect(remove).toHaveBeenCalledTimes(1);
});

test("handles unavailable native module safely", async () => {
  mockNativeModule?.isAvailable.mockReturnValue(false);
  expect(isDlnaAvailable()).toBe(false);
  expect(getDlnaDevices()).toEqual([]);
  await expect(startDlnaDiscovery()).resolves.toBeUndefined();
  await expect(stopDlnaDiscovery()).resolves.toBeUndefined();
  await expect(playDlna("id")).rejects.toThrow(/not available/);
  await expect(seekDlna("id", 10)).rejects.toThrow(/not available/);
  await expect(setDlnaVolume("id", 50)).rejects.toThrow(/not available/);

  mockNativeModule = null;
  const sub = onDlnaDevicesChanged(jest.fn());
  expect(() => sub.remove()).not.toThrow();
});
