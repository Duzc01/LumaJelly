import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { createStore, Provider } from "jotai";
import type { PropsWithChildren } from "react";
import { toast } from "sonner-native";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import { makeApi } from "@/test-utils/jellyfinApi";
import { useFavorite } from "./useFavorite";

jest.mock("@/providers/JellyfinProvider", () =>
  jest.requireActual("@/test-utils/realSessionAtoms"),
);

const movie: BaseItemDto = {
  Id: "movie",
  Type: "Movie",
  UserData: { Key: "movie", IsFavorite: false, Played: true },
};
const endpoint = /\/UserFavoriteItems\/movie\?userId=alice$/;

function setup() {
  const api = makeApi();
  const store = createStore();
  store.set(apiAtom, api);
  store.set(userAtom, { Id: "alice" });
  const client = new QueryClient({
    defaultOptions: {
      queries: { gcTime: Number.POSITIVE_INFINITY, retry: false },
      mutations: { gcTime: Number.POSITIVE_INFINITY },
    },
  });
  function wrapper({ children }: PropsWithChildren) {
    return (
      <Provider store={store}>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </Provider>
    );
  }
  const mount = (item = movie) =>
    renderHook(() => useFavorite(item), { wrapper });
  return { api, client, store, mount };
}

it("refreshes every favorite list when adding and removing through Jellyfin", async () => {
  const { api, client, mount } = setup();
  api.mock.onPost(endpoint).reply(200, { IsFavorite: true });
  api.mock.onDelete(endpoint).reply(200, { IsFavorite: false });
  const lists = [
    ["watching", "favorites", "server::alice"],
    ["hills-library-favorites", "library", "movies"],
    ["favorites", "see-all", "Movie"],
    ["home", "favorites", "movies"],
    ["library-items", "library", "items", ["IsFavorite"]],
    ["library-items", "library", "items", ["IsFavoriteOrLikes"]],
  ];
  const unfiltered = ["library-items", "library", "items", []];
  client.setQueryData(unfiltered, []);
  const { result } = await mount();
  for (const expected of [true, false]) {
    for (const key of lists) client.setQueryData(key, []);
    await act(() => result.current.toggleFavorite());
    await waitFor(() => expect(client.isMutating()).toBe(0));
    expect(result.current.isFavorite).toBe(expected);
    expect(
      lists.filter((key) => !client.getQueryState(key)?.isInvalidated),
    ).toEqual([]);
  }
  expect(client.getQueryState(unfiltered)?.isInvalidated).toBe(false);
  expect(api.mock.history.post).toHaveLength(1);
  expect(api.mock.history.delete).toHaveLength(1);
});

it("updates the online series detail and leaves the cast and downloads intact", async () => {
  const { api, client, mount } = setup();
  const series = { ...movie, Type: "Series" as const };
  const people = [{ Id: "actor" }];
  const seriesKey = ["series", movie.Id, false, 0];
  const offlineKey = ["series", movie.Id, true, 1];
  const peopleKey = ["item", movie.Id, "people"];
  client.setQueryData(seriesKey, series);
  client.setQueryData(offlineKey, series);
  client.setQueryData(peopleKey, people);
  api.mock.onPost(endpoint).reply(200, { IsFavorite: true });
  const { result } = await mount(series);
  await act(() => result.current.toggleFavorite());
  await waitFor(() => expect(client.isMutating()).toBe(0));
  expect(client.getQueryData(seriesKey)).toMatchObject({
    UserData: { IsFavorite: true, Played: true },
  });
  expect(client.getQueryData(offlineKey)).toEqual(series);
  expect(client.getQueryData(peopleKey)).toEqual(people);
});

it("keeps the new state when a long-press menu reopens with an older card", async () => {
  const { api, client, mount } = setup();
  api.mock.onPost(endpoint).reply(200, { IsFavorite: true });
  const menu = await mount();
  await act(() => menu.result.current.toggleFavorite());
  await menu.unmount();
  await waitFor(() => expect(client.isMutating()).toBe(0));
  const nextMenu = await mount();
  expect(nextMenu.result.current.isFavorite).toBe(true);
  expect(toast.success).toHaveBeenCalledTimes(1);
});

it("does not show another account's favorite for the same item id", async () => {
  const { api, client, mount, store } = setup();
  api.mock.onPost(endpoint).reply(200, { IsFavorite: true });
  const { result } = await mount();
  await act(() => result.current.toggleFavorite());
  await waitFor(() => expect(client.isMutating()).toBe(0));
  expect(result.current.isFavorite).toBe(true);
  await act(() => store.set(userAtom, { Id: "bob" }));
  expect(result.current.isFavorite).toBe(false);
});

it("does not write a late response into the next user's movie details", async () => {
  const { api, client, mount, store } = setup();
  let complete!: () => void;
  api.mock.onPost(endpoint).reply(
    () =>
      new Promise((resolve) => {
        complete = () => resolve([200, { IsFavorite: true }]);
      }),
  );
  const { result } = await mount();
  await act(() => result.current.toggleFavorite());
  await waitFor(() => expect(api.mock.history.post).toHaveLength(1));
  await act(() => store.set(userAtom, { Id: "bob" }));
  const itemKey = ["item", movie.Id, ["MediaSources"]];
  client.setQueryData(itemKey, movie);
  await act(() => complete());
  await waitFor(() => expect(client.isMutating()).toBe(0));
  expect(client.getQueryData(itemKey)).toEqual(movie);
  expect(client.getQueryState(itemKey)?.isInvalidated).toBe(false);
  expect(result.current.isFavorite).toBe(false);
  expect(toast.success).not.toHaveBeenCalled();
});

it("rolls back when Jellyfin reports that the movie is still not a favorite", async () => {
  const { api, client, mount } = setup();
  api.mock.onPost(endpoint).reply(200, { IsFavorite: false });
  const { result } = await mount();
  await act(() => result.current.toggleFavorite());
  await waitFor(() => expect(client.isMutating()).toBe(0));
  expect(result.current.isFavorite).toBe(false);
  expect(toast.error).toHaveBeenCalledTimes(1);
  expect(toast.success).not.toHaveBeenCalled();
});

it("shows the optimistic heart once, then rolls back and reports a failed write", async () => {
  const { api, client, mount } = setup();
  let rejectWrite!: () => void;
  api.mock.onPost(endpoint).reply(
    () =>
      new Promise((resolve) => {
        rejectWrite = () => resolve([500, {}]);
      }),
  );
  const { result } = await mount();
  await act(() => {
    result.current.toggleFavorite();
    result.current.toggleFavorite();
  });
  await waitFor(() => expect(result.current.isFavorite).toBe(true));
  expect(api.mock.history.post).toHaveLength(1);
  await act(() => rejectWrite());
  await waitFor(() => expect(client.isMutating()).toBe(0));
  expect(result.current.isFavorite).toBe(false);
  expect(toast.error).toHaveBeenCalledTimes(1);
});
