import { fireEvent, render, screen } from "@testing-library/react-native";
import {
  SearchFilterChips,
  type SearchFilterOption,
} from "./SearchFilterChips";

const sampleOptions: SearchFilterOption[] = [
  { id: "movies", label: "Movies", count: 4 },
  { id: "series", label: "Series", count: 2 },
  { id: "episodes", label: "Episodes", count: 0 },
];

describe("SearchFilterChips", () => {
  test("renders only categories with results and toggles selection on press", async () => {
    const onToggle = jest.fn();
    await render(
      <SearchFilterChips
        options={sampleOptions}
        selected={["movies"]}
        onToggle={onToggle}
      />,
    );

    expect(screen.getByTestId("search-chip-movies")).toBeTruthy();
    expect(screen.getByTestId("search-chip-series")).toBeTruthy();
    expect(screen.queryByTestId("search-chip-episodes")).toBeNull();

    fireEvent.press(screen.getByTestId("search-chip-series"));
    expect(onToggle).toHaveBeenCalledWith("series");
  });

  test("hides filter strip when fewer than two categories have results", async () => {
    await render(
      <SearchFilterChips
        options={[{ id: "movies", label: "Movies", count: 3 }]}
        selected={[]}
        onToggle={jest.fn()}
      />,
    );

    expect(screen.queryByTestId("search-chip-movies")).toBeNull();
  });
});
