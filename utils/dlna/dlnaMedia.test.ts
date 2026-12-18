import {
  formatDlnaTime,
  resolveDlnaMimeType,
  resolveDlnaStreamUrl,
} from "./dlnaMedia";

describe("resolveDlnaStreamUrl", () => {
  const api = {
    basePath: "http://192.168.1.10:8096",
    accessToken: "secret-token",
  };

  test("appends ApiKey for same-origin Jellyfin URLs when missing", () => {
    const url = resolveDlnaStreamUrl(
      "http://192.168.1.10:8096/Videos/abc/stream.mp4?Static=true",
      api,
    );
    expect(url).toBe(
      "http://192.168.1.10:8096/Videos/abc/stream.mp4?Static=true&ApiKey=secret-token",
    );
  });

  test("keeps existing api_key or ApiKey query parameter intact", () => {
    const withLower = resolveDlnaStreamUrl(
      "http://192.168.1.10:8096/Videos/abc/stream.mp4?api_key=existing",
      api,
    );
    expect(withLower).toBe(
      "http://192.168.1.10:8096/Videos/abc/stream.mp4?api_key=existing",
    );

    const withCamel = resolveDlnaStreamUrl(
      "http://192.168.1.10:8096/Videos/abc/stream.mp4?ApiKey=existing",
      api,
    );
    expect(withCamel).toBe(
      "http://192.168.1.10:8096/Videos/abc/stream.mp4?ApiKey=existing",
    );
  });

  test("adds the negotiated container to Jellyfin direct-play URLs for DLNA renderers", () => {
    const url = resolveDlnaStreamUrl(
      "http://192.168.1.10:8096/Videos/abc/stream?static=true&container=mkv&ApiKey=token",
      api,
    );
    expect(url).toBe(
      "http://192.168.1.10:8096/Videos/abc/stream.mkv?static=true&container=mkv&ApiKey=token",
    );
  });

  test("leaves external HTTP URLs untouched without leaking ApiKey", () => {
    const url = resolveDlnaStreamUrl(
      "https://cdn.example.com/videos/demo.mp4",
      api,
    );
    expect(url).toBe("https://cdn.example.com/videos/demo.mp4");
  });

  test("rejects non-HTTP and empty URLs", () => {
    expect(
      resolveDlnaStreamUrl("file:///var/mobile/video.mp4", api),
    ).toBeNull();
    expect(resolveDlnaStreamUrl("   ", api)).toBeNull();
    expect(resolveDlnaStreamUrl(null, api)).toBeNull();
  });
});

describe("resolveDlnaMimeType", () => {
  test("detects HLS playlist from stream URL before container", () => {
    expect(
      resolveDlnaMimeType("mkv", "http://192.168.1.10:8096/master.m3u8?foo=1"),
    ).toBe("application/vnd.apple.mpegurl");
  });

  test("maps container names and URL extensions with mp4 fallback", () => {
    expect(resolveDlnaMimeType("mkv,webm", null)).toBe("video/x-matroska");
    expect(
      resolveDlnaMimeType(null, "http://192.168.1.10:8096/stream/movie.ts"),
    ).toBe("video/mp2t");
    expect(resolveDlnaMimeType("unknown", "http://192.168.1.10/stream")).toBe(
      "video/mp4",
    );
  });
});

describe("formatDlnaTime", () => {
  test("formats minutes and hours cleanly and clamps negative/NaN values", () => {
    expect(formatDlnaTime(-10)).toBe("0:00");
    expect(formatDlnaTime(Number.NaN)).toBe("0:00");
    expect(formatDlnaTime(65.9)).toBe("1:05");
    expect(formatDlnaTime(3661)).toBe("1:01:01");
  });
});
