export type HapticFeedbackType =
  | "light"
  | "medium"
  | "heavy"
  | "selection"
  | "success"
  | "warning"
  | "error";

const NOOP = () => {};

/**
 * In-app button and screen vibration feedback is disabled across the app.
 */
export const useHaptic = (_feedbackType: HapticFeedbackType = "selection") =>
  NOOP;
