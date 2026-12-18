import { act, fireEvent, render, screen } from "@testing-library/react-native";
import {
  PRIVATE_UNLOCK_RESET_MS,
  PRIVATE_UNLOCK_TAP_COUNT,
} from "@/hooks/usePrivateModeTapTrigger";
import { TVSecretTitleTrigger } from "./TVSecretTitleTrigger";

describe("TVSecretTitleTrigger", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  test("is focusable for remote navigation without stealing initial focus", async () => {
    const onToggle = jest.fn();
    await render(
      <TVSecretTitleTrigger
        testID='secret-title'
        title='Settings'
        onTogglePrivateMode={onToggle}
      />,
    );

    const trigger = screen.getByTestId("secret-title");
    expect(trigger.props.focusable).toBe(true);
    expect(trigger.props.hasTVPreferredFocus).toBeUndefined();
  });

  test("toggles private mode after 7 consecutive presses", async () => {
    const onToggle = jest.fn();
    await render(
      <TVSecretTitleTrigger
        testID='secret-title'
        title='Settings'
        onTogglePrivateMode={onToggle}
      />,
    );

    const trigger = screen.getByTestId("secret-title");
    for (let index = 0; index < PRIVATE_UNLOCK_TAP_COUNT - 1; index += 1) {
      await fireEvent.press(trigger);
    }
    expect(onToggle).not.toHaveBeenCalled();

    await fireEvent.press(trigger);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  test("resets the press counter after the timeout window", async () => {
    jest.useFakeTimers();
    const onToggle = jest.fn();
    await render(
      <TVSecretTitleTrigger
        testID='secret-title'
        title='Settings'
        onTogglePrivateMode={onToggle}
      />,
    );

    const trigger = screen.getByTestId("secret-title");
    for (let index = 0; index < 4; index += 1) {
      await fireEvent.press(trigger);
    }
    act(() => {
      jest.advanceTimersByTime(PRIVATE_UNLOCK_RESET_MS + 10);
    });
    for (let index = 0; index < 6; index += 1) {
      await fireEvent.press(trigger);
    }
    expect(onToggle).not.toHaveBeenCalled();

    await fireEvent.press(trigger);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
