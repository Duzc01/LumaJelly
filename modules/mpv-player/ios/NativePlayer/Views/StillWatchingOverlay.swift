#if os(iOS)
import SwiftUI

/// "Are you still watching?" — shown at EOF when the autoplay episode cap is
/// reached (mirror of the JS ContinueWatchingOverlay and Android StillWatchingOverlay).
struct StillWatchingOverlay: View {
	@ObservedObject var viewModel: PlayerViewModel

	var body: some View {
		GeometryReader { geometry in
			ZStack {
				Color.black.opacity(0.70)
					.ignoresSafeArea()
					.onTapGesture {}

				VStack(spacing: 0) {
					Text(viewModel.str("stillWatching", "Are you still watching?"))
						.font(.system(size: 24, weight: .bold))
						.foregroundStyle(.white)
						.multilineTextAlignment(.center)
						.padding(.vertical, 16)

					Button {
						viewModel.continueWatchingTapped()
					} label: {
						Text(viewModel.str("continueWatching", "Continue watching"))
							.font(.system(size: 16, weight: .bold))
							.foregroundStyle(Color(red: 16 / 255, green: 17 / 255, blue: 20 / 255))
							.frame(maxWidth: .infinity)
							.frame(height: 44)
							.background(
								.white,
								in: RoundedRectangle(cornerRadius: 12, style: .continuous)
							)
							.overlay(
								RoundedRectangle(cornerRadius: 12, style: .continuous)
									.stroke(Color.white.opacity(0.8), lineWidth: 1)
							)
					}
					.buttonStyle(.plain)
					.frame(width: geometry.size.width * 2 / 3)
					.padding(.vertical, 16)

					Button {
						viewModel.stillWatchingCloseTapped()
					} label: {
						Text(viewModel.str("goBack", "Go back"))
							.font(.system(size: 16, weight: .bold))
							.foregroundStyle(.white)
							.frame(maxWidth: .infinity)
							.frame(height: 44)
					}
					.buttonStyle(.plain)
					.frame(width: geometry.size.width * 2 / 3)
				}
				.padding(.horizontal, 16)
			}
			.frame(maxWidth: .infinity, maxHeight: .infinity)
		}
	}
}
#endif
