import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client";
import { resolveNextEpisodeFromMap } from "./resolveNextEpisode";

const ep = (id: string, overrides: Partial<BaseItemDto> = {}): BaseItemDto => ({
  Id: id,
  Name: `Episode ${id}`,
  Type: "Episode",
  ...overrides,
});

describe("resolveNextEpisodeFromMap", () => {
  test("returns the next navigable episode after currentItemId", () => {
    const map = new Map<string, BaseItemDto>([
      ["ep-1", ep("ep-1")],
      ["ep-2", ep("ep-2")],
      ["ep-3", ep("ep-3")],
    ]);

    expect(resolveNextEpisodeFromMap("ep-1", map)?.Id).toBe("ep-2");
    expect(resolveNextEpisodeFromMap("ep-2", map)?.Id).toBe("ep-3");
    expect(resolveNextEpisodeFromMap("ep-3", map)).toBeNull();
  });

  test("skips Virtual placeholder episodes", () => {
    const map = new Map<string, BaseItemDto>([
      ["ep-1", ep("ep-1")],
      ["ep-missing", ep("ep-missing", { LocationType: "Virtual" })],
      ["ep-2", ep("ep-2")],
    ]);

    expect(resolveNextEpisodeFromMap("ep-1", map)?.Id).toBe("ep-2");
  });

  test("returns null when currentItemId is absent from the map", () => {
    const map = new Map<string, BaseItemDto>([
      ["s2-ep-1", ep("s2-ep-1")],
      ["s2-ep-2", ep("s2-ep-2")],
    ]);

    expect(resolveNextEpisodeFromMap("s1-ep-10", map)).toBeNull();
    expect(resolveNextEpisodeFromMap(null, map)).toBeNull();
  });
});
