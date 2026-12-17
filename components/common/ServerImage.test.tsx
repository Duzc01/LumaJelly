jest.unmock("@/components/common/ServerImage");

import { render } from "@testing-library/react-native";
import { Image as ExpoImage } from "expo-image";
import { Image, prefetchServerImage } from "./ServerImage";

const mockUseHeadersForUrl = jest.fn();
const mockGetHeadersForUrl = jest.fn();
const mockGetJellyfinHeadersForUrl = jest.fn();

jest.mock("expo-image", () => {
  const React = require("react");
  const MockImage = Object.assign(
    jest.fn((props: Record<string, unknown>) =>
      React.createElement("ExpoImage", props),
    ),
    {
      prefetch: jest.fn(() => Promise.resolve(true)),
      clearDiskCache: jest.fn(() => Promise.resolve(true)),
      clearMemoryCache: jest.fn(() => Promise.resolve(true)),
      configureCache: jest.fn(),
    },
  );
  return { Image: MockImage };
});

jest.mock("@/hooks/useHeadersForUrl", () => ({
  useHeadersForUrl: (...args: unknown[]) => mockUseHeadersForUrl(...args),
}));

jest.mock("@/utils/customHeaders", () => ({
  getHeadersForUrl: (...args: unknown[]) => mockGetHeadersForUrl(...args),
  getJellyfinHeadersForUrl: (...args: unknown[]) =>
    mockGetJellyfinHeadersForUrl(...args),
  optionsWithOptionalHeaders: (
    options: Record<string, unknown>,
    headers: Record<string, string> | undefined,
  ) => (headers ? { ...options, headers } : options),
}));

describe("ServerImage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseHeadersForUrl.mockReturnValue(undefined);
    mockGetHeadersForUrl.mockReturnValue(undefined);
    mockGetJellyfinHeadersForUrl.mockReturnValue(undefined);
  });

  it("defaults to memory-disk cachePolicy and attaches a canonical URL cacheKey", async () => {
    await render(
      <Image
        source={{
          uri: "https://media.example.com/Items/1/Images/Primary?tag=abc&fillWidth=300&api_key=secret",
        }}
      />,
    );

    const renderedProps = (ExpoImage as unknown as jest.Mock).mock.calls[0][0];
    expect(renderedProps.cachePolicy).toBe("memory-disk");
    expect(renderedProps.source).toEqual({
      uri: "https://media.example.com/Items/1/Images/Primary?tag=abc&fillWidth=300&api_key=secret",
      cacheKey:
        "https://media.example.com/Items/1/Images/Primary?fillWidth=300&tag=abc",
    });
  });

  it("preserves explicit cachePolicy and cacheKey passed by callers", async () => {
    await render(
      <Image
        source={{
          uri: "https://media.example.com/Items/1/Images/Backdrop?tag=xyz",
          cacheKey: "custom-key",
        }}
        cachePolicy='disk'
      />,
    );

    const renderedProps = (ExpoImage as unknown as jest.Mock).mock.calls[0][0];
    expect(renderedProps.cachePolicy).toBe("disk");
    expect(renderedProps.source.cacheKey).toBe("custom-key");
  });

  it("attaches custom headers alongside the derived cacheKey for string sources", async () => {
    mockUseHeadersForUrl.mockReturnValue({ "CF-Access-Token": "tok" });

    await render(
      <Image source='https://media.example.com/Items/2/Images/Primary?tag=1' />,
    );

    const renderedProps = (ExpoImage as unknown as jest.Mock).mock.calls[0][0];
    expect(renderedProps.source).toEqual({
      uri: "https://media.example.com/Items/2/Images/Primary?tag=1",
      headers: { "CF-Access-Token": "tok" },
      cacheKey: "https://media.example.com/Items/2/Images/Primary?tag=1",
    });
  });

  it("leaves local data URIs untouched without synthetic cacheKey", async () => {
    const dataUri = { uri: "data:image/jpeg;base64,AAAA" };
    await render(<Image source={dataUri} />);

    const renderedProps = (ExpoImage as unknown as jest.Mock).mock.calls[0][0];
    expect(renderedProps.source).toBe(dataUri);
  });

  it("deduplicates URLs and defaults to memory-disk in Image.prefetch", async () => {
    const url = "https://media.example.com/Items/10/Images/Primary?tag=t1";
    const result = await Image.prefetch([
      url,
      url,
      "data:image/png;base64,123",
    ]);

    expect(result).toBe(true);
    expect(ExpoImage.prefetch).toHaveBeenCalledTimes(1);
    expect(ExpoImage.prefetch).toHaveBeenCalledWith(url, {
      cachePolicy: "memory-disk",
    });
  });

  it("skips non-remote URIs in prefetchServerImage", async () => {
    await expect(
      prefetchServerImage(
        "file:///local/cover.jpg",
        "https://media.example.com",
      ),
    ).resolves.toBe(false);
    expect(ExpoImage.prefetch).not.toHaveBeenCalled();
  });
});
