import { fireEvent, render, screen } from "@testing-library/react-native";
import { appRouter } from "@/test-utils/stubModules";
import PersonPoster from "./PersonPoster";

let mockSegments = ["(auth)", "(tabs)", "(more)"];

jest.mock("expo-router", () => ({ useSegments: () => mockSegments }));
jest.mock(
  "@/hooks/useAppRouter",
  () => jest.requireActual("@/test-utils/stubModules").appRouterModule,
);
jest.mock("@/hooks/useSeerr", () => ({
  useSeerr: () => ({ seerrApi: { imageProxy: (p: string) => `proxy:${p}` } }),
}));
jest.mock("@/components/posters/Poster", () => ({
  __esModule: true,
  default: () => null,
}));

beforeEach(() => {
  mockSegments = ["(auth)", "(tabs)", "(more)"];
});

describe("PersonPoster", () => {
  test("renders and pushes the root seerr person page", async () => {
    await render(<PersonPoster id='42' name='Ada Actor' />);

    await fireEvent.press(screen.getByText("Ada Actor"));

    expect(appRouter.push).toHaveBeenCalledWith("/(auth)/seerr/person/42");
  });

  test("renders on secondary root routes outside tabs", async () => {
    mockSegments = ["(auth)", "seerr", "page"];
    await render(<PersonPoster id='42' name='Ada Actor' />);

    await fireEvent.press(screen.getByText("Ada Actor"));

    expect(appRouter.push).toHaveBeenCalledWith("/(auth)/seerr/person/42");
  });
});
