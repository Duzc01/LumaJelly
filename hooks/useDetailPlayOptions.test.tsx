import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { act, renderHook } from "@testing-library/react-native";
import { useDetailPlayOptions } from "./useDetailPlayOptions";

const source = {
  Id: "primary",
  DefaultAudioStreamIndex: 1,
  DefaultSubtitleStreamIndex: 2,
};
const alternate = { Id: "alternate" };
const pilot: BaseItemDto = {
  Id: "episode-1",
  Type: "Episode",
  MediaSources: [source, alternate],
};

test("uses the source immediately and keeps manual choices across metadata updates", async () => {
  const { result, rerender } = await renderHook(
    (item: BaseItemDto) => useDetailPlayOptions(item, null),
    { initialProps: pilot },
  );
  expect(result.current.selectedOptions).toMatchObject({
    mediaSource: source,
    audioIndex: 1,
    subtitleIndex: 2,
  });
  await act(() => {
    result.current.changeOptions({ mediaSource: alternate });
    result.current.changeOptions({ audioIndex: 3, subtitleIndex: -1 });
  });
  await rerender({ ...pilot, Overview: "Updated" });
  expect(result.current.selectedOptions).toMatchObject({
    mediaSource: alternate,
    audioIndex: 3,
    subtitleIndex: -1,
  });

  await rerender({ ...pilot, Id: "episode-2" });
  expect(result.current.selectedOptions).toMatchObject({
    mediaSource: source,
    audioIndex: 1,
    subtitleIndex: 2,
  });
});

test("keeps the downloaded audio index and disabled subtitles over server defaults", async () => {
  const { result } = await renderHook(() =>
    useDetailPlayOptions(pilot, null, {
      audioStreamIndex: 0,
      subtitleStreamIndex: -1,
      isTranscoded: true,
    }),
  );
  expect(result.current.selectedOptions).toMatchObject({
    audioIndex: 0,
    subtitleIndex: -1,
  });
});
