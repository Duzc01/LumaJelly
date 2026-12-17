#if os(iOS)
import SwiftUI
import UIKit

/// Hills-aligned top bar: back arrow on left, live wall clock in center,
/// compact utility triggers on right (audio & subtitle quick pickers live in
/// the bottom action row).
struct PlayerTopBar: View {
	@ObservedObject var viewModel: PlayerViewModel
	/// Narrow widths (portrait phones): the fixed button row would outgrow
	/// the screen once late data pushes add buttons (episode list), inflating
	/// the whole overlay — so zoom + speed fold into the More menu and the
	/// buttons tighten.
	var compact = false
	/// Narrower still (an iPhone SE or 13 mini in portrait): with the Cast button, the compact row outgrows the side
	/// padding, so picture in picture folds into More too.
	var foldsPictureInPicture = false

	/// The window width under which picture in picture folds into More: the compact row with every button, Cast
	/// included, needs about 332 pt, and a 375 pt screen leaves 327 inside the 24 pt side padding.
	static let pictureInPictureFoldWidth: CGFloat = 380

	private var buttonSize: CGFloat { compact ? 36 : 40 }

	private static let clockFormatter: DateFormatter = {
		let formatter = DateFormatter()
		formatter.dateFormat = "HH:mm"
		return formatter
	}()

	@State private var throughputText: String?
	@State private var batteryPercent: Int?
	@State private var batteryCharging = false

	var body: some View {
		ZStack {
			if !compact {
				TimelineView(.periodic(from: .now, by: 15)) { context in
					HStack(spacing: 10) {
						Text(Self.clockFormatter.string(from: context.date))
							.font(.subheadline.weight(.semibold).monospacedDigit())
							.foregroundStyle(.white.opacity(0.92))

						if let throughputText {
							Text(throughputText)
								.font(.caption.weight(.medium).monospacedDigit())
								.foregroundStyle(.white.opacity(0.78))
						}

						if let batteryPercent {
							HStack(spacing: 3) {
								Image(systemName: Self.batterySymbolName(percent: batteryPercent, charging: batteryCharging))
									.font(.system(size: 13, weight: .medium))
									.foregroundStyle(Self.batteryTint(percent: batteryPercent, charging: batteryCharging))
								Text("\(batteryPercent)%")
									.font(.caption.weight(.medium).monospacedDigit())
									.foregroundStyle(.white.opacity(0.85))
							}
						}
					}
				}
				.allowsHitTesting(false)
			}

			HStack(spacing: 4) {
				barButton(systemName: "chevron.left") {
					viewModel.close()
				}
				.accessibilityLabel(viewModel.str("close", "Close"))

				if let playMethod = viewModel.playMethod {
					Text(playMethod == "Transcode" ? "TC" : "HW+")
						.font(.system(size: 10, weight: .bold))
						.foregroundStyle(.white)
						.padding(.horizontal, 6)
						.padding(.vertical, 2)
						.background(Color(white: 0.08, opacity: 0.72), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
						.overlay(RoundedRectangle(cornerRadius: 6, style: .continuous).stroke(.white.opacity(0.16), lineWidth: 1))
				}

				if let group = viewModel.syncPlay {
					Text("\(group.groupName) · \(group.connected ? group.status : viewModel.syncStr("reconnecting", "Reconnecting"))")
						.font(.caption.weight(.semibold))
						.foregroundStyle(.white)
						.lineLimit(1)
						.padding(.horizontal, 8)
						.padding(.vertical, 3)
						.background(Color(white: 0.08, opacity: 0.72), in: Capsule())
						.overlay(Capsule().stroke(.white.opacity(0.16), lineWidth: 1))
				}

				Spacer(minLength: 12)

				if viewModel.isSyncPlayActive {
					barButton(systemName: "person.2.fill") { viewModel.openSyncPlayQueue() }
						.accessibilityLabel(viewModel.syncStr("queue", "Queue"))
						.accessibilityIdentifier("syncplay-open-queue")
				}

				// Not in a SyncPlay group, which a later join can bring into a player that showed it.
				if viewModel.capabilities.cast && !viewModel.isSyncPlayActive {
					CastBarButton(viewModel: viewModel, size: buttonSize)
				}

				if !viewModel.isSyncPlayActive && !viewModel.episodeList.isEmpty {
					barButton(systemName: "list.bullet") {
						viewModel.showEpisodeList = true
						viewModel.scheduleAutoHide()
					}
					.accessibilityLabel(viewModel.str("episodes", "Episodes"))
				}

				if viewModel.capabilities.pictureInPicture && !foldsPictureInPicture {
					barButton(systemName: viewModel.isPipActive ? "pip.exit" : "pip.enter") {
						viewModel.togglePictureInPicture()
					}
				}

				if !compact && viewModel.capabilities.zoom {
					barButton(
						systemName: viewModel.isZoomedToFill
							? "arrow.down.right.and.arrow.up.left"
							: "arrow.up.left.and.arrow.down.right"
					) {
						viewModel.toggleZoomToFill()
					}
				}

				if !compact && viewModel.capabilities.technicalInfo {
					barButton(systemName: "info.circle") {
						viewModel.showTechnicalInfo.toggle()
						viewModel.scheduleAutoHide()
					}
					.accessibilityLabel(viewModel.str("technicalInfo", "Technical Info"))
				}

				MoreMenu(viewModel: viewModel, compact: compact, foldsPictureInPicture: foldsPictureInPicture) {
					barIcon(systemName: "ellipsis")
				}
			}
		}
		.task(id: compact) {
			guard !compact else { return }
			UIDevice.current.isBatteryMonitoringEnabled = true
			while !Task.isCancelled {
				refreshBattery()
				refreshThroughput()
				try? await Task.sleep(nanoseconds: 2_000_000_000)
			}
		}
	}

	private func refreshBattery() {
		let level = UIDevice.current.batteryLevel
		guard level >= 0 else {
			batteryPercent = nil
			return
		}
		batteryPercent = max(0, min(100, Int((level * 100).rounded())))
		let state = UIDevice.current.batteryState
		batteryCharging = state == .charging || state == .full
	}

	private func refreshThroughput() {
		viewModel.technicalInfo { info in
			let formatted = Self.formatThroughput(from: info)
			DispatchQueue.main.async {
				throughputText = formatted
			}
		}
	}

	private static func formatThroughput(from info: [String: Any]) -> String? {
		if let cacheSpeed = (info["cacheSpeed"] as? NSNumber)?.doubleValue, cacheSpeed > 0 {
			let mbps = cacheSpeed / (1024 * 1024)
			if mbps >= 1 {
				return String(format: "%.1f MB/s", mbps)
			}
			return String(format: "%.0f KB/s", cacheSpeed / 1024)
		}
		if let videoBitrate = (info["videoBitrate"] as? NSNumber)?.doubleValue, videoBitrate > 0 {
			if videoBitrate >= 1_000_000 {
				return String(format: "%.1f Mbps", videoBitrate / 1_000_000)
			}
			return String(format: "%.0f kbps", videoBitrate / 1_000)
		}
		return nil
	}

	private static func batterySymbolName(percent: Int, charging: Bool) -> String {
		if charging { return "battery.100.bolt" }
		switch percent {
		case 85...100: return "battery.100"
		case 60..<85: return "battery.75"
		case 35..<60: return "battery.50"
		case 15..<35: return "battery.25"
		default: return "battery.0"
		}
	}

	private static func batteryTint(percent: Int, charging: Bool) -> Color {
		if charging { return Color(red: 0.53, green: 0.94, blue: 0.67) }
		if percent <= 20 { return Color(red: 0.99, green: 0.65, blue: 0.65) }
		return .white.opacity(0.85)
	}

	// MARK: - Buttons

	private func barButton(systemName: String, action: @escaping () -> Void) -> some View {
		Button(action: action) {
			barIcon(systemName: systemName)
		}
	}

	private func barIcon(systemName: String) -> some View {
		Image(systemName: systemName)
			.font(.system(size: 17, weight: .semibold))
			.foregroundStyle(.white)
			.frame(width: buttonSize, height: buttonSize)
			.contentShape(Rectangle())
	}
}

/// Hands the video off to a receiver through the output sheet; the glyph says whether one is connected, and a ring
/// turns while one connects or reconnects. The sheet points at the button, from its frame in the window.
private struct CastBarButton: View {
	@ObservedObject var viewModel: PlayerViewModel
	let size: CGFloat
	@State private var frame: CGRect = .zero

	var body: some View {
		let connected = viewModel.castPhase == .connected
		Button {
			viewModel.openOutputSheet(anchor: frame)
		} label: {
			ZStack {
				CastGlyph(connected: connected)
					.fill(connected ? castConnectedTint : .white)
					.frame(width: 20, height: 20)
				if viewModel.castPhase == .connecting {
					ProgressView().tint(.white)
				}
			}
			.frame(width: size, height: size)
			.contentShape(Rectangle())
		}
		.background(
			GeometryReader { proxy in
				Color.clear
					.onAppear { frame = proxy.frame(in: .global) }
					.onChange(of: proxy.frame(in: .global)) { frame = $0 }
			}
		)
		.accessibilityLabel(viewModel.castButtonLabel)
		.accessibilityValue(viewModel.castButtonState)
	}
}
#endif
