import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { createStore, Provider } from "jotai";
import { Platform } from "react-native";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import { makeApi } from "@/test-utils/jellyfinApi";
import { AddToFavorites } from "./AddToFavorites";

jest.mock("@/providers/JellyfinProvider", () =>
  jest.requireActual("@/test-utils/realSessionAtoms"),
);

// The default icon double draws nothing. Expose the actual glyph and tint
// the header sends to the Android font renderer.
jest.mock("@expo/vector-icons", () => {
  const { Text } = jest.requireActual("react-native");
  return {
    Ionicons: ({ name, color }: { name: string; color: string }) => (
      <Text style={{ color }}>{name}</Text>
    ),
  };
});

afterEach(() => jest.restoreAllMocks());

it("visibly fills and clears the Android heart when the header button is pressed", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  const api = makeApi();
  api.mock.onPost(/\/UserFavoriteItems\//).reply(200, { IsFavorite: true });
  api.mock.onDelete(/\/UserFavoriteItems\//).reply(200, { IsFavorite: false });
  const store = createStore();
  store.set(apiAtom, api);
  store.set(userAtom, { Id: "user" });
  const client = new QueryClient({
    defaultOptions: { mutations: { gcTime: Number.POSITIVE_INFINITY } },
  });
  await render(
    <Provider store={store}>
      <QueryClientProvider client={client}>
        <AddToFavorites item={{ Id: "film" }} />
      </QueryClientProvider>
    </Provider>,
  );
  const outline = screen.getByText("heart-outline").props.style.color;
  await fireEvent.press(
    screen.getByRole("button", {
      name: "music.track_options.add_to_favorites",
    }),
  );
  expect((await screen.findByText("heart")).props.style.color).not.toBe(
    outline,
  );
  await waitFor(() => expect(api.mock.history.post).toHaveLength(1));
  await fireEvent.press(
    screen.getByRole("button", {
      name: "music.track_options.remove_from_favorites",
    }),
  );
  expect(await screen.findByText("heart-outline")).toBeTruthy();
  expect(api.mock.history.delete).toHaveLength(1);
});
