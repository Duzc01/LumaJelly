import type { Api } from "@jellyfin/sdk";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ServerFilterChips } from "@/components/servers/ServerFilterChips";
import { ALL_SERVERS_FILTER, type ServerSession } from "@/utils/multiServer";

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
}));

const makeServer = (key: string, serverName: string): ServerSession => ({
  key,
  serverUrl: `https://${key}.example.com`,
  serverName,
  userId: `user-${key}`,
  username: "User",
  api: { basePath: `https://${key}.example.com` } as Api,
  isCurrent: key === "s1",
});

describe("ServerFilterChips", () => {
  test("renders All + each server + Add button and calls onSelect/onAddServer", async () => {
    const onSelect = jest.fn();
    const onAddServer = jest.fn();
    const servers = [makeServer("s1", "Hills 1"), makeServer("s2", "Hills 2")];

    await render(
      <ServerFilterChips
        testID='chips'
        servers={servers}
        selectedServerKey={ALL_SERVERS_FILTER}
        onSelect={onSelect}
        onAddServer={onAddServer}
      />,
    );

    expect(screen.getByTestId("chips-all")).toBeTruthy();
    expect(screen.getByText("Hills 1")).toBeTruthy();
    expect(screen.getByText("Hills 2")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("chips-s2"));
    expect(onSelect).toHaveBeenCalledWith("s2");

    await fireEvent.press(screen.getByTestId("chips-add"));
    expect(onAddServer).toHaveBeenCalledTimes(1);
  });
});
