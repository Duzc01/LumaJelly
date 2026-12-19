#if os(iOS) || os(tvOS)
import SwiftUI

enum HillsPlayerChrome {
	static let pillFill = Color(red: 28 / 255, green: 33 / 255, blue: 40 / 255, opacity: 0.66)
	static let pillBorder = Color.white.opacity(0.12)
	static let popoverSurface = Color(red: 22 / 255, green: 27 / 255, blue: 35 / 255, opacity: 0.95)
	static let popoverDivider = Color.white.opacity(0.09)
	static let popoverRowSelected = Color.white.opacity(0.11)
	static let drawerBackdrop = Color(red: 4 / 255, green: 7 / 255, blue: 12 / 255, opacity: 0.42)
	static let textPrimary = Color(red: 245 / 255, green: 247 / 255, blue: 250 / 255)
	static let textSecondary = Color(red: 187 / 255, green: 193 / 255, blue: 201 / 255)
	static let iconDisabled = Color(red: 245 / 255, green: 247 / 255, blue: 250 / 255, opacity: 0.34)
	static let pillHeight: CGFloat = 42
	static let pillRadius: CGFloat = 21
	static let pillButtonSize: CGFloat = 36
	static let pillBorderWidth: CGFloat = 0.75
	static let horizontalEdgeMin: CGFloat = 14
}
#endif

#if os(iOS)
import UIKit

/// Circular 32x32 Hills close button shared by player drawers and modal cards.
struct HillsCloseCircleButton: View {
	let accessibilityLabel: String
	var iconSize: CGFloat = 10.5
	let action: () -> Void

	var body: some View {
		Button(action: action) {
			Image(systemName: "xmark")
				.playerGlyph(inkSize: iconSize, weight: .semibold)
				.foregroundStyle(HillsPlayerChrome.textPrimary)
				.frame(width: 32, height: 32)
				.background(Color.white.opacity(0.08), in: Circle())
				.contentShape(Circle())
		}
		.buttonStyle(.plain)
		.accessibilityLabel(accessibilityLabel)
	}
}

/// Floating Hills dark-glass drawer mirroring JS `PlayerSideDrawer` and Android `HillsSideDrawer`:
/// right-aligned floating panel in landscape (44% width, 280..368pt),
/// bottom floating rounded card in portrait (68% height, 14pt horizontal margins).
struct HillsSideDrawer<HeaderLeft: View, Content: View>: View {
	let title: String
	let closeLabel: String
	let onDismiss: () -> Void
	var fillHeight = false
	let hasHeaderLeft: Bool
	@ViewBuilder let headerLeft: () -> HeaderLeft
	@ViewBuilder let content: () -> Content

	init(
		title: String,
		closeLabel: String,
		onDismiss: @escaping () -> Void,
		fillHeight: Bool = false,
		hasHeaderLeft: Bool,
		@ViewBuilder headerLeft: @escaping () -> HeaderLeft,
		@ViewBuilder content: @escaping () -> Content
	) {
		self.title = title
		self.closeLabel = closeLabel
		self.onDismiss = onDismiss
		self.fillHeight = fillHeight
		self.hasHeaderLeft = hasHeaderLeft
		self.headerLeft = headerLeft
		self.content = content
	}

	var body: some View {
		GeometryReader { geometry in
			let size = geometry.size
			let safe = geometry.safeAreaInsets
			let fullWidth = size.width + safe.leading + safe.trailing
			let fullHeight = size.height + safe.top + safe.bottom
			let isLandscape = fullWidth > fullHeight
			let edgeRight = max(safe.trailing, HillsPlayerChrome.horizontalEdgeMin)
			let edgeTop = max(safe.top, 12)
			let edgeBottom = max(safe.bottom, 10)
			let panelWidth = min(368, max(280, (fullWidth * 0.44).rounded()))
			let portraitHeight = (fullHeight * 0.68).rounded()
			let landscapeHeight = max(0, fullHeight - edgeTop - edgeBottom)

			ZStack(alignment: isLandscape ? .trailing : .bottom) {
				HillsPlayerChrome.drawerBackdrop
					.ignoresSafeArea()
					.onTapGesture(perform: onDismiss)

				VStack(spacing: 0) {
					HStack(spacing: 8) {
						if hasHeaderLeft {
							headerLeft()
						} else {
							Text(title)
								.font(.system(size: 15, weight: .semibold))
								.foregroundStyle(HillsPlayerChrome.textPrimary)
								.lineLimit(1)
						}
						Spacer(minLength: 8)
						HillsCloseCircleButton(accessibilityLabel: closeLabel, action: onDismiss)
					}
					.padding(.horizontal, 14)
					.padding(.vertical, 10)

					Rectangle()
						.fill(HillsPlayerChrome.popoverDivider)
						.frame(height: 0.5)

					content()
						.frame(
							maxWidth: .infinity,
							maxHeight: (isLandscape || fillHeight) ? .infinity : nil
						)
				}
				.background(
					HillsPlayerChrome.popoverSurface,
					in: RoundedRectangle(cornerRadius: 16, style: .continuous)
				)
				.overlay(
					RoundedRectangle(cornerRadius: 16, style: .continuous)
						.stroke(HillsPlayerChrome.pillBorder, lineWidth: HillsPlayerChrome.pillBorderWidth)
				)
				.clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
				.contentShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
				.onTapGesture {}
				.shadow(color: .black.opacity(0.48), radius: 18, y: 8)
				.frame(
					width: isLandscape ? panelWidth : nil,
					height: isLandscape ? landscapeHeight : (fillHeight ? portraitHeight : nil)
				)
				.frame(maxHeight: isLandscape ? nil : portraitHeight)
				.padding(.top, isLandscape ? edgeTop : 0)
				.padding(.bottom, edgeBottom)
				.padding(.leading, isLandscape ? 0 : HillsPlayerChrome.horizontalEdgeMin)
				.padding(.trailing, isLandscape ? edgeRight : HillsPlayerChrome.horizontalEdgeMin)
			}
			.frame(maxWidth: .infinity, maxHeight: .infinity)
			.ignoresSafeArea()
		}
		.preferredColorScheme(.dark)
	}
}

extension HillsSideDrawer where HeaderLeft == EmptyView {
	init(
		title: String,
		closeLabel: String,
		onDismiss: @escaping () -> Void,
		fillHeight: Bool = false,
		@ViewBuilder content: @escaping () -> Content
	) {
		self.title = title
		self.closeLabel = closeLabel
		self.onDismiss = onDismiss
		self.fillHeight = fillHeight
		self.hasHeaderLeft = false
		self.headerLeft = { EmptyView() }
		self.content = content
	}
}

extension Image {
	func playerGlyph(inkSize: CGFloat, weight: Font.Weight = .semibold) -> some View {
		resizable()
			.scaledToFit()
			.font(.body.weight(weight))
			.frame(width: inkSize, height: inkSize)
	}
}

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

	private var buttonSize: CGFloat { HillsPlayerChrome.pillButtonSize }

	private static let clockFormatter: DateFormatter = {
		let formatter = DateFormatter()
		formatter.dateFormat = "HH:mm"
		return formatter
	}()

	@State private var throughputText: String?
	@State private var batteryPercent: Int?
	@State private var batteryCharging = false
	@State private var moreFrame: CGRect = .zero

	var body: some View {
		VStack(spacing: 4) {
			// Hills top status row: centered wall clock + right-aligned HW+/TC, throughput, and battery
			ZStack {
				TimelineView(.periodic(from: .now, by: 15)) { context in
					Text(Self.clockFormatter.string(from: context.date))
						.font(.system(size: 13, weight: .semibold).monospacedDigit())
						.foregroundStyle(.white.opacity(0.94))
				}

				HStack(spacing: 8) {
					Spacer()
					if let playMethod = viewModel.playMethod {
						Text(playMethod == "Transcode" ? "TC" : "HW+")
							.font(.system(size: 11, weight: .bold).monospacedDigit())
							.foregroundStyle(.white.opacity(0.88))
					}

					if let throughputText {
						Text(throughputText)
							.font(.system(size: 11, weight: .medium).monospacedDigit())
							.foregroundStyle(.white.opacity(0.78))
					}

					if let batteryPercent {
						HStack(spacing: 3) {
							Text("\(batteryPercent)%")
								.font(.system(size: 11, weight: .medium).monospacedDigit())
								.foregroundStyle(.white.opacity(0.85))
							Image(systemName: Self.batterySymbolName(percent: batteryPercent, charging: batteryCharging))
								.playerGlyph(inkSize: 12, weight: .medium)
								.foregroundStyle(Self.batteryTint(percent: batteryPercent, charging: batteryCharging))
						}
					}
				}
			}
			.frame(minHeight: 18)
			.allowsHitTesting(false)

			HStack(spacing: 8) {
				Button {
					viewModel.close()
				} label: {
					Image(systemName: "chevron.left")
						.playerGlyph(inkSize: 15.5)
						.foregroundStyle(HillsPlayerChrome.textPrimary)
						.frame(width: HillsPlayerChrome.pillHeight, height: HillsPlayerChrome.pillHeight)
						.background(HillsPlayerChrome.pillFill, in: Circle())
						.overlay(Circle().stroke(HillsPlayerChrome.pillBorder, lineWidth: HillsPlayerChrome.pillBorderWidth))
						.contentShape(Circle())
				}
				.accessibilityLabel(viewModel.str("close", "Close"))

				if let group = viewModel.syncPlay {
					Text("\(group.groupName) · \(group.connected ? group.status : viewModel.syncStr("reconnecting", "Reconnecting"))")
						.font(.caption.weight(.semibold))
						.foregroundStyle(.white)
						.lineLimit(1)
						.padding(.horizontal, 8)
						.padding(.vertical, 3)
						.background(HillsPlayerChrome.pillFill, in: Capsule())
						.overlay(Capsule().stroke(HillsPlayerChrome.pillBorder, lineWidth: HillsPlayerChrome.pillBorderWidth))
				}

				Spacer(minLength: 12)

				HStack(spacing: 2) {
					if viewModel.capabilities.zoom {
						barButton(
							systemName: viewModel.isZoomedToFill
								? "arrow.down.right.and.arrow.up.left"
								: "arrow.up.left.and.arrow.down.right",
							inkSize: 16
						) {
							viewModel.toggleZoomToFill()
						}
					}

					if viewModel.capabilities.rotate {
						barButton(systemName: "rotate.right", inkSize: 20) {
							viewModel.requestRotate()
						}
						.accessibilityLabel(viewModel.str("rotate", "Rotate"))
					}

					if !viewModel.qualityMenu.isEmpty {
						QualityMenu(viewModel: viewModel) {
							Image(systemName: "slider.horizontal.3")
								.playerGlyph(inkSize: 16.5)
								.foregroundStyle(HillsPlayerChrome.textPrimary)
								.frame(width: buttonSize, height: buttonSize)
								.contentShape(Rectangle())
						}
						.accessibilityLabel(viewModel.str("quality", "Quality"))
					}

					MoreMenu(
						viewModel: viewModel,
						compact: false,
						foldsPictureInPicture: true,
						castAnchor: moreFrame
					) {
						Image(systemName: "ellipsis")
							.playerGlyph(inkSize: 17.5)
							.rotationEffect(.degrees(90))
							.foregroundStyle(HillsPlayerChrome.textPrimary)
							.frame(width: buttonSize, height: buttonSize)
							.contentShape(Rectangle())
					}
					.background(
						GeometryReader { proxy in
							Color.clear
								.onAppear { moreFrame = proxy.frame(in: .global) }
								.onChange(of: proxy.frame(in: .global)) { moreFrame = $0 }
						}
					)
				}
				.padding(.horizontal, 3)
				.frame(height: HillsPlayerChrome.pillHeight)
				.background(HillsPlayerChrome.pillFill, in: Capsule())
				.overlay(Capsule().stroke(HillsPlayerChrome.pillBorder, lineWidth: HillsPlayerChrome.pillBorderWidth))
			}
		}
		.task {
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

	private func barButton(systemName: String, inkSize: CGFloat, action: @escaping () -> Void) -> some View {
		Button(action: action) {
			Image(systemName: systemName)
				.playerGlyph(inkSize: inkSize)
				.foregroundStyle(.white)
				.frame(width: buttonSize, height: buttonSize)
				.contentShape(Rectangle())
		}
	}
}
#endif
