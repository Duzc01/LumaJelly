import {
  accessibilityLabel,
  background,
  frame,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client";
import { render } from "@testing-library/react-native";
import type React from "react";
import { View } from "react-native";
import { MediaSourceButton } from "@/components/MediaSourceButton";
import type { OptionGroup } from "@/components/PlatformDropdown";
import { clearMmkv } from "@/test-utils/mmkv";
import { stubReactNative } from "@/test-utils/reactNative";
import { getSeriesTrackMemory } from "@/utils/seriesTrackMemory";

// What the button hands the dropdown: the native label is the part under test.
let mockDropdownProps: {
  nativeLabel?: React.ReactNode;
  groups?: OptionGroup[];
} = {};
jest.mock("./PlatformDropdown", () => ({
  PlatformDropdown: (props: {
    nativeLabel?: React.ReactNode;
    groups?: OptionGroup[];
  }) => {
    mockDropdownProps = props;
    return null;
  },
}));
// The SwiftUI views stand in as views that keep what they were given.
jest.mock("@expo/ui/swift-ui", () => {
  const { View } = jest.requireActual("react-native");
  return {
    Image: (props: object) => <View testID='swiftui-image' {...props} />,
    ProgressView: (props: object) => (
      <View testID='swiftui-progress' {...props} />
    ),
  };
});
jest.mock("@/utils/atoms/settings", () => ({
  useSettings: () => ({
    settings: { rememberSubtitleSelections: true },
  }),
}));

const MOVIE: BaseItemDto = {
  Id: "movie-1",
  Type: "Movie",
  MediaSources: [{ Id: "source-1", MediaStreams: [] }],
};
const COLORS = { primary: "#7c3aed", text: "#ffffff" };

const renderButton = async (item?: BaseItemDto) => {
  await render(
    <MediaSourceButton
      item={item}
      selectedOptions={{} as never}
      onOptionsChange={jest.fn()}
      colors={COLORS}
    />,
  );
  return render(<View>{mockDropdownProps.nativeLabel}</View>);
};

beforeEach(() => {
  mockDropdownProps = {};
  clearMmkv();
  stubReactNative({ OS: "ios" });
});

describe("MediaSourceButton", () => {
  // A React Native trigger inside the SwiftUI menu is hosted in a view whose
  // frame both layout engines set, and the button could be left below its
  // place on the page. A label drawn by SwiftUI has nothing to be hosted.
  test("draws its label in SwiftUI on iOS: the list symbol on the poster's color", async () => {
    const { getByTestId } = await renderButton(MOVIE);

    const image = getByTestId("swiftui-image");
    expect(image.props.systemName).toBe("list.bullet");
    expect(image.props.color).toBe(COLORS.text);
    expect(image.props.modifiers).toEqual([
      frame({ width: 48, height: 48 }),
      background("#7c3aedb3", shapes.circle()),
      accessibilityLabel("item_card.media_options"),
    ]);
  });

  // The progress view stands for the button while it loads, so a screen
  // reader names it as the button, not as a bare progress indicator.
  test("shows a native progress view on that circle until the item is there", async () => {
    const { getByTestId, queryByTestId } = await renderButton(undefined);

    expect(queryByTestId("swiftui-image")).toBeNull();
    expect(getByTestId("swiftui-progress").props.modifiers).toEqual([
      frame({ width: 48, height: 48 }),
      background("#7c3aedb3", shapes.circle()),
      accessibilityLabel("item_card.media_options"),
    ]);
  });

  test("keeps its React Native trigger alone on Android", async () => {
    stubReactNative({ OS: "android" });
    await renderButton(MOVIE);

    expect(mockDropdownProps.nativeLabel).toBeUndefined();
  });

  test("pressing a subtitle option updates the pick and remembers it for the series", async () => {
    const episode: BaseItemDto = {
      Id: "ep-1",
      Type: "Episode",
      SeriesId: "series-1",
      MediaSources: [
        {
          Id: "source-1",
          MediaStreams: [
            {
              Type: "Subtitle",
              Index: 2,
              Language: "chi",
              Title: "简体中文",
            },
            {
              Type: "Subtitle",
              Index: 3,
              Language: "chi",
              Title: "繁體中文",
              IsDefault: true,
            },
          ],
        },
      ],
    };
    const onOptionsChange = jest.fn();
    await render(
      <MediaSourceButton
        item={episode}
        selectedOptions={
          {
            subtitleIndex: 3,
            mediaSource: episode.MediaSources?.[0],
          } as never
        }
        onOptionsChange={onOptionsChange}
        colors={COLORS}
      />,
    );

    const subtitleGroup = mockDropdownProps.groups?.find(
      (group) => group.title === "item_card.subtitles.label",
    );
    const simplified = subtitleGroup?.options.find(
      (option) => option.type === "radio" && option.value === 2,
    );
    expect(simplified).toBeDefined();
    simplified?.type === "radio" && simplified.onPress();

    expect(onOptionsChange).toHaveBeenCalledWith({ subtitleIndex: 2 });
    expect(getSeriesTrackMemory("series-1")).toMatchObject({
      subtitleLang: "chi",
      subtitleTitle: "简体中文",
      subtitleIndex: 2,
    });
  });
});
