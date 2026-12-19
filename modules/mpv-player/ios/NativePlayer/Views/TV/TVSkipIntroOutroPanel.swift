#if os(tvOS)
import SwiftUI

@available(tvOS 26.0, *)
struct TVSkipIntroOutroPanel: View {
	private enum FocusTarget: Hashable {
		case skipIntroToggle
	}

	@ObservedObject var viewModel: PlayerViewModel
	let focusCoordinator: TVFocusCoordinator
	@FocusState private var focusedTarget: FocusTarget?

	private let maxIntroSec = 600
	private let maxOutroSec = 300

	private var config: SkipIntroOutroRecord {
		viewModel.skipIntroOutro
	}

	private var currentSec: Int {
		let value = viewModel.displayPosition
		guard value.isFinite, value >= 0 else { return 0 }
		return Int(value)
	}

	private var durationSec: Int {
		let value = viewModel.duration
		guard value.isFinite, value > 0 else { return 0 }
		return Int(value)
	}

	private var remainingSec: Int {
		max(0, durationSec - currentSec)
	}

	private var hasCustomConfig: Bool {
		config.skipIntro || config.skipOutro || config.skipMode == "auto"
			|| config.introStartSec != 0 || config.introEndSec != 90
			|| config.outroDurationSec != 90
	}

	private func patch(_ mutate: (inout SkipIntroOutroRecord) -> Void) {
		var next = SkipIntroOutroRecord()
		next.skipIntro = config.skipIntro
		next.introStartSec = config.introStartSec
		next.introEndSec = config.introEndSec
		next.skipOutro = config.skipOutro
		next.outroDurationSec = config.outroDurationSec
		next.skipMode = config.skipMode
		mutate(&next)
		viewModel.updateSkipIntroOutro(next)
	}

	var body: some View {
		ZStack(alignment: .trailing) {
			Color.clear
				.ignoresSafeArea()

			VStack(alignment: .leading, spacing: 20) {
				HStack {
					Text(viewModel.str("skipIntroOutro", "Skip Intro/Outro"))
						.font(.title3.weight(.bold))
						.foregroundStyle(.white)
					Spacer()
					Button {
						viewModel.showSkipIntroOutro = false
					} label: {
						Image(systemName: "xmark")
							.font(.callout.weight(.semibold))
					}
					.buttonStyle(.glass)
					.buttonBorderShape(.circle)
				}

				Divider()
					.overlay(.white.opacity(0.1))

				ScrollView(.vertical, showsIndicators: false) {
					VStack(alignment: .leading, spacing: 16) {
						toggleRow(
							title: viewModel.str("skipIntro", "Skip Intro"),
							enabled: config.skipIntro
						) {
							patch { $0.skipIntro.toggle() }
						}
						.focused($focusedTarget, equals: .skipIntroToggle)

						if config.skipIntro {
							timeSection(
								title: viewModel.str("introStartTime", "Intro start time"),
								valueSec: config.introStartSec,
								maxSec: maxIntroSec,
								setFromLabel: viewModel.str(
									"setCurrentPosition", "Set to current position"),
								canSetFrom: true,
								onSetFrom: {
									patch { $0.introStartSec = min(maxIntroSec, max(0, currentSec)) }
								},
								onChange: { nextSec in
									patch { $0.introStartSec = nextSec }
								}
							)

							timeSection(
								title: viewModel.str("introEndTime", "Intro end time"),
								valueSec: config.introEndSec,
								maxSec: maxIntroSec,
								setFromLabel: viewModel.str(
									"setIntroEnd",
									viewModel.str("setCurrentPosition", "Set to intro end")),
								canSetFrom: true,
								onSetFrom: {
									patch { $0.introEndSec = min(maxIntroSec, max(0, currentSec)) }
								},
								onChange: { nextSec in
									patch { $0.introEndSec = nextSec }
								}
							)

							if config.introStartSec >= config.introEndSec {
								Text(
									viewModel.str(
										"introInvalidRange",
										"Intro end time must be after start time")
								)
								.font(.caption.weight(.medium))
								.foregroundStyle(Color(red: 248 / 255, green: 113 / 255, blue: 113 / 255))
							}
						}

						toggleRow(
							title: viewModel.str("skipOutro", "Skip Outro"),
							enabled: config.skipOutro
						) {
							patch { $0.skipOutro.toggle() }
						}

						if config.skipOutro {
							timeSection(
								title: viewModel.str("outroDuration", "Outro duration"),
								valueSec: config.outroDurationSec,
								maxSec: maxOutroSec,
								setFromLabel: viewModel.str(
									"setRemainingTime", "Set to remaining time"),
								canSetFrom: durationSec > 0,
								onSetFrom: {
									patch {
										$0.outroDurationSec = min(maxOutroSec, max(0, remainingSec))
									}
								},
								onChange: { nextSec in
									patch { $0.outroDurationSec = nextSec }
								}
							)
						}

						Text(viewModel.str("skipMode", "Skip mode"))
							.font(.callout.weight(.semibold))
							.foregroundStyle(.white.opacity(0.75))
							.padding(.top, 8)

						HStack(spacing: 12) {
							modeButton(
								title: viewModel.str("skipModeButton", "Show skip button"),
								selected: config.skipMode != "auto"
							) {
								patch { $0.skipMode = "ask" }
							}
							modeButton(
								title: viewModel.str("skipModeAuto", "Auto skip"),
								selected: config.skipMode == "auto"
							) {
								patch { $0.skipMode = "auto" }
							}
						}

						if hasCustomConfig {
							Button {
								viewModel.updateSkipIntroOutro(SkipIntroOutroRecord())
							} label: {
								Text(viewModel.str("reset", "Reset"))
									.font(.callout.weight(.semibold))
									.frame(maxWidth: .infinity)
									.padding(.vertical, 12)
							}
							.buttonStyle(.glass)
						}
					}
					.padding(.bottom, 24)
				}
			}
			.padding(28)
			.frame(width: 560)
			.frame(maxHeight: .infinity)
			.background(
				RoundedRectangle(cornerRadius: 24)
					.fill(Color(red: 22 / 255, green: 27 / 255, blue: 35 / 255).opacity(0.95))
			)
			.overlay {
				RoundedRectangle(cornerRadius: 24)
					.stroke(.white.opacity(0.14), lineWidth: 1)
			}
			.padding(28)
		}
		.defaultFocus($focusedTarget, .skipIntroToggle, priority: .userInitiated)
		.focusSection()
		.onExitCommand { viewModel.showSkipIntroOutro = false }
		.tvFocusZone(
			.skipIntroOutro, coordinator: focusCoordinator, focus: $focusedTarget,
			target: { FocusTarget.skipIntroToggle })
	}

	private func toggleRow(title: String, enabled: Bool, action: @escaping () -> Void) -> some View {
		Button(action: action) {
			HStack {
				Text(title)
					.font(.callout.weight(.semibold))
				Spacer()
				if enabled {
					Image(systemName: "checkmark")
						.font(.callout.weight(.bold))
				}
			}
			.padding(.horizontal, 18)
			.padding(.vertical, 14)
		}
		.buttonStyle(.glass)
	}

	private func modeButton(title: String, selected: Bool, action: @escaping () -> Void) -> some View {
		Button(action: action) {
			HStack(spacing: 8) {
				Text(title)
					.font(.callout.weight(selected ? .bold : .medium))
				if selected {
					Image(systemName: "checkmark")
						.font(.caption.weight(.bold))
				}
			}
			.frame(maxWidth: .infinity)
			.padding(.vertical, 12)
		}
		.buttonStyle(.glass)
	}

	private func timeSection(
		title: String,
		valueSec: Int,
		maxSec: Int,
		setFromLabel: String,
		canSetFrom: Bool,
		onSetFrom: @escaping () -> Void,
		onChange: @escaping (Int) -> Void
	) -> some View {
		VStack(alignment: .leading, spacing: 12) {
			HStack {
				Text(title)
					.font(.caption.weight(.medium))
					.foregroundStyle(.white.opacity(0.7))
				Spacer()
				Text(formatClock(valueSec))
					.font(.callout.monospacedDigit().weight(.bold))
					.foregroundStyle(.white)
			}
			HStack(spacing: 10) {
				ForEach([-5, -1, 1, 5], id: \.self) { delta in
					Button {
						onChange(min(maxSec, max(0, valueSec + delta)))
					} label: {
						Text(delta > 0 ? "+\(delta)s" : "\(delta)s")
							.font(.caption.weight(.semibold))
							.frame(maxWidth: .infinity)
							.padding(.vertical, 8)
					}
					.buttonStyle(.glass)
				}
			}
			if canSetFrom {
				Button(action: onSetFrom) {
					Text(setFromLabel)
						.font(.caption.weight(.semibold))
						.frame(maxWidth: .infinity)
						.padding(.vertical, 8)
				}
				.buttonStyle(.glass)
			}
		}
		.padding(16)
		.background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 16))
	}

	private func formatClock(_ seconds: Int) -> String {
		let clamped = max(0, seconds)
		return String(format: "%d:%02d", clamped / 60, clamped % 60)
	}
}
#endif
