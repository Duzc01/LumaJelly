import { makeApi } from "@/test-utils/jellyfinApi";
import { writeToLog } from "@/utils/log";
import { autoBitrateOptions } from "./autoBitrateOptions";
import {
  resolveInitialMaxStreamingBitrate,
  resolveMaxStreamingBitrate,
} from "./maxStreamingBitrate";

const mockDetectBitrate = jest.fn();
const mockLastDetection = jest.fn();

jest.mock("./bitrateTest", () => ({
  detectBitrate: (...args: unknown[]) => mockDetectBitrate(...args),
  lastDetection: (...args: unknown[]) => mockLastDetection(...args),
}));
const api = makeApi();

beforeEach(() => {
  mockDetectBitrate.mockReset();
  mockLastDetection.mockReset();
  jest.mocked(writeToLog).mockClear();
});

describe("resolveMaxStreamingBitrate", () => {
  test("asks the server for what Auto measures", async () => {
    mockDetectBitrate.mockResolvedValue(12_000_000);

    await expect(resolveMaxStreamingBitrate(api, "auto")).resolves.toBe(
      12_000_000,
    );
    expect(mockDetectBitrate).toHaveBeenCalledWith(
      api,
      false,
      autoBitrateOptions(undefined),
      { linkInUse: false },
    );
  });

  test("measures Auto with the options of the settings", async () => {
    mockDetectBitrate.mockResolvedValue(12_000_000);
    const options = { ratio: 0.5, ttlMs: 900_000, inNetworkMinBitrate: 0 };

    await resolveMaxStreamingBitrate(api, "auto", options);

    expect(mockDetectBitrate).toHaveBeenCalledWith(api, false, options, {
      linkInUse: false,
    });
  });

  // A swap asks it with the stream it replaces still downloading.
  test("tells the detection when a stream plays over the link", async () => {
    mockDetectBitrate.mockResolvedValue(12_000_000);
    const options = autoBitrateOptions(undefined);

    await resolveMaxStreamingBitrate(api, "auto", options, { linkInUse: true });

    expect(mockDetectBitrate).toHaveBeenCalledWith(api, false, options, {
      linkInUse: true,
    });
  });

  // The stream then goes out as it did under Max, the default until Auto.
  test("sets no cap when Auto cannot measure anything", async () => {
    mockDetectBitrate.mockRejectedValue(new Error("nothing measured"));

    await expect(
      resolveMaxStreamingBitrate(api, "auto"),
    ).resolves.toBeUndefined();
    // A slow or unreachable server is the user's network, not an app bug.
    expect(writeToLog).toHaveBeenCalledWith(
      "WARN",
      expect.any(String),
      expect.anything(),
    );
  });

  test("measures nothing for Max, which sets no cap", async () => {
    await expect(
      resolveMaxStreamingBitrate(api, "max"),
    ).resolves.toBeUndefined();
    expect(mockDetectBitrate).not.toHaveBeenCalled();
  });

  test("measures nothing for a fixed quality", async () => {
    await expect(resolveMaxStreamingBitrate(api, 8_000_000)).resolves.toBe(
      8_000_000,
    );
    expect(mockDetectBitrate).not.toHaveBeenCalled();
  });

  test("sets no cap for Auto without a server to measure", async () => {
    await expect(
      resolveMaxStreamingBitrate(null, "auto"),
    ).resolves.toBeUndefined();
    expect(mockDetectBitrate).not.toHaveBeenCalled();
  });
});

describe("resolveInitialMaxStreamingBitrate", () => {
  test("uses a fresh Auto measure without waiting on the speed test", () => {
    const at = Date.now();
    mockLastDetection.mockReturnValue({ bitrate: 12_000_000, at });

    expect(resolveInitialMaxStreamingBitrate(api, "auto")).toBe(12_000_000);
    expect(mockDetectBitrate).not.toHaveBeenCalled();
  });

  test("leaves Auto uncapped when no fresh measure exists", () => {
    mockLastDetection.mockReturnValue({});

    expect(resolveInitialMaxStreamingBitrate(api, "auto")).toBeUndefined();
    expect(mockDetectBitrate).not.toHaveBeenCalled();
  });

  test("ignores an Auto measure past its time to live", () => {
    const options = { ratio: 0.7, ttlMs: 1_000, inNetworkMinBitrate: 0 };
    mockLastDetection.mockReturnValue({
      bitrate: 12_000_000,
      at: Date.now() - 5_000,
    });

    expect(
      resolveInitialMaxStreamingBitrate(api, "auto", options),
    ).toBeUndefined();
  });

  test("keeps fixed qualities and Max as they are", () => {
    expect(resolveInitialMaxStreamingBitrate(api, 8_000_000)).toBe(8_000_000);
    expect(resolveInitialMaxStreamingBitrate(api, "max")).toBeUndefined();
    expect(mockLastDetection).not.toHaveBeenCalled();
  });
});
