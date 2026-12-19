import type {
  BaseItemDto,
  MediaSourceInfo,
} from "@jellyfin/sdk/lib/generated-client/models";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import type { SharedValue } from "react-native-reanimated";
import { Controls } from "@/components/video-player/controls/Controls";
import { Controls as TVControls } from "@/components/video-player/controls/Controls.tv";
import {
  createPerfWrapper,
  JotaiQueryWrapper,
} from "@/test-utils/queryWrapper";
import { makeSharedValue } from "@/test-utils/reanimated";
import { settingsAtom } from "@/utils/atoms/settings";
import { tvOptionModalAtom } from "@/utils/atoms/tvOptionModal";
import { tvSubtitleModalAtom } from "@/utils/atoms/tvSubtitleModal";
import { store } from "@/utils/store";

let mockParams: Record<string, string> = {};
const mockSetParams = jest.fn();
const mockReplace = jest.fn();
let mockNextItem: BaseItemDto | null = null;
let mockHeaderProps: any = null;
let mockOffline = true;
let mockDownloadedItem: {
  userData: {
    audioStreamIndex: number;
    subtitleStreamIndex: number;
    isTranscoded: boolean;
  };
} | null = null;
/** The downloads on disk, by item id: the next episode's own file and tracks. */
let mockDownloads: Record<string, unknown> = {};

// The native-module doubles test-utils/perfSetup.ts registers for the perf
// spec that renders Controls.
jest.mock(
  "react-native-safe-area-context",
  () => jest.requireActual("react-native-safe-area-context/jest/mock").default,
);
jest.mock(
  "react-native-reanimated",
  () => jest.requireActual("@/test-utils/reanimated").reanimatedModule,
);
jest.mock(
  "@/providers/JellyfinProvider",
  () =>
    jest.requireActual("@/test-utils/jellyfinProvider").jellyfinProviderModule,
);
jest.mock(
  "@/utils/atoms/api",
  () => jest.requireActual("@/test-utils/jellyfinProvider").apiAtomsModule,
);
jest.mock(
  "expo-router/react-navigation",
  () => jest.requireActual("@/test-utils/expoRouter").reactNavigationModule,
);
jest.mock("@/modules", () => {
  const { viewStub } = jest.requireActual("@/test-utils/viewStub");
  return {
    HeroCarouselView: viewStub("hero-carousel"),
    isHeroCarouselAvailable: () => true,
    BackgroundDownloader: {
      addStartedListener: () => ({ remove: () => {} }),
      addProgressListener: () => ({ remove: () => {} }),
      addCompleteListener: () => ({ remove: () => {} }),
      addErrorListener: () => ({ remove: () => {} }),
      setLiveActivityEnabled: () => {},
    },
  };
});
jest.mock("expo-router", () => ({
  ...jest.requireActual("@/test-utils/expoRouter").expoRouterModule,
  useLocalSearchParams: () => mockParams,
}));
jest.mock("@/hooks/useAppRouter", () => ({
  __esModule: true,
  default: () => ({
    setParams: mockSetParams,
    replace: mockReplace,
    push: jest.fn(),
    back: jest.fn(),
  }),
}));
jest.mock("@/providers/OfflineModeProvider", () => ({
  useOfflineMode: () => mockOffline,
}));
jest.mock("@/hooks/usePlaybackManager", () => ({
  usePlaybackManager: () => ({
    nextItem: mockNextItem,
    previousItem: null,
    reportPlaybackProgress: jest.fn(),
    reportPlaybackStopped: jest.fn(),
  }),
}));
jest.mock("@/hooks/useServerVersion", () => ({
  useServerVersion: () => undefined,
}));
// Only to get hold of the next-episode handler Controls builds; the handler
// itself (goToNextItem -> goToItemByUser/goToItemCommon) stays real.
jest.mock("@/components/video-player/controls/HeaderControls", () => ({
  HeaderControls: (props: any) => {
    mockHeaderProps = props;
    return null;
  },
}));
// Same doubles as Controls.perf-test.tsx.
jest.mock(
  "expo-key-event",
  () => jest.requireActual("@/test-utils/playerControlsNative").keyEventModule,
);
jest.mock(
  "react-native-awesome-slider",
  () => jest.requireActual("@/test-utils/playerControlsNative").sliderModule,
);
jest.mock("@/components/video-player/controls/contexts/VideoContext", () => ({
  useVideoContext: () => ({ subtitleTracks: [], audioTracks: [] }),
}));
jest.mock("@/components/video-player/controls/contexts/PlayerContext", () => ({
  usePlayerContext: () => ({
    playerRef: { current: null },
    item: {},
    mediaSource: null,
    isVideoLoaded: true,
    tracksReady: true,
    downloadedItem: mockDownloadedItem,
  }),
  usePlayerControls: () => ({
    getSubtitleTracks: async () => null,
    getAudioTracks: async () => null,
    setSubtitleTrack: () => {},
    setAudioTrack: () => {},
    disableSubtitles: () => {},
  }),
}));
jest.mock(
  "@/providers/NetworkStatusProvider",
  () => jest.requireActual("@/test-utils/appProviders").networkStatusModule,
);
jest.mock("@/providers/DownloadProvider", () => ({
  useDownload: () => ({
    ...jest
      .requireActual("@/test-utils/appProviders")
      .downloadModule.useDownload(),
    getDownloadedItemById: (id: string) => mockDownloads[id],
  }),
}));
jest.mock(
  "@/providers/GlobalModalProvider",
  () => jest.requireActual("@/test-utils/appProviders").globalModalModule,
);
jest.mock("@/hooks/useOrientation", () => ({
  useOrientation: () => ({ isLandscape: false, orientation: 1 }),
}));
jest.mock("@expo/vector-icons", () => ({
  Ionicons: ({ name }: { name: string }) =>
    jest
      .requireActual("react")
      .createElement(jest.requireActual("react-native").Text, null, name),
}));

const RUNTIME = 1440 * 10_000_000;
const video = { Type: "Video" as const, Index: 0, Codec: "h264" };
const audio = {
  Type: "Audio" as const,
  Index: 1,
  Language: "eng",
  Codec: "aac",
};
const subtitle = (Index: number, Language: string) => ({
  Type: "Subtitle" as const,
  Index,
  Language,
  Codec: "subrip",
  DisplayTitle: `${Language} - SUBRIP`,
});
// One release of a show: every episode has the same tracks, subtitles off by
// default.
const release = (Id: string): MediaSourceInfo => ({
  Id,
  Name: "1080p",
  DefaultAudioStreamIndex: 1,
  DefaultSubtitleStreamIndex: -1,
  MediaStreams: [video, audio, subtitle(2, "eng"), subtitle(3, "fre")],
});
const episode = (Id: string): BaseItemDto => ({
  Id,
  Name: Id,
  Type: "Episode",
  SeriesId: "series-1",
  RunTimeTicks: RUNTIME,
  MediaSources: [release(`${Id}-source`)],
});

const advanceFrom = async (route: Record<string, string>) => {
  mockParams = {
    itemId: "ep1",
    bitrateValue: "",
    playbackPosition: "",
    ...route,
  };
  mockHeaderProps = null;
  await render(
    <Controls
      item={episode("ep1") as any}
      mediaSource={release("ep1-source") as any}
      isPlaying={true}
      isBuffering={false}
      showControls={true}
      setShowControls={() => {}}
      togglePlay={() => {}}
      play={() => {}}
      pause={() => {}}
      seek={() => {}}
      progress={makeSharedValue(60_000) as any}
      isSeeking={makeSharedValue(false) as any}
      cacheProgress={makeSharedValue(0) as any}
    />,
    { wrapper: JotaiQueryWrapper },
  );
  await waitFor(() => expect(mockHeaderProps?.nextItem).toBeTruthy());
  mockSetParams.mockClear();
  await act(async () => {
    mockHeaderProps.goToNextItem({ isAutoPlay: true });
  });
  return mockSetParams.mock.calls[0]?.[0] as Record<string, string>;
};

beforeEach(() => {
  mockOffline = true;
  mockDownloadedItem = null;
  mockDownloads = {};
  mockNextItem = episode("ep2");
  mockSetParams.mockClear();
  mockReplace.mockClear();
});

test("TV can turn off subtitles before the track list is ready", async () => {
  const onSubtitleIndexChange = jest.fn();
  await render(
    <TVControls
      item={episode("ep1")}
      mediaSource={release("ep1-source")}
      isPlaying={true}
      showControls={true}
      setShowControls={() => {}}
      togglePlay={() => {}}
      play={() => {}}
      pause={() => {}}
      seek={() => {}}
      progress={makeSharedValue(0) as unknown as SharedValue<number>}
      isSeeking={makeSharedValue(false) as unknown as SharedValue<boolean>}
      cacheProgress={makeSharedValue(0) as unknown as SharedValue<number>}
      subtitleIndex={3}
      onSubtitleIndexChange={onSubtitleIndexChange}
    />,
    { wrapper: JotaiQueryWrapper },
  );
  await fireEvent.press(screen.getByText("text"));

  const sheet = store.get(tvSubtitleModalAtom);
  expect(sheet?.subtitleTracks).toEqual([]);
  await act(async () => sheet?.onDisableSubtitles?.());
  expect(onSubtitleIndexChange).toHaveBeenCalledWith(-1);
});

describe("Controls, moving to the next episode", () => {
  // A download opens with no track in its route: the record says which ones
  // play, and the player shows them. The next episode was handed the route's
  // blank instead, and played without the subtitles the viewer had on.
  test("carries the subtitle a download plays on to the next one", async () => {
    mockDownloadedItem = {
      userData: {
        audioStreamIndex: 1,
        subtitleStreamIndex: 3,
        isTranscoded: false,
      },
    };

    const next = await advanceFrom({
      offline: "true",
      audioIndex: "",
      subtitleIndex: "",
    });

    expect(next).toEqual(
      expect.objectContaining({ itemId: "ep2", subtitleIndex: "3" }),
    );
  });

  test("carries a track picked in the route over the download's", async () => {
    mockDownloadedItem = {
      userData: {
        audioStreamIndex: 1,
        subtitleStreamIndex: 3,
        isTranscoded: false,
      },
    };

    const next = await advanceFrom({
      offline: "true",
      audioIndex: "1",
      subtitleIndex: "-1",
    });

    expect(next).toEqual(
      expect.objectContaining({ itemId: "ep2", subtitleIndex: "-1" }),
    );
  });

  // Online, a blank route is no selection to carry: the next episode starts
  // on its own default.
  test("carries nothing from a blank route online", async () => {
    mockOffline = false;
    mockNextItem = {
      ...episode("ep2"),
      MediaSources: [
        { ...release("ep2-source"), DefaultSubtitleStreamIndex: 2 },
      ],
    };

    const next = await advanceFrom({ audioIndex: "", subtitleIndex: "" });

    expect(next).toEqual(
      expect.objectContaining({ itemId: "ep2", subtitleIndex: "2" }),
    );
  });
  // The next episode was downloaded as the second server version, a remux
  // with an extra audio track: its subtitles are numbered one higher than on
  // the first version, which the carry-over used to be resolved against.
  describe("when the next download is another version", () => {
    const remux: MediaSourceInfo = {
      Id: "ep2-remux",
      Name: "2160p",
      DefaultAudioStreamIndex: 1,
      DefaultSubtitleStreamIndex: -1,
      MediaStreams: [
        video,
        audio,
        { ...audio, Index: 2, Codec: "truehd" },
        subtitle(3, "eng"),
        subtitle(4, "fre"),
      ],
    };

    beforeEach(() => {
      mockNextItem = {
        ...episode("ep2"),
        MediaSources: [release("ep2-source"), remux],
      };
    });

    test("resolves the carry-over on the file it plays", async () => {
      mockDownloadedItem = {
        userData: {
          audioStreamIndex: 1,
          subtitleStreamIndex: 3,
          isTranscoded: false,
        },
      };
      mockDownloads = {
        ep2: {
          mediaSource: remux,
          userData: {
            audioStreamIndex: 1,
            subtitleStreamIndex: 3,
            isTranscoded: false,
          },
        },
      };

      const next = await advanceFrom({
        offline: "true",
        audioIndex: "",
        subtitleIndex: "",
      });

      expect(next).toEqual(
        expect.objectContaining({
          mediaSourceId: "ep2-remux",
          subtitleIndex: "4",
        }),
      );
    });

    // Nothing names the episode playing's tracks, so nothing carries over:
    // the file plays the tracks its download recorded.
    test("keeps the tracks the download recorded when nothing carries over", async () => {
      mockDownloads = {
        ep2: {
          mediaSource: remux,
          userData: {
            audioStreamIndex: 2,
            subtitleStreamIndex: 4,
            isTranscoded: false,
          },
        },
      };

      const next = await advanceFrom({
        offline: "true",
        audioIndex: "",
        subtitleIndex: "",
      });

      expect(next).toEqual(
        expect.objectContaining({
          mediaSourceId: "ep2-remux",
          audioIndex: "2",
          subtitleIndex: "4",
        }),
      );
    });
  });

  describe("playbackEnded autoplay fallback", () => {
    test("mobile Controls auto-advances once on playbackEnded even with >1s remaining", async () => {
      mockParams = { itemId: "ep1", bitrateValue: "", playbackPosition: "" };
      const rendered = await render(
        <Controls
          item={episode("ep1") as any}
          mediaSource={release("ep1-source") as any}
          isPlaying={true}
          isBuffering={false}
          showControls={false}
          setShowControls={() => {}}
          togglePlay={() => {}}
          play={() => {}}
          pause={() => {}}
          seek={() => {}}
          progress={makeSharedValue(60_000) as any}
          isSeeking={makeSharedValue(false) as any}
          cacheProgress={makeSharedValue(0) as any}
          playbackEnded={true}
        />,
        { wrapper: JotaiQueryWrapper },
      );

      await waitFor(() => expect(mockSetParams).toHaveBeenCalledTimes(1));
      expect(mockSetParams).toHaveBeenCalledWith(
        expect.objectContaining({ itemId: "ep2" }),
      );

      await rendered.rerender(
        <Controls
          item={episode("ep1") as any}
          mediaSource={release("ep1-source") as any}
          isPlaying={false}
          isBuffering={false}
          showControls={false}
          setShowControls={() => {}}
          togglePlay={() => {}}
          play={() => {}}
          pause={() => {}}
          seek={() => {}}
          progress={makeSharedValue(60_000) as any}
          isSeeking={makeSharedValue(false) as any}
          cacheProgress={makeSharedValue(0) as any}
          playbackEnded={true}
        />,
      );
      expect(mockSetParams).toHaveBeenCalledTimes(1);
    });

    test("mobile Controls respects autoPlayNextEpisode=false on playbackEnded", async () => {
      const { Wrapper } = createPerfWrapper((seeded) => {
        seeded.set(settingsAtom, { autoPlayNextEpisode: false });
      });
      mockParams = { itemId: "ep1", bitrateValue: "", playbackPosition: "" };
      await render(
        <Controls
          item={episode("ep1") as any}
          mediaSource={release("ep1-source") as any}
          isPlaying={true}
          isBuffering={false}
          showControls={false}
          setShowControls={() => {}}
          togglePlay={() => {}}
          play={() => {}}
          pause={() => {}}
          seek={() => {}}
          progress={makeSharedValue(60_000) as any}
          isSeeking={makeSharedValue(false) as any}
          cacheProgress={makeSharedValue(0) as any}
          playbackEnded={true}
        />,
        { wrapper: Wrapper },
      );

      await act(async () => {});
      expect(mockSetParams).not.toHaveBeenCalled();
    });

    test("canceling the countdown card hides it and prevents playbackEnded auto-advance", async () => {
      const { Wrapper } = createPerfWrapper((seeded) => {
        seeded.set(settingsAtom, { autoPlayNextEpisode: true });
      });
      mockParams = { itemId: "ep1", bitrateValue: "", playbackPosition: "" };
      const progress = makeSharedValue(1_435_000) as any;
      const baseProps = {
        item: episode("ep1"),
        mediaSource: release("ep1-source"),
        isPlaying: true,
        isBuffering: false,
        showControls: false,
        setShowControls: () => {},
        togglePlay: () => {},
        play: () => {},
        pause: () => {},
        seek: () => {},
        progress,
        isSeeking: makeSharedValue(false) as any,
        cacheProgress: makeSharedValue(0) as any,
      };
      const { rerender } = await render(
        <Controls {...baseProps} playbackEnded={false} />,
        { wrapper: Wrapper },
      );
      await act(async () => {
        progress.value = 1_436_000;
      });

      const cancelButton = await screen.findByTestId(
        "next-episode-cancel-button",
      );
      await fireEvent.press(cancelButton);

      expect(screen.queryByTestId("next-episode-countdown-card")).toBeNull();

      await rerender(<Controls {...baseProps} playbackEnded={true} />);
      await act(async () => {});
      expect(mockSetParams).not.toHaveBeenCalled();
    });

    test("does not flash the countdown card on initial mount or after switching to the next episode", async () => {
      const { Wrapper } = createPerfWrapper((seeded) => {
        seeded.set(settingsAtom, { autoPlayNextEpisode: true });
      });
      mockParams = { itemId: "ep1", bitrateValue: "", playbackPosition: "" };
      const progress = makeSharedValue(0) as any;
      const baseProps = {
        mediaSource: release("ep1-source"),
        isPlaying: true,
        isBuffering: false,
        showControls: false,
        setShowControls: () => {},
        togglePlay: () => {},
        play: () => {},
        pause: () => {},
        seek: () => {},
        progress,
        isSeeking: makeSharedValue(false) as any,
        cacheProgress: makeSharedValue(0) as any,
      };

      // Initial mount at 0:00 must never flash the countdown card.
      const { rerender } = await render(
        <Controls
          {...baseProps}
          item={episode("ep1")}
          isPlaybackReady={true}
        />,
        { wrapper: Wrapper },
      );
      expect(screen.queryByTestId("next-episode-countdown-card")).toBeNull();

      // Near the end of ep1, the countdown card appears normally.
      await act(async () => {
        progress.value = 1_436_000;
      });
      expect(
        await screen.findByTestId("next-episode-countdown-card"),
      ).toBeTruthy();

      // Switching in-place to ep2 (even before progress resets from ep1's tail
      // and while ep2 is still loading) immediately hides the card with no flash.
      mockNextItem = episode("ep3");
      await rerender(
        <Controls
          {...baseProps}
          item={episode("ep2")}
          mediaSource={undefined}
          isPlaybackReady={false}
        />,
      );
      expect(screen.queryByTestId("next-episode-countdown-card")).toBeNull();

      // Once ep2 resets progress and starts playing, the card remains hidden.
      await act(async () => {
        progress.value = 0;
      });
      await rerender(
        <Controls
          {...baseProps}
          item={episode("ep2")}
          mediaSource={release("ep2-source")}
          isPlaybackReady={true}
        />,
      );
      expect(screen.queryByTestId("next-episode-countdown-card")).toBeNull();

      await act(async () => {
        progress.value = 2_000;
      });
      expect(screen.queryByTestId("next-episode-countdown-card")).toBeNull();
    });

    test("TV Controls auto-advances on playbackEnded only when autoPlayNextEpisode is enabled", async () => {
      const { Wrapper: EnabledWrapper } = createPerfWrapper((seeded) => {
        seeded.set(settingsAtom, { autoPlayNextEpisode: true });
      });
      mockParams = { itemId: "ep1", bitrateValue: "", playbackPosition: "" };
      await render(
        <TVControls
          item={episode("ep1")}
          mediaSource={release("ep1-source")}
          isPlaying={true}
          showControls={false}
          setShowControls={() => {}}
          togglePlay={() => {}}
          play={() => {}}
          pause={() => {}}
          seek={() => {}}
          progress={makeSharedValue(60_000) as unknown as SharedValue<number>}
          isSeeking={makeSharedValue(false) as unknown as SharedValue<boolean>}
          cacheProgress={makeSharedValue(0) as unknown as SharedValue<number>}
          playbackEnded={true}
        />,
        { wrapper: EnabledWrapper },
      );

      await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
      expect(mockReplace).toHaveBeenCalledWith(
        expect.stringContaining("itemId=ep2"),
      );

      mockReplace.mockClear();
      const { Wrapper: DisabledWrapper } = createPerfWrapper((seeded) => {
        seeded.set(settingsAtom, { autoPlayNextEpisode: false });
      });
      await render(
        <TVControls
          item={episode("ep1")}
          mediaSource={release("ep1-source")}
          isPlaying={true}
          showControls={false}
          setShowControls={() => {}}
          togglePlay={() => {}}
          play={() => {}}
          pause={() => {}}
          seek={() => {}}
          progress={makeSharedValue(60_000) as unknown as SharedValue<number>}
          isSeeking={makeSharedValue(false) as unknown as SharedValue<boolean>}
          cacheProgress={makeSharedValue(0) as unknown as SharedValue<number>}
          playbackEnded={true}
        />,
        { wrapper: DisabledWrapper },
      );

      await act(async () => {});
      expect(mockReplace).not.toHaveBeenCalled();
    });

    test("TV Controls exposes Episodes, Chapters, Speed, Audio tools, and More options", async () => {
      mockOffline = false;
      const { Wrapper } = createPerfWrapper((seeded) => {
        seeded.set(settingsAtom, { autoPlayNextEpisode: true });
      });
      store.set(tvOptionModalAtom, null);
      const setPlaybackSpeed = jest.fn();
      const onZoomToggle = jest.fn();
      const onToggleTechnicalInfo = jest.fn();
      const onSetSleepTimer = jest.fn();
      const onCancelSleepTimer = jest.fn();
      const onAudioDelayChange = jest.fn();
      const onToggleMonoAudio = jest.fn();

      mockParams = { itemId: "ep1", bitrateValue: "", playbackPosition: "" };
      const episodeWithChapters: BaseItemDto = {
        ...episode("ep1"),
        SeriesId: "series-1",
        SeasonId: "season-1",
        ParentIndexNumber: 1,
        Chapters: [
          { Name: "Cold Open", StartPositionTicks: 0 },
          { Name: "Act 1", StartPositionTicks: 600_000_000 },
        ],
      };

      await render(
        <TVControls
          item={episodeWithChapters}
          mediaSource={release("ep1-source")}
          isPlaying={true}
          showControls={true}
          setShowControls={() => {}}
          togglePlay={() => {}}
          play={() => {}}
          pause={() => {}}
          seek={() => {}}
          progress={makeSharedValue(10_000) as unknown as SharedValue<number>}
          isSeeking={makeSharedValue(false) as unknown as SharedValue<boolean>}
          cacheProgress={makeSharedValue(0) as unknown as SharedValue<number>}
          playbackSpeed={1}
          setPlaybackSpeed={setPlaybackSpeed}
          isZoomedToFill={false}
          onZoomToggle={onZoomToggle}
          showTechnicalInfo={false}
          onToggleTechnicalInfo={onToggleTechnicalInfo}
          getTechnicalInfo={async () => ({}) as any}
          sleepTimerMinutes={null}
          onSetSleepTimer={onSetSleepTimer}
          onCancelSleepTimer={onCancelSleepTimer}
          audioDelay={0}
          onAudioDelayChange={onAudioDelayChange}
          monoAudioEnabled={false}
          onToggleMonoAudio={onToggleMonoAudio}
          onBitrateChange={() => {}}
        />,
        { wrapper: Wrapper },
      );

      expect(screen.getByTestId("tv-controls-back")).toBeTruthy();
      expect(screen.getByTestId("tv-controls-zoom")).toBeTruthy();
      expect(screen.getByTestId("tv-controls-quality")).toBeTruthy();
      expect(screen.getByTestId("tv-controls-episodes")).toBeTruthy();
      expect(screen.getByTestId("tv-controls-chapters")).toBeTruthy();
      expect(screen.getByTestId("tv-controls-audio")).toBeTruthy();
      expect(screen.getByTestId("tv-controls-speed")).toBeTruthy();
      expect(screen.getByTestId("tv-controls-more")).toBeTruthy();

      await fireEvent.press(screen.getByTestId("tv-controls-speed"));
      const speedModal = store.get(tvOptionModalAtom);
      expect(speedModal?.options.map((option) => option.value)).toEqual([
        0.5, 0.75, 1, 1.25, 1.5, 2, 3,
      ]);
      speedModal?.onSelect(1.5);
      expect(setPlaybackSpeed).toHaveBeenCalledWith(1.5, expect.anything());

      await fireEvent.press(screen.getByTestId("tv-controls-audio"));
      const audioModal = store.get(tvOptionModalAtom);
      expect(
        audioModal?.options.some(
          (option) => option.value?.kind === "audio_sync",
        ),
      ).toBe(true);
      expect(
        audioModal?.options.some(
          (option) => option.value?.kind === "mono_audio",
        ),
      ).toBe(true);
      audioModal?.onSelect({ kind: "mono_audio" });
      expect(onToggleMonoAudio).toHaveBeenCalledTimes(1);

      await fireEvent.press(screen.getByTestId("tv-controls-more"));
      const moreModal = store.get(tvOptionModalAtom);
      expect(moreModal?.options.map((option) => option.value)).toEqual([
        "skip_intro_outro",
        "sleep_timer",
        "zoom_to_fill",
        "technical_info",
      ]);
      moreModal?.onSelect("zoom_to_fill");
      expect(onZoomToggle).toHaveBeenCalledTimes(1);
      moreModal?.onSelect("technical_info");
      expect(onToggleTechnicalInfo).toHaveBeenCalledTimes(1);
      await act(async () => {
        moreModal?.onSelect("skip_intro_outro");
      });
      await waitFor(() =>
        expect(screen.getByTestId("tv-skip-intro-outro-overlay")).toBeTruthy(),
      );
      await fireEvent.press(screen.getByTestId("tv-skip-intro-outro-close"));

      await fireEvent.press(screen.getByTestId("tv-controls-episodes"));
      await waitFor(() =>
        expect(screen.getByTestId("tv-episode-shelf-overlay")).toBeTruthy(),
      );
      store.set(tvOptionModalAtom, null);
    });
  });
});
