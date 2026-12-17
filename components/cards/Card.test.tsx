import { render, screen } from "@testing-library/react-native";
import { Card } from "./Card";
import {
  CARD_BELOW_TEXT_HEIGHT,
  CARD_LAYOUTS,
  cardRowHeight,
} from "./CardData";

let lastArtworkProps: Record<string, unknown> | null = null;
let renderedGradient = false;

jest.mock("./CardArtwork", () => ({
  CardArtwork: (props: Record<string, unknown>) => {
    lastArtworkProps = props;
    return null;
  },
}));

jest.mock("expo-linear-gradient", () => ({
  LinearGradient: () => {
    renderedGradient = true;
    return null;
  },
}));

beforeEach(() => {
  lastArtworkProps = null;
  renderedGradient = false;
});

describe("Card below-artwork layout", () => {
  test("places title and subtitle below artwork by default with edgeProgress", async () => {
    await render(
      <Card
        card={{
          id: "movie-1",
          title: "Interstellar",
          subtitle: "2014",
          progress: 0.45,
        }}
        kind='portrait'
        onPress={() => {}}
      />,
    );

    expect(screen.getByText("Interstellar")).toBeTruthy();
    expect(screen.getByText("2014")).toBeTruthy();
    expect(renderedGradient).toBe(false);
    expect(lastArtworkProps?.edgeProgress).toBe(true);
  });

  test("still supports explicit textPlacement='over' with gradient scrim", async () => {
    await render(
      <Card
        card={{
          id: "movie-2",
          title: "Dune",
          subtitle: "2021",
          progress: 0.25,
        }}
        kind='portrait'
        textPlacement='over'
        onPress={() => {}}
      />,
    );

    expect(screen.getByText("Dune")).toBeTruthy();
    expect(renderedGradient).toBe(true);
    expect(lastArtworkProps?.edgeProgress).toBe(false);
  });

  test("reserves below-artwork text height in cardRowHeight by default", () => {
    const portraitArtwork =
      CARD_LAYOUTS.portrait.cardWidth / CARD_LAYOUTS.portrait.aspectRatio +
      CARD_LAYOUTS.portrait.verticalPadding * 2;
    expect(cardRowHeight("portrait")).toBeCloseTo(
      portraitArtwork + CARD_BELOW_TEXT_HEIGHT,
    );
    expect(cardRowHeight("portrait", "over")).toBeCloseTo(portraitArtwork);
  });
});
