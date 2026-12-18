import axios from "axios";
import MockAdapter from "axios-mock-adapter";
import { setJellyfinHeaders } from "@/test-utils/customHeaders";
import { clearMmkv } from "@/test-utils/mmkv";
import { storage } from "@/utils/mmkv";
import { getPublicLoginUsers } from "./publicUsers";

jest.mock("@/utils/customHeaders", () =>
  jest.requireActual("@/test-utils/customHeaders").customHeadersModule(),
);

const server = "https://media.example.org/jellyfin";
const endpoint = `${server}/Users/Public`;

function intercept(response: unknown) {
  const instance = axios.create();
  const mock = new MockAdapter(instance, { onNoMatch: "throwException" });
  mock.onGet(endpoint).reply(200, response);
  jest.spyOn(axios, "create").mockReturnValueOnce(instance);
  return mock;
}

afterEach(() => {
  jest.restoreAllMocks();
  clearMmkv();
  setJellyfinHeaders();
});

test("queries only the target server's public endpoint using its proxy headers without a saved token", async () => {
  storage.set("token", "other-session-token");
  setJellyfinHeaders({ "X-Proxy": "media" }, server);
  const mock = intercept([
    { Id: "u", Name: " Alice ", HasPassword: true },
    { Name: "ALICE" },
    { Name: "Bob", HasPassword: false },
    { Name: " " },
    {},
    null,
    { Name: "disabled", Policy: { IsDisabled: true } },
    { Name: "hidden", Policy: { IsHidden: true } },
  ]);
  const { signal } = new AbortController();
  expect(await getPublicLoginUsers(server, signal)).toEqual([
    { name: "Alice", hasPassword: true },
    { name: "Bob", hasPassword: false },
  ]);
  expect(mock.history.get).toHaveLength(1);
  const request = mock.history.get[0];
  expect(request.url).toBe(endpoint);
  expect(request.headers?.["X-Proxy"]).toBe("media");
  expect(JSON.stringify(request.headers)).not.toContain("other-session-token");
  expect(request.signal).toBe(signal);
});

test("omits accounts marked private on this device without hiding users of other servers", async () => {
  storage.set(
    "previousServers",
    JSON.stringify([
      {
        address: `${server}/`,
        accounts: [{ username: "old name", userId: "1", isPrivate: true }],
      },
      {
        address: "https://external.example.org",
        localNetworkConfig: { localUrl: server },
        accounts: [{ username: "Carol", userId: "3", isPrivate: true }],
      },
      {
        address: "https://other.example.org",
        accounts: [{ username: "Bob", userId: "2", isPrivate: true }],
      },
    ]),
  );
  intercept([
    { Id: "1", Name: "Alice" },
    { Id: "2", Name: "Bob" },
    { Name: "CAROL" },
  ]);
  expect(
    await getPublicLoginUsers(server, new AbortController().signal),
  ).toEqual([{ name: "Bob", hasPassword: false }]);
});

test("a proxy sign-in page is not a user list", async () => {
  intercept("<html>Login</html>");
  expect(
    await getPublicLoginUsers(server, new AbortController().signal),
  ).toEqual([]);
});
