import { renderHook } from "@testing-library/react-native";
import { Alert, Platform } from "react-native";
import { pressTVBack } from "@/test-utils/tvBackPress";
import { useRemoteControl } from "./useRemoteControl";

let mockConfirmBeforeStopping = true;
let mockTVEventCallback:
  | ((evt: { eventType: string; eventKeyAction?: number }) => void)
  | null = null;

jest.mock(
  "react-native-reanimated",
  () => jest.requireActual("@/test-utils/reanimated").reanimatedModule,
);
jest.mock("@/i18n", () => ({
  __esModule: true,
  default: { t: (key: string) => key },
}));
jest.mock("@/utils/atoms/settings", () => ({
  useSettings: () => ({
    settings: { confirmBeforeStoppingPlayback: mockConfirmBeforeStopping },
  }),
}));
jest.mock("@/hooks/useTVEventHandler", () => ({
  useTVEventHandler: (
    callback: (evt: { eventType: string; eventKeyAction?: number }) => void,
  ) => {
    mockTVEventCallback = callback;
  },
}));

const pressBack = async (props: { showControls?: boolean } = {}) => {
  const onBack = jest.fn();
  const onWillExit = jest.fn();
  const onHideControls = jest.fn();
  await renderHook(() =>
    useRemoteControl({
      showControls: props.showControls ?? false,
      toggleControls: jest.fn(),
      onBack,
      onWillExit,
      onHideControls,
      videoTitle: "Movie",
    }),
  );
  const handled = pressTVBack();
  return { handled, onBack, onWillExit, onHideControls };
};

afterEach(() => jest.restoreAllMocks());

beforeEach(() => {
  mockConfirmBeforeStopping = true;
  mockTVEventCallback = null;
  jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});

describe("pressing back with the controls hidden", () => {
  test("asks before stopping playback by default", async () => {
    const { handled, onBack } = await pressBack();

    expect(handled).toBe(true);
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(onBack).not.toHaveBeenCalled();
  });

  test("stops playback straight away when the confirmation is turned off", async () => {
    mockConfirmBeforeStopping = false;

    const { handled, onBack, onWillExit } = await pressBack();

    expect(handled).toBe(true);
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(onBack).toHaveBeenCalledTimes(1);
    // The countdown must still be held back while the player closes.
    expect(onWillExit).toHaveBeenCalledTimes(1);
  });
});

describe("pressing back with the controls visible", () => {
  test("only hides them, whatever the setting", async () => {
    mockConfirmBeforeStopping = false;

    const { onBack, onHideControls } = await pressBack({ showControls: true });

    expect(onHideControls).toHaveBeenCalledTimes(1);
    expect(onBack).not.toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
  });
});

describe("pressing menu or info key on TV remote", () => {
  const originalOS = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: originalOS,
    });
  });

  test("toggles controls on Android TV menu key up without duplicating key down", async () => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "android",
    });
    const onMenuPress = jest.fn();

    await renderHook(() =>
      useRemoteControl({
        showControls: false,
        toggleControls: jest.fn(),
        onMenuPress,
      }),
    );

    mockTVEventCallback?.({ eventType: "menu", eventKeyAction: 0 });
    expect(onMenuPress).not.toHaveBeenCalled();

    mockTVEventCallback?.({ eventType: "menu", eventKeyAction: 1 });
    expect(onMenuPress).toHaveBeenCalledTimes(1);
  });

  test("triggers onMenuPress on info key", async () => {
    const onMenuPress = jest.fn();

    await renderHook(() =>
      useRemoteControl({
        showControls: false,
        toggleControls: jest.fn(),
        onMenuPress,
      }),
    );

    mockTVEventCallback?.({ eventType: "info", eventKeyAction: 1 });
    expect(onMenuPress).toHaveBeenCalledTimes(1);
  });

  test("does not intercept tvOS menu key so BackHandler keeps ownership", async () => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "ios",
    });
    const onMenuPress = jest.fn();

    await renderHook(() =>
      useRemoteControl({
        showControls: false,
        toggleControls: jest.fn(),
        onMenuPress,
      }),
    );

    mockTVEventCallback?.({ eventType: "menu", eventKeyAction: 1 });
    expect(onMenuPress).not.toHaveBeenCalled();
  });
});

test("Select can summon hidden controls without a focused button", async () => {
  const onUnfocusedSelect = jest.fn();
  await renderHook(() =>
    useRemoteControl({
      showControls: false,
      toggleControls: jest.fn(),
      onUnfocusedSelect,
    }),
  );

  mockTVEventCallback?.({ eventType: "select", eventKeyAction: 0 });
  expect(onUnfocusedSelect).not.toHaveBeenCalled();
  mockTVEventCallback?.({ eventType: "select", eventKeyAction: 1 });
  expect(onUnfocusedSelect).toHaveBeenCalledTimes(1);
});

test("a player popup owns the arrows while the menu key can close it", async () => {
  const onSeekLeft = jest.fn();
  const onMenuPress = jest.fn();
  await renderHook(() =>
    useRemoteControl({
      showControls: true,
      toggleControls: jest.fn(),
      disableSeeking: true,
      isProgressBarFocused: true,
      onSeekLeft,
      onMenuPress,
    }),
  );

  mockTVEventCallback?.({ eventType: "left", eventKeyAction: 1 });
  expect(onSeekLeft).not.toHaveBeenCalled();
  mockTVEventCallback?.({ eventType: "info", eventKeyAction: 1 });
  expect(onMenuPress).toHaveBeenCalledTimes(1);
});
