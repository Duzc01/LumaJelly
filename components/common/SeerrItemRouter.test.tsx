import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { appRouter } from "@/test-utils/stubModules";
import { MediaType, type TvResult } from "@/utils/seerr/types";
import { TouchableSeerrRouter } from "./SeerrItemRouter";

let mockSegments = ["(auth)", "(tabs)", "(more)"];

jest.mock("expo-router", () => ({ useSegments: () => mockSegments }));
jest.mock(
  "@/hooks/useAppRouter",
  () => jest.requireActual("@/test-utils/stubModules").appRouterModule,
);

const RESULT = {
  id: 2190,
  mediaType: MediaType.TV,
  name: "South Park",
} as unknown as TvResult;

const renderRouter = () =>
  render(
    <TouchableSeerrRouter
      result={RESULT}
      mediaTitle='South Park'
      releaseYear={1997}
      canRequest={true}
      posterSrc=''
      mediaType={MediaType.TV}
    >
      <Text>Card</Text>
    </TouchableSeerrRouter>,
  );

beforeEach(() => {
  mockSegments = ["(auth)", "(tabs)", "(more)"];
});

describe("TouchableSeerrRouter", () => {
  test("renders and pushes the root seerr page", async () => {
    await renderRouter();

    await fireEvent.press(screen.getByText("Card"));

    expect(appRouter.push).toHaveBeenCalledWith({
      pathname: "/(auth)/seerr/page",
      params: expect.objectContaining({ mediaTitle: "South Park" }),
    });
  });

  test("renders on secondary root routes outside tabs", async () => {
    mockSegments = ["(auth)", "seerr", "page"];
    await renderRouter();

    await fireEvent.press(screen.getByText("Card"));

    expect(appRouter.push).toHaveBeenCalledWith({
      pathname: "/(auth)/seerr/page",
      params: expect.objectContaining({ mediaTitle: "South Park" }),
    });
  });
});
