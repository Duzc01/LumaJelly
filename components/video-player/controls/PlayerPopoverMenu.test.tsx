import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import {
  type PlayerPopoverItem,
  PlayerPopoverMenu,
  resolvePopoverPosition,
} from "./PlayerPopoverMenu";

jest.mock("@/utils/directPlayer/immersiveMode", () => ({
  setAndroidImmersiveMode: jest.fn(),
}));

describe("resolvePopoverPosition", () => {
  it("anchors below and right-aligned for bottom-end placement clamped inside screen bounds", () => {
    const pos = resolvePopoverPosition({
      anchor: { x: 760, y: 24, width: 36, height: 36 },
      placement: "bottom-end",
      popoverWidth: 250,
      maxHeight: 320,
      screenWidth: 820,
      screenHeight: 390,
    });

    expect(pos.left).toBe(546);
    expect(pos.top).toBe(68);
    expect(pos.bottom).toBeUndefined();
  });

  it("anchors above trigger for top-end placement", () => {
    const pos = resolvePopoverPosition({
      anchor: { x: 740, y: 330, width: 36, height: 36 },
      placement: "top-end",
      popoverWidth: 240,
      maxHeight: 280,
      screenWidth: 820,
      screenHeight: 390,
    });

    expect(pos.bottom).toBe(68);
    expect(pos.top).toBeUndefined();
  });

  it("anchors to the left of right-edge SpeedPill for left-center placement", () => {
    const pos = resolvePopoverPosition({
      anchor: { x: 764, y: 150, width: 42, height: 96 },
      placement: "left-center",
      popoverWidth: 160,
      maxHeight: 260,
      screenWidth: 820,
      screenHeight: 390,
    });

    expect(pos.left).toBe(596);
    expect(pos.top).toBeGreaterThanOrEqual(12);
  });
});

describe("PlayerPopoverMenu", () => {
  it("opens anchored menu, navigates into submenu and back, and fires actions", async () => {
    const onSelectQuality = jest.fn();
    const onToggleInfo = jest.fn();
    const items: PlayerPopoverItem[] = [
      {
        type: "submenu",
        id: "quality",
        label: "Quality",
        value: "Max",
        items: [
          {
            type: "action",
            id: "q-max",
            label: "Original",
            selected: true,
            onPress: onSelectQuality,
          },
        ],
      },
      {
        type: "action",
        id: "info",
        label: "Technical Info",
        onPress: onToggleInfo,
      },
    ];

    await render(
      <PlayerPopoverMenu
        title='Options'
        items={items}
        testID='more-trigger'
        trigger={<Text>More</Text>}
      />,
    );

    await fireEvent.press(screen.getByTestId("more-trigger"));
    expect(screen.getByText("Quality")).toBeTruthy();
    expect(screen.getByText("Technical Info")).toBeTruthy();

    await fireEvent.press(screen.getByText("Quality"));
    expect(screen.getByText("Original")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Back"));
    expect(screen.getByText("Technical Info")).toBeTruthy();

    await fireEvent.press(screen.getByText("Quality"));
    await fireEvent.press(screen.getByText("Original"));
    expect(onSelectQuality).toHaveBeenCalledTimes(1);
  });
});
