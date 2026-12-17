import type { Api, Jellyfin } from "@jellyfin/sdk";
import {
  ALL_SERVERS_FILTER,
  authenticateAndSaveServer,
  buildCompositeItemId,
  buildServerSessionKey,
  fetchAcrossServers,
  filterFederatedItemsByServer,
  filterPublicServerEntries,
  filterPublicServers,
  flattenSavedServerEntries,
  resolveConnectedServers,
  type ServerSession,
} from "@/utils/multiServer";
import type { SavedServer } from "@/utils/secureCredentials";

const mockGetAccountCredential = jest.fn();
const mockSaveAccountCredential = jest.fn();
const mockCreateApiWithCustomHeaders = jest.fn();
const mockAuthenticateUserByName = jest.fn();

jest.mock("@/utils/secureCredentials", () => ({
  getAccountCredential: (...args: unknown[]) =>
    mockGetAccountCredential(...args),
  saveAccountCredential: (...args: unknown[]) =>
    mockSaveAccountCredential(...args),
}));

jest.mock("@/utils/jellyfin/createApi", () => ({
  createApiWithCustomHeaders: (...args: unknown[]) =>
    mockCreateApiWithCustomHeaders(...args),
}));

jest.mock("@jellyfin/sdk/lib/utils/api", () => ({
  getAuthenticationApi: () => ({
    authenticateUserByName: (...args: unknown[]) =>
      mockAuthenticateUserByName(...args),
  }),
}));

jest.mock("@/utils/device", () => ({
  getDeviceName: () => "Test Phone",
  getOrSetDeviceId: () => "device-1",
}));

const fakeJellyfin = {} as Jellyfin;

beforeEach(() => {
  mockGetAccountCredential.mockReset();
  mockSaveAccountCredential.mockReset();
  mockCreateApiWithCustomHeaders.mockReset();
  mockAuthenticateUserByName.mockReset();
  mockCreateApiWithCustomHeaders.mockImplementation(
    (_jf: unknown, serverUrl: string, token?: string) =>
      ({ basePath: serverUrl, accessToken: token }) as unknown as Api,
  );
});

describe("multiServer", () => {
  test("resolveConnectedServers puts current server first, skips protected accounts, and deduplicates by URL", async () => {
    const currentApi = {
      basePath: "https://media1.example.com/",
      accessToken: "token-1",
    } as unknown as Api;
    const currentUser = { Id: "user-1", Name: "Alice" };

    mockGetAccountCredential.mockImplementation(
      async (url: string, userId: string) => {
        if (url === "https://media2.example.com" && userId === "user-2b") {
          return {
            serverUrl: url,
            serverName: "Hills 2",
            token: "token-2b",
            userId: "user-2b",
            username: "Bob",
            savedAt: 200,
            securityType: "none",
          };
        }
        return null;
      },
    );

    const sessions = await resolveConnectedServers({
      currentApi,
      currentUser,
      jellyfinClient: fakeJellyfin,
      savedServers: [
        {
          address: "https://media1.example.com",
          name: "Hills 1",
          accounts: [
            {
              userId: "user-1",
              username: "Alice",
              securityType: "none",
              savedAt: 100,
            },
          ],
        },
        {
          address: "https://media2.example.com",
          name: "Hills 2",
          accounts: [
            {
              userId: "user-2a",
              username: "Locked",
              securityType: "pin",
              savedAt: 300,
            },
            {
              userId: "user-2b",
              username: "Bob",
              securityType: "none",
              savedAt: 200,
            },
          ],
        },
      ],
    });

    expect(sessions).toHaveLength(2);
    expect(sessions[0]).toMatchObject({
      serverName: "Hills 1",
      userId: "user-1",
      isCurrent: true,
    });
    expect(sessions[1]).toMatchObject({
      serverName: "Hills 2",
      userId: "user-2b",
      isCurrent: false,
    });
  });

  test("resolveConnectedServers treats different users on the same server URL as distinct servers", async () => {
    const currentApi = {
      basePath: "https://shared.example.com",
      accessToken: "token-alice",
    } as unknown as Api;
    const currentUser = { Id: "user-alice", Name: "Alice" };

    mockGetAccountCredential.mockImplementation(
      async (url: string, userId: string) => {
        if (url === "https://shared.example.com" && userId === "user-bob") {
          return {
            serverUrl: url,
            serverName: "Home NAS",
            token: "token-bob",
            userId: "user-bob",
            username: "Bob",
            savedAt: 200,
            securityType: "none",
          };
        }
        if (url === "https://shared.example.com" && userId === "user-secret") {
          return {
            serverUrl: url,
            serverName: "Home NAS",
            token: "token-secret",
            userId: "user-secret",
            username: "Secret",
            savedAt: 300,
            securityType: "none",
          };
        }
        return null;
      },
    );

    const savedServers = [
      {
        address: "https://shared.example.com",
        name: "Home NAS",
        accounts: [
          {
            userId: "user-alice",
            username: "Alice",
            securityType: "none" as const,
            savedAt: 100,
          },
          {
            userId: "user-bob",
            username: "Bob",
            securityType: "none" as const,
            savedAt: 200,
          },
          {
            userId: "user-secret",
            username: "Secret",
            securityType: "none" as const,
            savedAt: 300,
            isPrivate: true,
          },
        ],
      },
    ];

    const allEntries = flattenSavedServerEntries(savedServers);
    expect(allEntries).toHaveLength(3);
    const publicEntries = filterPublicServerEntries(allEntries);
    expect(publicEntries.map((entry) => entry.key)).toEqual([
      buildServerSessionKey("https://shared.example.com", "user-alice"),
      buildServerSessionKey("https://shared.example.com", "user-bob"),
    ]);

    const sessions = await resolveConnectedServers({
      currentApi,
      currentUser,
      savedServers,
      jellyfinClient: fakeJellyfin,
    });

    expect(sessions).toHaveLength(2);
    expect(sessions[0]).toMatchObject({
      key: buildServerSessionKey("https://shared.example.com", "user-alice"),
      serverName: "Home NAS (Alice)",
      userId: "user-alice",
      isCurrent: true,
    });
    expect(sessions[1]).toMatchObject({
      key: buildServerSessionKey("https://shared.example.com", "user-bob"),
      serverName: "Home NAS (Bob)",
      userId: "user-bob",
      isCurrent: false,
    });
    expect(mockGetAccountCredential).not.toHaveBeenCalledWith(
      "https://shared.example.com",
      "user-secret",
    );
  });

  test("resolveConnectedServers and filterPublicServers hide private servers by default", async () => {
    const currentApi = {
      basePath: "https://public.example.com",
      accessToken: "token-pub",
    } as unknown as Api;
    const currentUser = { Id: "user-1", Name: "Alice" };

    const savedServers = [
      {
        address: "https://public.example.com",
        name: "Public Media",
        accounts: [
          {
            userId: "user-1",
            username: "Alice",
            securityType: "none" as const,
            savedAt: 100,
          },
        ],
      },
      {
        address: "https://secret.example.com",
        name: "Secret Media",
        isPrivate: true,
        accounts: [
          {
            userId: "user-2",
            username: "SecretUser",
            securityType: "none" as const,
            savedAt: 200,
          },
        ],
      },
    ];

    expect(filterPublicServers(savedServers)).toHaveLength(1);
    expect(filterPublicServers(savedServers)[0].address).toBe(
      "https://public.example.com",
    );

    const sessions = await resolveConnectedServers({
      currentApi,
      currentUser,
      savedServers,
      jellyfinClient: fakeJellyfin,
    });

    expect(sessions).toHaveLength(1);
    expect(sessions[0].serverUrl).toBe("https://public.example.com");
    expect(mockGetAccountCredential).not.toHaveBeenCalledWith(
      "https://secret.example.com",
      "user-2",
    );
  });

  test("fetchAcrossServers isolates offline server failures and keeps composite IDs unique", async () => {
    const serverA: ServerSession = {
      key: buildServerSessionKey("https://a.example.com", "u1"),
      serverUrl: "https://a.example.com",
      serverName: "Server A",
      userId: "u1",
      username: "Alice",
      api: { basePath: "https://a.example.com" } as Api,
      isCurrent: true,
    };
    const serverB: ServerSession = {
      key: buildServerSessionKey("https://b.example.com", "u2"),
      serverUrl: "https://b.example.com",
      serverName: "Server B",
      userId: "u2",
      username: "Bob",
      api: { basePath: "https://b.example.com" } as Api,
      isCurrent: false,
    };
    const serverOffline: ServerSession = {
      key: buildServerSessionKey("https://offline.example.com", "u3"),
      serverUrl: "https://offline.example.com",
      serverName: "Offline",
      userId: "u3",
      username: "Cara",
      api: { basePath: "https://offline.example.com" } as Api,
      isCurrent: false,
    };

    const entries = await fetchAcrossServers(
      [serverA, serverOffline, serverB],
      async (server) => {
        if (server.serverName === "Offline") {
          throw new Error("ECONNREFUSED");
        }
        // Same item Id on two different servers must both survive.
        return [{ Id: "shared-id", Name: `Movie on ${server.serverName}` }];
      },
    );

    expect(entries).toHaveLength(2);
    expect(entries.map((entry) => entry.compositeId)).toEqual([
      buildCompositeItemId(serverA.key, "shared-id"),
      buildCompositeItemId(serverB.key, "shared-id"),
    ]);

    expect(
      filterFederatedItemsByServer(entries, ALL_SERVERS_FILTER),
    ).toHaveLength(2);
    expect(filterFederatedItemsByServer(entries, serverB.key)).toEqual([
      expect.objectContaining({ server: serverB }),
    ]);
  });

  test("authenticateAndSaveServer authenticates on isolated api and saves unlocked credential", async () => {
    mockAuthenticateUserByName.mockResolvedValue({
      data: {
        AccessToken: "new-token",
        User: { Id: "uid-9", Name: "Neo", PrimaryImageTag: "img-tag" },
      },
    });

    const saved = await authenticateAndSaveServer({
      serverUrl: "https://new.example.com",
      serverName: "New Media",
      username: " neo ",
      password: "secret",
      jellyfinClient: fakeJellyfin,
    });

    expect(saved).toEqual({
      serverUrl: "https://new.example.com",
      serverName: "New Media",
      userId: "uid-9",
      username: "Neo",
    });
    expect(mockSaveAccountCredential).toHaveBeenCalledWith(
      expect.objectContaining({
        serverUrl: "https://new.example.com",
        serverName: "New Media",
        token: "new-token",
        userId: "uid-9",
        username: "Neo",
        securityType: "none",
      }),
    );
  });

  test("temporarilyRevealedKeys exposes selected private servers in memory without altering persisted privacy", async () => {
    const savedServers: SavedServer[] = [
      {
        address: "https://public.example.com",
        name: "Public",
        accounts: [
          {
            userId: "u-pub",
            username: "Alice",
            securityType: "none",
            savedAt: 100,
          },
        ],
      },
      {
        address: "https://secret.example.com",
        name: "Secret",
        accounts: [
          {
            userId: "u-sec",
            username: "Shadow",
            securityType: "none",
            savedAt: 200,
            isPrivate: true,
          },
        ],
      },
    ];
    mockGetAccountCredential.mockResolvedValue({
      serverUrl: "https://secret.example.com",
      serverName: "Secret",
      token: "secret-token",
      userId: "u-sec",
      username: "Shadow",
      savedAt: 200,
      securityType: "none",
    });

    const secretKey = buildServerSessionKey(
      "https://secret.example.com",
      "u-sec",
    );
    const allEntries = flattenSavedServerEntries(savedServers);

    // Hidden by default (fresh boot / empty reveal list)
    expect(filterPublicServerEntries(allEntries)).toHaveLength(1);
    expect(filterPublicServers(savedServers)).toHaveLength(1);

    // Visible when temporarily revealed in memory
    const revealedEntries = filterPublicServerEntries(allEntries, [secretKey]);
    expect(revealedEntries.map((entry) => entry.key)).toContain(secretKey);
    expect(filterPublicServers(savedServers, [secretKey])).toHaveLength(2);

    const connected = await resolveConnectedServers({
      currentApi: {
        basePath: "https://public.example.com",
        accessToken: "pub-token",
      } as unknown as Api,
      currentUser: { Id: "u-pub", Name: "Alice" } as never,
      savedServers,
      temporarilyRevealedKeys: [secretKey],
      jellyfinClient: fakeJellyfin,
    });
    expect(connected.map((session) => session.key)).toEqual([
      buildServerSessionKey("https://public.example.com", "u-pub"),
      secretKey,
    ]);
  });
});
