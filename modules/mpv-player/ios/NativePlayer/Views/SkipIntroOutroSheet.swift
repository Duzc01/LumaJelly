#if os(iOS)
import SwiftUI

/// Manual skip intro/outro drawer mirroring JS `SkipIntroOutroPanel.tsx` and Android `SkipIntroOutroSheet.kt`.
struct SkipIntroOutroSheet: View {
	@ObservedObject var viewModel: PlayerViewModel

	private let maxIntroSec = 600
	private let maxOutroSec = 300

	var body: some View {
		let cfg = viewModel.skipIntroOutro
		let currentSec = (viewModel.displayPosition.isFinite && viewModel.displayPosition >= 0)
			? Int(viewModel.displayPosition)
			: 0
		let durationSec = (viewModel.duration.isFinite && viewModel.duration > 0)
			? Int(viewModel.duration)
			: 0
		let remainingSec = max(0, durationSec - currentSec)
		let hasCustomConfig =
			cfg.skipIntro || cfg.skipOutro || cfg.skipMode == "auto" ||
			cfg.introStartSec != 0 || cfg.introEndSec != 90 || cfg.outroDurationSec != 90

		HillsSideDrawer(
			title: viewModel.str("skipIntroOutro", "Skip Intro/Outro"),
			closeLabel: viewModel.str("close", "Close"),
			onDismiss: {
				viewModel.showSkipIntroOutro = false
				viewModel.scheduleAutoHide()
			}
		) {
			ScrollView(showsIndicators: false) {
				VStack(spacing: 10) {
					toggleRow(
						label: viewModel.str("skipIntro", "Skip Intro"),
						isOn: Binding(
							get: { cfg.skipIntro },
							set: { next in patch { $0.skipIntro = next } }
						)
					)

					if cfg.skipIntro {
						timeCard(
							label: viewModel.str("introStartTime", "Intro start time"),
							valueSec: cfg.introStartSec,
							maxSec: maxIntroSec,
							setFromLabel: viewModel.str("setCurrentPosition", "Set to current position"),
							canSetFrom: true,
							onSetFrom: { patch { $0.introStartSec = min(maxIntroSec, max(0, currentSec)) } },
							onChange: { next in patch { $0.introStartSec = next } }
						)
						timeCard(
							label: viewModel.str("introEndTime", "Intro end time"),
							valueSec: cfg.introEndSec,
							maxSec: maxIntroSec,
							setFromLabel: viewModel.str("setIntroEnd", viewModel.str("setCurrentPosition", "Set to intro end")),
							canSetFrom: true,
							onSetFrom: { patch { $0.introEndSec = min(maxIntroSec, max(0, currentSec)) } },
							onChange: { next in patch { $0.introEndSec = next } }
						)
						if cfg.introStartSec >= cfg.introEndSec {
							Text(viewModel.str("introInvalidRange", "Intro end time must be after start time"))
								.font(.system(size: 12, weight: .medium))
								.foregroundStyle(Color(red: 248 / 255, green: 113 / 255, blue: 113 / 255))
								.frame(maxWidth: .infinity, alignment: .leading)
								.padding(.horizontal, 4)
						}
					}

					Rectangle()
						.fill(HillsPlayerChrome.popoverDivider)
						.frame(height: 0.5)
						.padding(.vertical, 2)

					toggleRow(
						label: viewModel.str("skipOutro", "Skip Outro"),
						isOn: Binding(
							get: { cfg.skipOutro },
							set: { next in patch { $0.skipOutro = next } }
						)
					)

					if cfg.skipOutro {
						timeCard(
							label: viewModel.str("outroDuration", "Outro duration"),
							valueSec: cfg.outroDurationSec,
							maxSec: maxOutroSec,
							setFromLabel: viewModel.str("setRemainingTime", "Set to remaining time"),
							canSetFrom: durationSec > 0,
							onSetFrom: { patch { $0.outroDurationSec = min(maxOutroSec, max(0, remainingSec)) } },
							onChange: { next in patch { $0.outroDurationSec = next } }
						)
					}

					Rectangle()
						.fill(HillsPlayerChrome.popoverDivider)
						.frame(height: 0.5)
						.padding(.vertical, 2)

					VStack(alignment: .leading, spacing: 8) {
						Text(viewModel.str("skipMode", "Skip mode"))
							.font(.system(size: 14, weight: .semibold))
							.foregroundStyle(HillsPlayerChrome.textPrimary)
						HStack(spacing: 8) {
							modeButton(
								label: viewModel.str("skipModeButton", "Show skip button"),
								selected: cfg.skipMode != "auto"
							) { patch { $0.skipMode = "ask" } }
							modeButton(
								label: viewModel.str("skipModeAuto", "Auto skip"),
								selected: cfg.skipMode == "auto"
							) { patch { $0.skipMode = "auto" } }
						}
					}

					if hasCustomConfig {
						Button {
							viewModel.updateSkipIntroOutro(SkipIntroOutroRecord())
						} label: {
							Text(viewModel.str("reset", "Reset"))
								.font(.system(size: 12, weight: .semibold))
								.foregroundStyle(HillsPlayerChrome.textSecondary)
								.frame(maxWidth: .infinity)
								.frame(height: 34)
								.background(Color.white.opacity(0.07), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
						}
						.buttonStyle(.plain)
						.padding(.top, 2)
					}
				}
				.padding(.horizontal, 14)
				.padding(.vertical, 12)
			}
		}
	}

	private func patch(_ mutate: (inout SkipIntroOutroRecord) -> Void) {
		var next = viewModel.skipIntroOutro
		mutate(&next)
		viewModel.updateSkipIntroOutro(next)
	}

	private func toggleRow(label: String, isOn: Binding<Bool>) -> some View {
		HStack(spacing: 12) {
			Text(label)
				.font(.system(size: 14, weight: .semibold))
				.foregroundStyle(HillsPlayerChrome.textPrimary)
			Spacer(minLength: 12)
			Button {
				withAnimation(.easeInOut(duration: 0.15)) {
					isOn.wrappedValue.toggle()
				}
			} label: {
				ZStack(alignment: .leading) {
					Capsule()
						.fill(isOn.wrappedValue ? Color.white.opacity(0.85) : Color.white.opacity(0.20))
					Circle()
						.fill(
							isOn.wrappedValue
								? Color(red: 16 / 255, green: 17 / 255, blue: 20 / 255)
								: Color(red: 229 / 255, green: 231 / 255, blue: 235 / 255)
						)
						.frame(width: 27, height: 27)
						.padding(2)
						.offset(x: isOn.wrappedValue ? 20 : 0)
						.shadow(color: .black.opacity(0.15), radius: 1, y: 1)
				}
				.frame(width: 51, height: 31)
				.contentShape(Rectangle())
			}
			.buttonStyle(.plain)
			.accessibilityRepresentation {
				Toggle(isOn: isOn) {
					Text(label)
				}
			}
		}
		.frame(minHeight: 40)
	}

	private func timeCard(
		label: String,
		valueSec: Int,
		maxSec: Int,
		setFromLabel: String,
		canSetFrom: Bool,
		onSetFrom: @escaping () -> Void,
		onChange: @escaping (Int) -> Void
	) -> some View {
		VStack(spacing: 8) {
			HStack {
				Text(label)
					.font(.system(size: 12, weight: .medium))
					.foregroundStyle(HillsPlayerChrome.textSecondary)
				Spacer()
				Text(formatClock(valueSec))
					.font(.system(size: 13, weight: .bold).monospacedDigit())
					.foregroundStyle(HillsPlayerChrome.textPrimary)
			}

			// Single-row compact stepper + slider, matching JS SkipIntroOutroPanel.tsx
			HStack(spacing: 6) {
				stepButton("-5") { onChange(min(maxSec, max(0, valueSec - 5))) }
				stepButton("-1") { onChange(min(maxSec, max(0, valueSec - 1))) }
				SkipSlimSlider(
					value: Double(valueSec),
					maxValue: Double(maxSec),
					label: label,
					onChange: { onChange(min(maxSec, max(0, Int($0.rounded())))) }
				)
				.frame(height: 24)
				.padding(.horizontal, 4)
				stepButton("+1") { onChange(min(maxSec, max(0, valueSec + 1))) }
				stepButton("+5") { onChange(min(maxSec, max(0, valueSec + 5))) }
			}

			Button(action: onSetFrom) {
				HStack(spacing: 6) {
					Image(systemName: "scope")
						.playerGlyph(inkSize: 12.5, weight: .medium)
					Text(setFromLabel)
						.font(.system(size: 12, weight: .medium))
						.lineLimit(1)
				}
				.foregroundStyle(HillsPlayerChrome.textPrimary)
				.frame(maxWidth: .infinity)
				.frame(height: 30)
				.padding(.horizontal, 10)
				.background(Color.white.opacity(0.10), in: RoundedRectangle(cornerRadius: 9, style: .continuous))
				.opacity(canSetFrom ? 1 : 0.4)
			}
			.buttonStyle(.plain)
			.disabled(!canSetFrom)
		}
		.padding(.horizontal, 12)
		.padding(.vertical, 10)
		.background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
		.overlay(
			RoundedRectangle(cornerRadius: 12, style: .continuous)
				.stroke(HillsPlayerChrome.pillBorder, lineWidth: 0.5)
		)
	}

	private func stepButton(_ label: String, action: @escaping () -> Void) -> some View {
		Button(action: action) {
			Text(label)
				.font(.system(size: 11, weight: .semibold).monospacedDigit())
				.foregroundStyle(HillsPlayerChrome.textPrimary)
				.frame(minWidth: 30, minHeight: 26)
				.background(Color.white.opacity(0.10), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
		}
		.buttonStyle(.plain)
	}

	private func modeButton(label: String, selected: Bool, action: @escaping () -> Void) -> some View {
		Button(action: action) {
			Text(label)
				.font(.system(size: 12, weight: .semibold))
				.lineLimit(1)
				.foregroundStyle(selected ? Color(red: 16 / 255, green: 17 / 255, blue: 20 / 255) : HillsPlayerChrome.textPrimary)
				.frame(maxWidth: .infinity)
				.frame(minHeight: 36)
				.padding(.horizontal, 10)
				.background(
					selected ? Color.white : Color.white.opacity(0.08),
					in: RoundedRectangle(cornerRadius: 10, style: .continuous)
				)
				.overlay(
					RoundedRectangle(cornerRadius: 10, style: .continuous)
						.stroke(selected ? Color.white : Color.clear, lineWidth: HillsPlayerChrome.pillBorderWidth)
				)
		}
		.buttonStyle(.plain)
	}

	private func formatClock(_ totalSeconds: Int) -> String {
		let clamped = max(0, totalSeconds)
		return String(format: "%02d:%02d", clamped / 60, clamped % 60)
	}
}

/// Slim 4pt track + 16pt circular thumb slider mirroring JS `SkipIntroOutroPanel.tsx`.
private struct SkipSlimSlider: View {
	let value: Double
	let maxValue: Double
	let label: String
	let onChange: (Double) -> Void

	private let trackHeight: CGFloat = 4
	private let thumbSize: CGFloat = 16

	var body: some View {
		GeometryReader { geometry in
			let width = geometry.size.width
			let radius = thumbSize / 2
			let usableWidth = max(1, width - thumbSize)
			let safeMax = max(1, maxValue)
			let fraction = min(1, max(0, value / safeMax))
			let thumbCenterX = radius + CGFloat(fraction) * usableWidth

			ZStack(alignment: .leading) {
				Capsule()
					.fill(Color.white.opacity(0.22))
					.frame(width: usableWidth, height: trackHeight)
					.offset(x: radius)

				Capsule()
					.fill(Color.white)
					.frame(width: max(0, thumbCenterX - radius), height: trackHeight)
					.offset(x: radius)

				Circle()
					.fill(Color.white)
					.frame(width: thumbSize, height: thumbSize)
					.offset(x: thumbCenterX - radius)
			}
			.frame(width: width, height: geometry.size.height, alignment: .leading)
			.contentShape(Rectangle())
			.gesture(
				DragGesture(minimumDistance: 0)
					.onChanged { gesture in
						let nextFraction = min(1, max(0, (gesture.location.x - radius) / usableWidth))
						onChange(Double(nextFraction) * safeMax)
					}
			)
		}
		.accessibilityElement(children: .ignore)
		.accessibilityLabel(label)
		.accessibilityValue(String(format: "%02d:%02d", max(0, Int(value)) / 60, max(0, Int(value)) % 60))
		.accessibilityAdjustableAction { direction in
			switch direction {
			case .increment:
				onChange(min(maxValue, value + 5))
			case .decrement:
				onChange(max(0, value - 5))
			@unknown default:
				break
			}
		}
	}
}
#endif
