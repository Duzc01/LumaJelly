#if os(iOS)
import SwiftUI

private let popoverSelectedFill = Color.white.opacity(0.11)
private let popoverPressedFill = Color.white.opacity(0.16)
private let popoverDivider = Color.white.opacity(0.09)

/// Draws the active popover above the player, with a full-screen tap catcher behind it.
struct PlayerPopoverOverlay: View {
	let request: PlayerPopoverRequest
	@ObservedObject var coordinator: PlayerPopoverCoordinator
	var onInteraction: () -> Void = {}
	@State private var stack: [PlayerPopoverPage] = []

	private var page: PlayerPopoverPage {
		stack.last ?? PlayerPopoverPage(title: request.title, items: request.items)
	}

	var body: some View {
		GeometryReader { geometry in
			let screenSize = geometry.size
			let width = min(
				request.size == .compact ? 184 : 276,
				max(0, screenSize.width - 24)
			)
			let maxHeight = min(320, max(180, screenSize.height * 0.72))

			ZStack(alignment: .topLeading) {
				Button {
					coordinator.dismiss()
				} label: {
					Color.clear.contentShape(Rectangle())
				}
				.buttonStyle(.plain)
				.accessibilityLabel(request.closeLabel)
				.frame(maxWidth: .infinity, maxHeight: .infinity)

				PlayerPopoverCard(
					page: page,
					isSubpage: !stack.isEmpty,
					backLabel: request.backLabel,
					width: width,
					maxHeight: maxHeight,
					onBack: {
						if !stack.isEmpty { stack.removeLast() }
					},
					onPush: { submenu in
						stack.append(PlayerPopoverPage(title: submenu.label, items: submenu.items))
					},
					onAction: { action in
						coordinator.close()
						action()
						onInteraction()
					}
				)
				.modifier(
					PlayerPopoverLayout(
						anchor: request.anchor,
						screenSize: screenSize,
						placement: request.placement,
						width: width,
						maxHeight: maxHeight
					)
				)
			}
		}
		.ignoresSafeArea()
	}
}

/// Places the card using the same clamping rules as JS `resolvePopoverPosition`.
private struct PlayerPopoverLayout: Layout {
	let anchor: CGRect?
	let screenSize: CGSize
	let placement: PlayerPopoverPlacement
	let width: CGFloat
	let maxHeight: CGFloat

	func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
		screenSize
	}

	func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
		guard let subview = subviews.first else { return }
		let content = subview.sizeThatFits(ProposedViewSize(width: width, height: maxHeight))
		let origin = origin(contentHeight: content.height)
		subview.place(
			at: CGPoint(x: origin.x - bounds.minX, y: origin.y - bounds.minY),
			anchor: .topLeading,
			proposal: ProposedViewSize(width: width, height: maxHeight)
		)
	}

	private func origin(contentHeight: CGFloat) -> CGPoint {
		let margin: CGFloat = 12
		let gap: CGFloat = 8
		let clampX: (CGFloat) -> CGFloat = { raw in
			max(margin, min(raw, screenSize.width - width - margin))
		}
		let clampTop: (CGFloat) -> CGFloat = { raw in
			max(margin, min(raw, screenSize.height - min(maxHeight, 160) - margin))
		}

		guard let anchor else {
			let left = max(margin, screenSize.width - width - margin)
			if placement == .topEnd {
				return CGPoint(x: left, y: screenSize.height - max(margin, 72) - contentHeight)
			}
			if placement == .bottomStart {
				return CGPoint(x: margin, y: max(margin, 56))
			}
			return CGPoint(x: left, y: max(margin, 56))
		}

		switch placement {
		case .leftCenter:
			let rawLeft = anchor.minX - width - gap
			let rawTop = anchor.midY - min(maxHeight, 220) / 2
			return CGPoint(x: clampX(rawLeft), y: clampTop(rawTop))
		case .topEnd:
			let rawLeft = anchor.maxX - width
			let rawBottom = screenSize.height - anchor.minY + gap
			let bottom = max(margin, min(rawBottom, screenSize.height - margin - 80))
			return CGPoint(
				x: clampX(rawLeft),
				y: screenSize.height - bottom - contentHeight
			)
		case .bottomEnd:
			let rawLeft = anchor.maxX - width
			let rawTop = anchor.maxY + gap
			return CGPoint(x: clampX(rawLeft), y: clampTop(rawTop))
		case .bottomStart:
			let rawLeft = anchor.minX
			let rawTop = anchor.maxY + gap
			return CGPoint(x: clampX(rawLeft), y: clampTop(rawTop))
		}
	}
}

private struct PlayerPopoverCard: View {
	let page: PlayerPopoverPage
	let isSubpage: Bool
	let backLabel: String
	let width: CGFloat
	let maxHeight: CGFloat
	let onBack: () -> Void
	let onPush: (PlayerPopoverItem) -> Void
	let onAction: ((() -> Void) -> Void)

	private var hasHeader: Bool {
		isSubpage || !(page.title ?? "").isEmpty
	}

	var body: some View {
		ViewThatFits(in: .vertical) {
			cardBody(scrolls: false)
			cardBody(scrolls: true)
		}
		.padding(6)
		.frame(width: width, maxHeight: maxHeight, alignment: .top)
		.background(
			HillsPlayerChrome.popoverSurface,
			in: RoundedRectangle(cornerRadius: 12, style: .continuous)
		)
		.overlay(
			RoundedRectangle(cornerRadius: 12, style: .continuous)
				.stroke(HillsPlayerChrome.pillBorder, lineWidth: 0.75)
		)
		.clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
		.contentShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
		.onTapGesture {}
		.shadow(color: .black.opacity(0.45), radius: 16, y: 8)
	}

	private func cardBody(scrolls: Bool) -> some View {
		VStack(spacing: 0) {
			if isSubpage {
				Button(action: onBack) {
					HStack(spacing: 6) {
						Image(systemName: "chevron.left")
							.playerGlyph(inkSize: 11, weight: .semibold)
						Text(page.title ?? "")
							.font(.system(size: 13, weight: .semibold))
							.lineLimit(1)
							.frame(maxWidth: .infinity, alignment: .leading)
					}
					.foregroundStyle(HillsPlayerChrome.textPrimary)
					.frame(minHeight: 34)
					.padding(.horizontal, 6)
					.contentShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
				}
				.buttonStyle(PopoverRowButtonStyle(selected: false, disabled: false))
				.accessibilityLabel(backLabel)
				.padding(.bottom, 4)
				Rectangle()
					.fill(popoverDivider)
					.frame(height: 0.5)
			} else if let title = page.title, !title.isEmpty {
				Text(title)
					.font(.system(size: 12, weight: .semibold))
					.foregroundStyle(HillsPlayerChrome.textSecondary)
					.lineLimit(1)
					.frame(maxWidth: .infinity, alignment: .leading)
					.padding(.horizontal, 10)
					.padding(.vertical, 5)
				Rectangle()
					.fill(popoverDivider)
					.frame(height: 0.5)
			}

			if scrolls {
				ScrollView(showsIndicators: false) {
					rows
				}
				.padding(.top, hasHeader ? 4 : 0)
			} else {
				rows
					.padding(.top, hasHeader ? 4 : 0)
			}
		}
	}

	private var rows: some View {
		VStack(alignment: .leading, spacing: 2) {
			ForEach(page.items) { item in
				row(item)
			}
		}
		.frame(maxWidth: .infinity, alignment: .leading)
	}

	@ViewBuilder
	private func row(_ item: PlayerPopoverItem) -> some View {
		switch item.kind {
		case .divider:
			Rectangle()
				.fill(popoverDivider)
				.frame(height: 0.5)
				.padding(.horizontal, 6)
				.padding(.vertical, 4)
		case .header:
			Text(item.label)
				.font(.system(size: 11, weight: .semibold))
				.foregroundStyle(HillsPlayerChrome.textSecondary)
				.lineLimit(1)
				.padding(.horizontal, 10)
				.padding(.top, 6)
				.padding(.bottom, 3)
				.frame(maxWidth: .infinity, alignment: .leading)
		case let .submenu(items):
			PlayerPopoverRow(item: item, isSubmenu: true) {
				guard !item.disabled else { return }
				onPush(PlayerPopoverItem.submenu(
					id: item.id, label: item.label, value: item.value,
					icon: item.icon, disabled: item.disabled, items: items
				))
			}
		case let .action(action):
			PlayerPopoverRow(item: item, isSubmenu: false) {
				guard !item.disabled else { return }
				onAction(action)
			}
		}
	}
}

private struct PlayerPopoverRow: View {
	let item: PlayerPopoverItem
	let isSubmenu: Bool
	let action: () -> Void
	@Environment(\.remoteAccent) private var accent

	private var showsTrailing: Bool {
		isSubmenu || !(item.value ?? "").isEmpty || item.selected
	}

	var body: some View {
		Button(action: action) {
			HStack(spacing: 8) {
				if let icon = item.icon {
					Image(systemName: icon)
						.playerGlyph(inkSize: 15, weight: .medium)
						.foregroundStyle(HillsPlayerChrome.textPrimary)
						.frame(width: 20, height: 20)
				}
				VStack(alignment: .leading, spacing: 2) {
					Text(item.label)
						.font(.system(size: 13.5, weight: .medium))
						.foregroundStyle(HillsPlayerChrome.textPrimary)
						.lineLimit(1)
					if let subtitle = item.subtitle, !subtitle.isEmpty {
						Text(subtitle)
							.font(.system(size: 11.5))
							.foregroundStyle(HillsPlayerChrome.textSecondary)
							.lineLimit(1)
					}
				}
				.frame(maxWidth: .infinity, alignment: .leading)

				if showsTrailing {
					HStack(spacing: 4) {
						if let value = item.value, !value.isEmpty {
							Text(value)
								.font(.system(size: 12).monospacedDigit())
								.foregroundStyle(HillsPlayerChrome.textSecondary)
								.lineLimit(1)
								.frame(maxWidth: 96, alignment: .trailing)
						}
						if isSubmenu {
							Image(systemName: "chevron.right")
								.playerGlyph(inkSize: 10.5, weight: .semibold)
								.foregroundStyle(HillsPlayerChrome.textSecondary)
								.frame(width: 18, height: 18)
						} else if item.selected {
							Image(systemName: "checkmark")
								.playerGlyph(inkSize: 11.5, weight: .semibold)
								.foregroundStyle(accent)
								.frame(width: 18, height: 18)
						}
					}
				}
			}
			.padding(.horizontal, 10)
			.padding(.vertical, 8)
			.frame(minHeight: 40, alignment: .leading)
		}
		.buttonStyle(PopoverRowButtonStyle(selected: item.selected, disabled: item.disabled))
		.disabled(item.disabled)
		.accessibilityAddTraits(item.selected ? .isSelected : [])
	}
}

private struct PopoverRowButtonStyle: ButtonStyle {
	let selected: Bool
	let disabled: Bool

	func makeBody(configuration: Configuration) -> some View {
		configuration.label
			.background(
				configuration.isPressed && !disabled
					? popoverPressedFill
					: (selected ? popoverSelectedFill : Color.clear),
				in: RoundedRectangle(cornerRadius: 8, style: .continuous)
			)
			.opacity(disabled && !selected ? 0.4 : 1)
			.contentShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
	}
}
#endif
