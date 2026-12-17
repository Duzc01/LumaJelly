import { requireNativeView, requireOptionalNativeModule } from "expo";
import { stubReactNative } from "@/test-utils/reactNative";
import {
  getHyperOSGlassCapability,
  getHyperOSGlassView,
  isHyperOSGlassAvailable,
  resetHyperOSGlassCacheForTests,
} from "./index";

jest.mock("expo", () => ({
  requireOptionalNativeModule: jest.fn(),
  requireNativeView: jest.fn(),
}));

const mockRequireOptionalNativeModule = jest.mocked(
  requireOptionalNativeModule,
);
const mockRequireNativeView = jest.mocked(requireNativeView);

beforeEach(() => {
  resetHyperOSGlassCacheForTests();
  mockRequireOptionalNativeModule.mockReset();
  mockRequireNativeView.mockReset();
  stubReactNative();
});

afterEach(() => {
  stubReactNative();
});

describe("hyperos-glass module wrapper", () => {
  test("returns none on iOS without probing Android native modules", () => {
    stubReactNative({ OS: "ios", isTV: false });

    expect(getHyperOSGlassCapability()).toBe("none");
    expect(isHyperOSGlassAvailable()).toBe(false);
    expect(getHyperOSGlassView()).toBeNull();
    expect(mockRequireOptionalNativeModule).not.toHaveBeenCalled();
  });

  test("returns none on Android TV", () => {
    stubReactNative({ OS: "android", isTV: true });

    expect(getHyperOSGlassCapability()).toBe("none");
    expect(isHyperOSGlassAvailable()).toBe(false);
    expect(mockRequireOptionalNativeModule).not.toHaveBeenCalled();
  });

  test("reports liquid-glass when HyperOS 4 native capability and view exist", () => {
    stubReactNative({ OS: "android", isTV: false });
    const FakeView = () => null;
    mockRequireOptionalNativeModule.mockReturnValue({
      getCapability: () => "liquid-glass",
    });
    mockRequireNativeView.mockReturnValue(FakeView as never);

    expect(getHyperOSGlassCapability()).toBe("liquid-glass");
    expect(isHyperOSGlassAvailable()).toBe(true);
    expect(getHyperOSGlassView()).toBe(FakeView);
  });

  test("reports frosted-blur for HyperOS 1-3 fallback capability", () => {
    stubReactNative({ OS: "android", isTV: false });
    const FakeView = () => null;
    mockRequireOptionalNativeModule.mockReturnValue({
      getCapability: () => "frosted-blur",
    });
    mockRequireNativeView.mockReturnValue(FakeView as never);

    expect(getHyperOSGlassCapability()).toBe("frosted-blur");
    expect(isHyperOSGlassAvailable()).toBe(true);
  });

  test("gracefully degrades to none when capability lookup throws", () => {
    stubReactNative({ OS: "android", isTV: false });
    mockRequireOptionalNativeModule.mockReturnValue({
      getCapability: () => {
        throw new Error("reflection denied");
      },
    });

    expect(getHyperOSGlassCapability()).toBe("none");
    expect(isHyperOSGlassAvailable()).toBe(false);
  });
});
