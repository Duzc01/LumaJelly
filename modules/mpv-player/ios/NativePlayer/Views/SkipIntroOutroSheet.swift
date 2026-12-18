#if os(iOS)
import SwiftUI

struct SkipIntroOutroSheet: View {
	@ObservedObject var viewModel: PlayerViewModel

	private let maxIntroSec = 600
	private let maxOutroSec = 300

	var body: some View {
		let cfg = viewModel.skipIntroOutro
		let currentSec = (viewModel.displayPosition.isFinite && viewModel.displayPosition >= 0)
			? Int(viewModel.displayPosition.rounded())
			: 0
		let remainingSec: Int? = (viewModel.duration.isFinite && viewModel.duration > 0)
			? Int(max(0, viewModel.duration - viewModel.displayPosition).rounded())
			: nil

		NavigationStack {
			ScrollView {
				VStack(spacing: 12) {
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
							canSetFrom: viewModel.duration > 0,
							onSetFrom: { patch { $0.introStartSec = min(maxIntroSec, max(0, currentSec)) } },
							onChange: { next in patch { $0.introStartSec = next } }
						)
						timeCard(
							label: viewModel.str("introEndTime", "Intro end time"),
							valueSec: cfg.introEndSec,
							maxSec: maxIntroSec,
							setFromLabel: viewModel.str("setCurrentPosition", "Set to current position"),
							canSetFrom: viewModel.duration > 0,
							onSetFrom: { patch { $0.introEndSec = min(maxIntroSec, max(0, currentSec)) } },
							onChange: { next in patch { $0.introEndSec = next } }
						)
						if cfg.introStartSec >= cfg.introEndSec {
							Text(viewModel.str("introInvalidRange", "Intro end time must be after start time"))
								.font(.caption)
								.foregroundStyle(Color(red: 0.94, green: 0.57, blue: 0.60))
								.frame(maxWidth: .infinity, alignment: .leading)
								.padding(.horizontal, 4)
						}
					}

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
							canSetFrom: remainingSec != nil,
							onSetFrom: {
								if let rem = remainingSec {
									patch { $0.outroDurationSec = min(maxOutroSec, max(0, rem)) }
								}
							},
							onChange: { next in patch { $0.outroDurationSec = next } }
						)
					}

					VStack(alignment: .leading, spacing: 8) {
						Text(viewModel.str("skipMode", "Skip mode"))
							.font(.footnote.weight(.medium))
							.foregroundStyle(.secondary)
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

					Button {
						viewModel.updateSkipIntroOutro(SkipIntroOutroRecord())
					} label: {
						Text(viewModel.str("reset", "Reset"))
							.font(.footnote.weight(.medium))
							.foregroundStyle(.secondary)
							.frame(maxWidth: .infinity)
							.padding(.vertical, 10)
							.background(Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 10))
					}
					.buttonStyle(.plain)
				}
				.padding(16)
			}
			.navigationTitle(viewModel.str("skipIntroOutro", "Skip Intro/Outro"))
			.navigationBarTitleDisplayMode(.inline)
			.toolbar {
				ToolbarItem(placement: .navigationBarTrailing) {
					Button {
						viewModel.showSkipIntroOutro = false
						viewModel.scheduleAutoHide()
					} label: {
						Image(systemName: "xmark.circle.fill")
							.foregroundStyle(.secondary)
					}
				}
			}
		}
		.presentationDetents([.medium, .large])
		.preferredColorScheme(.dark)
	}

	private func patch(_ mutate: (inout SkipIntroOutroRecord) -> Void) {
		var next = viewModel.skipIntroOutro
		mutate(&next)
		viewModel.updateSkipIntroOutro(next)
	}

	private func toggleRow(label: String, isOn: Binding<Bool>) -> some View {
		Toggle(isOn: isOn) {
			Text(label)
				.font(.subheadline.weight(.medium))
				.foregroundStyle(.primary)
		}
		.tint(.white)
		.padding(.horizontal, 12)
		.padding(.vertical, 8)
		.background(Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 12))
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
					.font(.footnote)
					.foregroundStyle(.secondary)
				Spacer()
				Text(formatClock(valueSec))
					.font(.subheadline.weight(.semibold).monospacedDigit())
					.foregroundStyle(.primary)
			}
			Slider(
				value: Binding(
					get: { Double(valueSec) },
					set: { onChange(min(maxSec, max(0, Int($0.rounded())))) }
				),
				in: 0...Double(maxSec)
			)
			.tint(.white)
			HStack(spacing: 6) {
				ForEach([-5, -1, 1, 5], id: \.self) { delta in
					Button {
						onChange(min(maxSec, max(0, valueSec + delta)))
					} label: {
						Text(delta > 0 ? "+\(delta)" : "\(delta)")
							.font(.caption.weight(.medium).monospacedDigit())
							.foregroundStyle(.primary)
							.frame(maxWidth: .infinity)
							.padding(.vertical, 6)
							.background(Color.white.opacity(0.11), in: RoundedRectangle(cornerRadius: 8))
					}
					.buttonStyle(.plain)
				}
			}
			Button(action: onSetFrom) {
				HStack(spacing: 6) {
					Image(systemName: "clock")
						.font(.caption)
					Text(setFromLabel)
						.font(.caption.weight(.medium))
				}
				.foregroundStyle(canSetFrom ? .primary : .tertiary)
				.frame(maxWidth: .infinity)
				.padding(.vertical, 7)
				.background(Color.white.opacity(canSetFrom ? 0.11 : 0.04), in: RoundedRectangle(cornerRadius: 8))
			}
			.buttonStyle(.plain)
			.disabled(!canSetFrom)
		}
		.padding(12)
		.background(Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 12))
	}

	private func modeButton(label: String, selected: Bool, action: @escaping () -> Void) -> some View {
		Button(action: action) {
			Text(label)
				.font(.caption.weight(.semibold))
				.lineLimit(1)
				.foregroundStyle(selected ? Color.black : Color.primary)
				.frame(maxWidth: .infinity)
				.padding(.vertical, 9)
				.padding(.horizontal, 8)
				.background(
					selected ? Color.white : Color.white.opacity(0.08),
					in: RoundedRectangle(cornerRadius: 10)
				)
		}
		.buttonStyle(.plain)
	}

	private func formatClock(_ totalSeconds: Int) -> String {
		let clamped = max(0, totalSeconds)
		return String(format: "%02d:%02d", clamped / 60, clamped % 60)
	}
}
#endif
