#if os(iOS)
import SwiftUI

/// Skip pill for the segment the position is in (intro, credits, recap,
/// commercial or preview), visible even when the rest of the chrome is hidden.
struct SkipSegmentButton: View {
	@ObservedObject var viewModel: PlayerViewModel
	let segment: MediaSegmentRecord

	var body: some View {
		Button {
			viewModel.skipActiveSegment()
		} label: {
			HStack(spacing: 6) {
				Text(label)
					.font(.subheadline.weight(.semibold))
				Image(systemName: "forward.fill")
					.font(.system(size: 12, weight: .semibold))
			}
			.foregroundStyle(Color(red: 245 / 255, green: 247 / 255, blue: 250 / 255))
			.padding(.horizontal, 16)
			.padding(.vertical, 9)
			.background(Color(red: 28 / 255, green: 33 / 255, blue: 40 / 255, opacity: 0.60), in: Capsule())
			.overlay(Capsule().stroke(.white.opacity(0.10), lineWidth: 0.5))
		}
	}

	private var label: String {
		viewModel.skipLabel(for: segment.type)
	}
}
#endif
