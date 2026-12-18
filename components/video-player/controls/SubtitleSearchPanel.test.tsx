import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render } from "@testing-library/react-native";
import { createStore, Provider as JotaiProvider } from "jotai";
import type React from "react";
import { SubtitleSearchPanel } from "./SubtitleSearchPanel";

const mockSearchRemoteSubtitles = jest.fn();

jest.mock("@/providers/JellyfinProvider", () => {
  const { atom } = jest.requireActual("jotai");
  return {
    apiAtom: atom({ basePath: "http://server" }),
    userAtom: atom({
      Policy: { IsAdministrator: true, EnableSubtitleManagement: true },
    }),
  };
});

jest.mock("@jellyfin/sdk/lib/utils/api", () => ({
  getSubtitleApi: () => ({
    searchRemoteSubtitles: mockSearchRemoteSubtitles,
  }),
}));

jest.mock("@/utils/atoms/settings", () => ({
  useSettings: () => ({
    settings: {},
  }),
}));

jest.mock("@/utils/atoms/downloadedSubtitles", () => ({
  addDownloadedSubtitle: jest.fn(),
}));

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

jest.mock("@expo/vector-icons", () => ({
  Ionicons: "Ionicons",
}));

describe("SubtitleSearchPanel", () => {
  beforeEach(() => {
    mockSearchRemoteSubtitles.mockReset();
    mockSearchRemoteSubtitles.mockResolvedValue({ data: [] });
  });

  test("renders with visible=false without entering an infinite reset loop", async () => {
    const client = new QueryClient({
      defaultOptions: {
        queries: { gcTime: Number.POSITIVE_INFINITY, retry: false },
        mutations: { gcTime: Number.POSITIVE_INFINITY, retry: false },
      },
    });
    const store = createStore();
    let renders = 0;

    const Harness = ({ visible }: { visible: boolean }) => {
      renders += 1;
      return (
        <SubtitleSearchPanel
          visible={visible}
          item={{ Id: "item-1", Name: "Movie" }}
          onClose={jest.fn()}
          onSubtitleDownloaded={jest.fn()}
        />
      );
    };

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>
        <JotaiProvider store={store}>{children}</JotaiProvider>
      </QueryClientProvider>
    );

    const { rerender } = await render(<Harness visible={false} />, { wrapper });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(renders).toBeLessThan(5);
    expect(mockSearchRemoteSubtitles).not.toHaveBeenCalled();

    await rerender(<Harness visible={true} />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(mockSearchRemoteSubtitles).toHaveBeenCalledTimes(1);

    const rendersBeforeClose = renders;
    await rerender(<Harness visible={false} />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(renders - rendersBeforeClose).toBeLessThan(5);
  });
});
