#if os(iOS)
import SwiftUI

/// Where a popover sits relative to its trigger, mirroring JS `PlayerPopoverMenu`.
enum PlayerPopoverPlacement {
	case bottomStart
	case bottomEnd
	case topEnd
	case leftCenter
}

enum PlayerPopoverSize {
	case compact
	case standard
}

struct PlayerPopoverPage {
	let title: String?
	let items: [PlayerPopoverItem]
}

struct PlayerPopoverRequest: Identifiable {
	let id = UUID()
	let placement: PlayerPopoverPlacement
	let size: PlayerPopoverSize
	let title: String?
	let items: [PlayerPopoverItem]
	let anchor: CGRect?
	let closeLabel: String
	let backLabel: String
}

/// One row of a Hills player popover. Mirrors JS `PlayerPopoverItem`.
struct PlayerPopoverItem: Identifiable {
	enum Kind {
		case action(() -> Void)
		case submenu([PlayerPopoverItem])
		case header
		case divider
	}

	let id: String
	let label: String
	let subtitle: String?
	let value: String?
	let icon: String?
	let selected: Bool
	let disabled: Bool
	let kind: Kind

	static func action(
		id: String,
		label: String,
		subtitle: String? = nil,
		value: String? = nil,
		icon: String? = nil,
		selected: Bool = false,
		disabled: Bool = false,
		action: @escaping () -> Void
	) -> PlayerPopoverItem {
		PlayerPopoverItem(
			id: id, label: label, subtitle: subtitle, value: value, icon: icon,
			selected: selected, disabled: disabled, kind: .action(action)
		)
	}

	static func submenu(
		id: String,
		label: String,
		value: String? = nil,
		icon: String? = nil,
		disabled: Bool = false,
		items: [PlayerPopoverItem]
	) -> PlayerPopoverItem {
		PlayerPopoverItem(
			id: id, label: label, subtitle: nil, value: value, icon: icon,
			selected: false, disabled: disabled, kind: .submenu(items)
		)
	}

	static func header(id: String, label: String) -> PlayerPopoverItem {
		PlayerPopoverItem(
			id: id, label: label, subtitle: nil, value: nil, icon: nil,
			selected: false, disabled: false, kind: .header
		)
	}

	static func divider(id: String) -> PlayerPopoverItem {
		PlayerPopoverItem(
			id: id, label: "", subtitle: nil, value: nil, icon: nil,
			selected: false, disabled: false, kind: .divider
		)
	}
}

/// One popover at a time, drawn over the player rather than in a system Menu.
final class PlayerPopoverCoordinator: ObservableObject {
	@Published private(set) var active: PlayerPopoverRequest?
	private var dismissHandler: (() -> Void)?

	func open(_ request: PlayerPopoverRequest, onDismiss: @escaping () -> Void) {
		dismissHandler = onDismiss
		active = request
	}

	/// Close from an action; the action schedules its own auto-hide.
	func close() {
		active = nil
		dismissHandler = nil
	}

	/// Close from the backdrop/back; return control to the player chrome.
	func dismiss() {
		let handler = dismissHandler
		active = nil
		dismissHandler = nil
		handler?()
	}
}

/// Trigger wrapper that measures its own frame and opens the custom popover.
struct HillsPopoverMenu<Label: View>: View {
	@ObservedObject var viewModel: PlayerViewModel
	let title: String?
	var placement: PlayerPopoverPlacement = .bottomEnd
	var size: PlayerPopoverSize = .standard
	var disabled = false
	let accessibilityLabel: String
	let items: () -> [PlayerPopoverItem]
	@ViewBuilder let label: () -> Label
	@EnvironmentObject private var coordinator: PlayerPopoverCoordinator
	@State private var anchor: CGRect?

	var body: some View {
		Button {
			let entries = items()
			guard !disabled, !entries.isEmpty else { return }
			viewModel.menuInteractionStarted()
			coordinator.open(
				PlayerPopoverRequest(
					placement: placement,
					size: size,
					title: title,
					items: entries,
					anchor: anchor,
					closeLabel: viewModel.str("close", "Close"),
					backLabel: viewModel.str("back", "Back")
				),
				onDismiss: { viewModel.scheduleAutoHide() }
			)
		} label: {
			label()
		}
		.buttonStyle(PopoverTriggerButtonStyle())
		.disabled(disabled)
		.background(
			GeometryReader { proxy in
				Color.clear
					.onAppear { anchor = proxy.frame(in: .global) }
					.onChange(of: proxy.frame(in: .global)) { newFrame in
						anchor = newFrame
					}
			}
		)
		.accessibilityLabel(accessibilityLabel)
	}
}

private struct PopoverTriggerButtonStyle: ButtonStyle {
	func makeBody(configuration: Configuration) -> some View {
		configuration.label
			.opacity(configuration.isPressed ? 0.85 : 1)
	}
}
#endif
