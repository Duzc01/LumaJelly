import { readFileSync } from "node:fs";
import { join } from "node:path";

const source = readFileSync(
  join(__dirname, "../ios/NativePlayer/Views/PlayerControlsRootView.swift"),
  "utf8",
);
const tapSurface =
  source
    .split("private func tapSurface(size: CGSize) -> some View {", 2)[1]
    ?.split("\n\tprivate func handleSurfaceTap()", 1)[0] ?? "";
/** What has to hold for the double tap to be composed before the single tap. */
const doubleTapCondition = /if ([\s\S]*?)\{\s*surface\.gesture\(/.exec(
  tapSurface,
)?.[1];

describe("iOS player surface tap", () => {
  test("composes double-tap play/pause before single-tap chrome toggle when unlocked", () => {
    expect(doubleTapCondition).toContain("!viewModel.controlsLocked");
    expect(tapSurface).toContain("viewModel.togglePlayPause()");
    expect(tapSurface).toMatch(
      /TapGesture\(count: 2\)[\s\S]*\.exclusively\(\s*before: TapGesture\(\)/,
    );
  });

  // When locked, taps must immediately reveal the unlock pill without waiting
  // for a double-tap window.
  test("keeps single tap immediate while controls are locked", () => {
    expect(doubleTapCondition).toContain("!viewModel.controlsLocked");
    expect(doubleTapCondition).not.toContain(
      "viewModel.doubleTapToSeekEnabled",
    );
  });
});
