import { View } from "react-native";

/**
 * A ServerImage module double for specs and perf scenarios.
 * Decoding happens in native code, which Jest cannot see; the element stays
 * so its renders are counted, named after the URL it loads so an image can be
 * found by its artwork.
 */
const MockServerImage = Object.assign(
  (props: { source?: { uri?: string }; testID?: string }) => (
    <View testID={props.testID ?? `image ${props.source?.uri}`} {...props} />
  ),
  {
    prefetch: jest.fn(async () => true),
    clearDiskCache: jest.fn(async () => true),
    clearMemoryCache: jest.fn(async () => true),
    configureCache: jest.fn(),
  },
);

export const serverImageModule = {
  Image: MockServerImage,
  prefetchServerImage: jest.fn(async () => true),
};
