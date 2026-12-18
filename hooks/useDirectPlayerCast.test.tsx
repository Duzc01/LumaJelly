import type { Api } from "@jellyfin/sdk";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client";
import { act, renderHook } from "@testing-library/react-native";
import { Alert } from "react-native";
import type { OutputPickerAction } from "@/modules/mpv-player/src/cast";
import { useDirectPlayerCast } from "./useDirectPlayerCast";

const mockBack = jest.fn();
const mockPush = jest.fn();
jest.mock("@/hooks/useAppRouter", () => ({
  __esModule: true,
  default: () => ({ back: mockBack, push: mockPush }),
}));

let mockSyncPlayEnabled = false;
jest.mock("@/providers/SyncPlayProvider", () => ({
  useSyncPlay: () => ({ enabled: mockSyncPlayEnabled }),
}));

const mockPresentOutputPicker = jest.fn<Promise<boolean>, [unknown]>(
  async () => true,
);
const mockDismissOutputPicker = jest.fn<Promise<void>, []>(async () => {});
const mockShowExpandedControls = jest.fn<Promise<boolean>, []>(
  async () => true,
);
const mockStopReceiver = jest.fn<Promise<void>, []>(async () => {});
let mockTargetState: {
  state: "idle" | "connecting" | "connected";
  target: { kind: "cast"; id: string; name: string } | null;
} = {
  state: "connected",
  target: { kind: "cast", id: "tv-1", name: "Living Room TV" },
};
const mockActionListeners = new Set<(action: OutputPickerAction) => void>();

jest.mock("@/modules/mpv-player/src/cast", () => ({
  castClientFor: () => ({ stop: mockStopReceiver }),
  dismissOutputPicker: () => mockDismissOutputPicker(),
  onOutputPickerAction: (listener: (action: OutputPickerAction) => void) => {
    mockActionListeners.add(listener);
    return {
      remove: () => {
        mockActionListeners.delete(listener);
      },
    };
  },
  presentOutputPicker: (options: unknown) => mockPresentOutputPicker(options),
  remoteTarget: () => mockTargetState,
  showExpandedControls: () => mockShowExpandedControls(),
  useRemoteTarget: () => mockTargetState,
}));

let mockRemoteRouted = true;
jest.mock("@/utils/cast/remotePlayerGate", () => ({
  remotePlayerRouted: () => mockRemoteRouted,
}));

const mockSendToReceiver = jest.fn();
jest.mock("@/utils/cast/sendToReceiver", () => ({
  sendToReceiver: (...args: unknown[]) => mockSendToReceiver(...args),
}));

const mockOpenRemotePlayer = jest.fn<Promise<boolean>, unknown[]>(
  async () => true,
);
jest.mock("@/utils/remotePlayer/openRemotePlayer", () => ({
  openRemotePlayer: (...args: unknown[]) => mockOpenRemotePlayer(...args),
}));

const mockApi = { basePath: "http://jellyfin.local" } as Api;
const mockItem: BaseItemDto = {
  Id: "movie-1",
  Name: "Blade Runner",
  Type: "Movie",
};

beforeEach(() => {
  jest.clearAllMocks();
  mockActionListeners.clear();
  mockSyncPlayEnabled = false;
  mockRemoteRouted = true;
  mockTargetState = {
    state: "connected",
    target: { kind: "cast", id: "tv-1", name: "Living Room TV" },
  };
});

test("disables cast when offline or inside SyncPlay", async () => {
  const isPlayingRef = { current: true };
  const { result: offlineResult } = await renderHook(() =>
    useDirectPlayerCast({
      api: mockApi,
      userId: "user-1",
      item: mockItem,
      offline: true,
      subtitleIndex: -1,
      isPlayingRef,
      getSessionPositionTicks: () => 10_000_000,
      play: jest.fn(),
      pause: jest.fn(),
      setPlaying: jest.fn(),
    }),
  );
  expect(offlineResult.current.canCast).toBe(false);

  mockSyncPlayEnabled = true;
  const { result: syncResult } = await renderHook(() =>
    useDirectPlayerCast({
      api: mockApi,
      userId: "user-1",
      item: mockItem,
      offline: false,
      subtitleIndex: -1,
      isPlayingRef,
      getSessionPositionTicks: () => 10_000_000,
      play: jest.fn(),
      pause: jest.fn(),
      setPlaying: jest.fn(),
    }),
  );
  expect(syncResult.current.canCast).toBe(false);
});

test("opens output sheet with handOff enabled and hands off current playback to receiver", async () => {
  const play = jest.fn();
  const pause = jest.fn();
  const isPlayingRef = { current: true };
  const setPlaying = jest.fn((playing: boolean) => {
    isPlayingRef.current = playing;
  });
  mockSendToReceiver.mockResolvedValue({
    status: "loaded",
    session: { id: "session-1", device: null },
  });

  const { result } = await renderHook(() =>
    useDirectPlayerCast({
      api: mockApi,
      userId: "user-1",
      item: mockItem,
      offline: false,
      mediaSourceId: "source-1",
      audioIndex: 2,
      subtitleIndex: 4,
      isPlayingRef,
      getSessionPositionTicks: () => 450_000_000,
      play,
      pause,
      setPlaying,
    }),
  );

  expect(result.current.canCast).toBe(true);
  expect(result.current.castConnected).toBe(true);
  expect(result.current.castDeviceName).toBe("Living Room TV");

  await act(async () => {
    await result.current.openCastPicker();
  });

  expect(mockPresentOutputPicker).toHaveBeenCalledWith(
    expect.objectContaining({
      playingHere: "Blade Runner",
      playHere: false,
      handOff: true,
    }),
  );

  await act(async () => {
    for (const listener of mockActionListeners) {
      listener("handOff");
    }
    await Promise.resolve();
  });

  expect(pause).toHaveBeenCalledTimes(1);
  expect(mockSendToReceiver).toHaveBeenCalledWith(
    expect.objectContaining({ api: mockApi, userId: "user-1" }),
    expect.objectContaining({
      item: mockItem,
      positionTicks: 450_000_000,
      mediaSourceId: "source-1",
      audioIndex: 2,
      subtitleIndex: 4,
    }),
    mockTargetState.target,
    expect.any(Function),
  );
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(mockOpenRemotePlayer).toHaveBeenCalledTimes(1);
  expect(play).not.toHaveBeenCalled();
});

test("resumes playback and alerts when receiver hand-off fails", async () => {
  const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  const play = jest.fn();
  const pause = jest.fn();
  const isPlayingRef = { current: true };
  const setPlaying = jest.fn((playing: boolean) => {
    isPlayingRef.current = playing;
  });
  mockSendToReceiver.mockResolvedValue({
    status: "failed",
    message: "Receiver rejected stream",
  });

  const { result, unmount } = await renderHook(() =>
    useDirectPlayerCast({
      api: mockApi,
      userId: "user-1",
      item: mockItem,
      offline: false,
      subtitleIndex: -1,
      isPlayingRef,
      getSessionPositionTicks: () => 120_000_000,
      play,
      pause,
      setPlaying,
    }),
  );

  await act(async () => {
    await result.current.openCastPicker();
  });

  await act(async () => {
    for (const listener of mockActionListeners) {
      listener("handOff");
    }
    await Promise.resolve();
  });

  expect(alertSpy).toHaveBeenCalledWith(
    expect.any(String),
    "Receiver rejected stream",
  );
  expect(play).toHaveBeenCalledTimes(1);
  expect(mockBack).not.toHaveBeenCalled();

  await unmount();
  expect(mockDismissOutputPicker).toHaveBeenCalledTimes(1);
  alertSpy.mockRestore();
});
