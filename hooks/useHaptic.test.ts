import { renderHook } from "@testing-library/react-native";
import { requireOnPlatform } from "@/test-utils/reactNative";
import type { HapticFeedbackType } from "./useHaptic";

const mockImpact = jest.fn();
const mockNotification = jest.fn();
const mockSelection = jest.fn();

// The real hook is under test, not the double `test-utils/unitSetup.ts` installs.
jest.unmock("@/hooks/useHaptic");
jest.mock("expo-haptics", () => ({
  impactAsync: mockImpact,
  notificationAsync: mockNotification,
  selectionAsync: mockSelection,
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
  NotificationFeedbackType: {
    Success: "success",
    Warning: "warning",
    Error: "error",
  },
}));

const loadHook = (isTV = false) => {
  const react = jest.requireActual("react");
  let useHaptic: typeof import("./useHaptic").useHaptic | undefined;
  requireOnPlatform({ isTV }, () => {
    jest.doMock("react", () => react);
    useHaptic = require("./useHaptic").useHaptic;
  });
  return async (type?: HapticFeedbackType) => {
    const { result } = await renderHook(() =>
      (useHaptic as NonNullable<typeof useHaptic>)(type),
    );
    return result.current;
  };
};

describe("useHaptic", () => {
  it.each([
    "light",
    "medium",
    "heavy",
    "selection",
    "success",
    "warning",
    "error",
  ] as const)(
    "never triggers haptic feedback for %s on mobile",
    async (type) => {
      const render = loadHook(false);
      (await render(type))();
      expect(mockImpact).not.toHaveBeenCalled();
      expect(mockSelection).not.toHaveBeenCalled();
      expect(mockNotification).not.toHaveBeenCalled();
    },
  );

  it("never triggers haptic feedback by default or on TV", async () => {
    const renderMobile = loadHook(false);
    (await renderMobile())();
    const renderTV = loadHook(true);
    (await renderTV("light"))();
    expect(mockImpact).not.toHaveBeenCalled();
    expect(mockSelection).not.toHaveBeenCalled();
    expect(mockNotification).not.toHaveBeenCalled();
  });
});
