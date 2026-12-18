import { getUserApi } from "@jellyfin/sdk/lib/utils/api";
import {
  getSharedJellyfinClient,
  isAccountPrivate,
  normalizeServerUrl,
} from "@/utils/multiServer";
import { getPreviousServers } from "@/utils/secureCredentials";
import { PROBE_TIMEOUT_MS } from "./checkServer";
import { createApiWithCustomHeaders } from "./createApi";

export interface LoginUser {
  name: string;
  hasPassword: boolean;
}

/** Never use the current session's token to ask a newly entered server. */
export async function getPublicLoginUsers(
  serverUrl: string,
  signal: AbortSignal,
): Promise<LoginUser[]> {
  const api = createApiWithCustomHeaders(getSharedJellyfinClient(), serverUrl);
  const { data } = await getUserApi(api).getPublicUsers({
    signal,
    timeout: PROBE_TIMEOUT_MS,
  });
  if (!Array.isArray(data)) return [];

  // The server can advertise an account that was hidden on this device.
  const url = normalizeServerUrl(serverUrl);
  const privateAccounts = getPreviousServers()
    .filter(
      (server) =>
        normalizeServerUrl(server.address) === url ||
        normalizeServerUrl(server.localNetworkConfig?.localUrl) === url,
    )
    .flatMap((server) =>
      (server.accounts ?? []).filter((account) =>
        isAccountPrivate(server, account),
      ),
    );
  const users = new Map<string, LoginUser>();
  for (const user of data) {
    const name = typeof user?.Name === "string" ? user.Name.trim() : "";
    if (!name || user.Policy?.IsHidden || user.Policy?.IsDisabled) continue;
    const key = name.toLowerCase();
    if (
      users.has(key) ||
      privateAccounts.some(
        (account) =>
          (user.Id && account.userId === user.Id) ||
          account.username?.toLowerCase() === key,
      )
    )
      continue;
    users.set(key, { name, hasPassword: user.HasPassword === true });
  }
  return [...users.values()];
}
