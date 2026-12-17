#if os(iOS)
import SwiftUI

/// Vertical slider pill (volume / brightness), modeled on the JS player's
/// rotated edge sliders: capsule track filling from the bottom with an icon
/// underneath; drag anywhere on the pill to set the value.
struct VerticalSliderPill: View {
	let systemImage: String
	/// 0–1.
	let value: Double
	var percentText: String? = nil
	var accentTint = false
	let onChanged: (Double) -> Void
	let onEditingChanged: (Bool) -> Void

	@State private var isDragging = false

	private static let trackHeight: CGFloat = 130
	private static let trackWidth: CGFloat = 6

	var body: some View {
		VStack(spacing: 8) {
			if let percentText {
				Text(percentText)
					.font(.system(size: 11, weight: .semibold).monospacedDigit())
					.foregroundStyle(accentTint ? Color(red: 0.576, green: 0.204, blue: 0.914) : Color(red: 245 / 255, green: 247 / 255, blue: 250 / 255))
			}

			VStack(spacing: 10) {
				GeometryReader { geometry in
					let height = geometry.size.height
					ZStack(alignment: .bottom) {
						Capsule()
							.fill(.white.opacity(0.24))
						Capsule()
							.fill(accentTint ? Color(red: 0.576, green: 0.204, blue: 0.914) : Color(red: 245 / 255, green: 247 / 255, blue: 250 / 255))
							.frame(height: max(Self.trackWidth, height * min(max(value, 0), 1)))
					}
					.frame(width: Self.trackWidth)
					.frame(maxWidth: .infinity)
				}
				.frame(width: 34, height: Self.trackHeight)
				.contentShape(Rectangle())
				.gesture(
					DragGesture(minimumDistance: 0)
						.onChanged { drag in
							if !isDragging {
								isDragging = true
								onEditingChanged(true)
							}
							let fraction = 1 - drag.location.y / Self.trackHeight
							onChanged(min(max(fraction, 0), 1))
						}
						.onEnded { _ in
							isDragging = false
							onEditingChanged(false)
						}
				)

				Image(systemName: systemImage)
					.font(.system(size: 14, weight: .semibold))
					.foregroundStyle(Color(red: 245 / 255, green: 247 / 255, blue: 250 / 255))
			}
			.padding(.vertical, 10)
			.padding(.horizontal, 2)
			.background(Color(red: 28 / 255, green: 33 / 255, blue: 40 / 255, opacity: 0.60), in: Capsule())
			.overlay(Capsule().stroke(.white.opacity(0.10), lineWidth: 0.5))
		}
	}
}

/// System volume. Also shown transiently (without the rest of the chrome) on
/// hardware volume presses — the hidden MPVolumeView suppresses the system
/// HUD, so this pill is the only visible feedback.
struct VolumeSliderView: View {
	@ObservedObject var viewModel: PlayerViewModel
	@ObservedObject var controller: SystemVolumeController

	private var isBoosted: Bool {
		viewModel.capabilities.decoderSettings && controller.volume >= 0.99 && viewModel.volumeBoostPercent > 100
	}

	private var displayValue: Double {
		isBoosted ? max(0.15, min(1.0, Double(viewModel.volumeBoostPercent - 100) / 100.0)) : controller.volume
	}

	private var percentText: String {
		let pct = isBoosted ? viewModel.volumeBoostPercent : Int((controller.volume * 100).rounded())
		return "\(pct)%"
	}

	var body: some View {
		VerticalSliderPill(
			systemImage: volumeSymbol,
			value: displayValue,
			percentText: percentText,
			accentTint: isBoosted,
			onChanged: { newValue in
				controller.setVolume(newValue)
				if viewModel.capabilities.decoderSettings && viewModel.volumeBoostPercent != 100 {
					viewModel.setVolumeBoost(100)
				}
				viewModel.revealVolumeSliderTransiently()
			},
			onEditingChanged: { editing in
				controller.isUserInteracting = editing
				if editing {
					viewModel.menuInteractionStarted()
				} else {
					viewModel.scheduleAutoHide()
				}
			}
		)
	}

	private var volumeSymbol: String {
		if controller.volume <= 0.001 { return "speaker.slash.fill" }
		return controller.volume < 0.5 ? "speaker.wave.1.fill" : "speaker.wave.2.fill"
	}
}

/// Screen brightness, kept in sync with Control Center / auto-brightness via
/// the system notification.
struct BrightnessSliderView: View {
	@ObservedObject var viewModel: PlayerViewModel
	@ObservedObject var controller: SystemBrightnessController

	var body: some View {
		VerticalSliderPill(
			systemImage: controller.brightness < 0.4 ? "sun.min.fill" : "sun.max.fill",
			value: controller.brightness,
			percentText: "\(Int((controller.brightness * 100).rounded()))%",
			onChanged: { controller.setBrightness($0) },
			onEditingChanged: { editing in
				controller.isUserInteracting = editing
				if editing {
					viewModel.menuInteractionStarted()
				} else {
					viewModel.scheduleAutoHide()
				}
			}
		)
	}
}
#endif
