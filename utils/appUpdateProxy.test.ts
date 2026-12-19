import {
  applyUpdateProxy,
  normalizeUpdateProxyUrl,
  resolveActiveUpdateProxyUrl,
  resolveLanHttpUpdateProxy,
} from "./appUpdateProxy";

describe("normalizeUpdateProxyUrl", () => {
  test("normalizes standard GitHub reverse proxy prefixes", () => {
    expect(normalizeUpdateProxyUrl("https://gh-proxy.com")).toBe(
      "https://gh-proxy.com/",
    );
    expect(normalizeUpdateProxyUrl("  https://ghfast.top/  ")).toBe(
      "https://ghfast.top/",
    );
    expect(normalizeUpdateProxyUrl("gh-proxy.com")).toBe(
      "https://gh-proxy.com/",
    );
    expect(normalizeUpdateProxyUrl("https://proxy.example.com/gh")).toBe(
      "https://proxy.example.com/gh/",
    );
  });

  test("defaults scheme-less local and LAN hosts to http", () => {
    expect(normalizeUpdateProxyUrl("192.168.1.10:8080")).toBe(
      "http://192.168.1.10:8080/",
    );
    expect(normalizeUpdateProxyUrl("10.0.0.2:7890/gh")).toBe(
      "http://10.0.0.2:7890/gh/",
    );
    expect(normalizeUpdateProxyUrl("localhost:8080")).toBe(
      "http://localhost:8080/",
    );
  });

  test("preserves template and query-parameter proxies without appending a slash", () => {
    expect(
      normalizeUpdateProxyUrl("https://proxy.example.com/fetch?url="),
    ).toBe("https://proxy.example.com/fetch?url=");
    expect(
      normalizeUpdateProxyUrl("https://proxy.example.com/fetch?url={url}"),
    ).toBe("https://proxy.example.com/fetch?url={url}");
    expect(
      normalizeUpdateProxyUrl("https://proxy.example.com/raw/{raw_url}"),
    ).toBe("https://proxy.example.com/raw/{raw_url}");
  });

  test("rejects empty, malformed, or unsupported protocol inputs", () => {
    expect(normalizeUpdateProxyUrl("")).toBeNull();
    expect(normalizeUpdateProxyUrl("   ")).toBeNull();
    expect(normalizeUpdateProxyUrl("not a url")).toBeNull();
    expect(normalizeUpdateProxyUrl("ghproxy")).toBeNull();
    expect(normalizeUpdateProxyUrl("socks5://192.168.1.10:1080")).toBeNull();
    expect(normalizeUpdateProxyUrl("ftp://proxy.example.com")).toBeNull();
  });
});

describe("resolveLanHttpUpdateProxy", () => {
  test.each(["http://192.168.31.151:7890", "192.168.31.151:7890/"])(
    "uses a LAN HTTP origin as a forward proxy: %s",
    (input) => {
      expect(resolveLanHttpUpdateProxy(input)).toEqual({
        host: "192.168.31.151",
        port: 7890,
      });
    },
  );

  test.each([
    "https://gh-proxy.com/",
    "https://192.168.31.151:7890/",
    "http://192.168.31.151:7890/gh/",
    "http://192.168.31.151:7890/{raw_url}",
    "http://192.168.31.151:7890/?url={url}",
    "http://192.168.31.151:0/",
  ])("leaves other URLs to the existing proxy rules: %s", (input) => {
    expect(resolveLanHttpUpdateProxy(input)).toBeNull();
  });
});

describe("resolveActiveUpdateProxyUrl", () => {
  test("returns normalized URL only when enabled and valid", () => {
    expect(resolveActiveUpdateProxyUrl(true, "https://gh-proxy.com")).toBe(
      "https://gh-proxy.com/",
    );
    expect(
      resolveActiveUpdateProxyUrl(false, "https://gh-proxy.com"),
    ).toBeNull();
    expect(resolveActiveUpdateProxyUrl(true, "")).toBeNull();
    expect(resolveActiveUpdateProxyUrl(true, "invalid")).toBeNull();
  });
});

describe("applyUpdateProxy", () => {
  const releaseApi =
    "https://api.github.com/repos/Duzc01/Lumafin/releases/tags/dev-tv-snapshot";
  const apkUrl =
    "https://github.com/Duzc01/Lumafin/releases/download/dev-tv-snapshot/Lumafin-tv.apk";

  test("prepends reverse-proxy prefixes and avoids double-proxying", () => {
    const proxied = applyUpdateProxy(apkUrl, "https://gh-proxy.com");
    expect(proxied).toBe(`https://gh-proxy.com/${apkUrl}`);
    expect(applyUpdateProxy(proxied, "https://gh-proxy.com/")).toBe(proxied);
  });

  test("encodes query-parameter and query-template targets", () => {
    expect(
      applyUpdateProxy(releaseApi, "https://proxy.example.com/get?url="),
    ).toBe(
      `https://proxy.example.com/get?url=${encodeURIComponent(releaseApi)}`,
    );
    expect(
      applyUpdateProxy(releaseApi, "https://proxy.example.com/get?u={url}"),
    ).toBe(`https://proxy.example.com/get?u=${encodeURIComponent(releaseApi)}`);
  });

  test("keeps path templates and {raw_url} unencoded", () => {
    expect(
      applyUpdateProxy(apkUrl, "https://proxy.example.com/mirror/{url}"),
    ).toBe(`https://proxy.example.com/mirror/${apkUrl}`);
    expect(
      applyUpdateProxy(apkUrl, "https://proxy.example.com/?url={raw_url}"),
    ).toBe(`https://proxy.example.com/?url=${apkUrl}`);
  });

  test("returns target unchanged when proxy is missing or invalid", () => {
    expect(applyUpdateProxy(apkUrl, null)).toBe(apkUrl);
    expect(applyUpdateProxy(apkUrl, "")).toBe(apkUrl);
    expect(applyUpdateProxy(apkUrl, "bad-host")).toBe(apkUrl);
  });
});
