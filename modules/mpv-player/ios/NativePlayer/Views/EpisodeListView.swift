#if os(iOS)
import SwiftUI

/// In-player episode picker, rendered as a floating Hills side drawer (right in landscape,
/// bottom floating card in portrait) mirroring JS `EpisodeList.tsx` and Android `EpisodeListSheet.kt`.
struct EpisodeListView: View {
	@ObservedObject var viewModel: PlayerViewModel

	var body: some View {
		HillsSideDrawer(
			title: viewModel.str("episodes", "Episodes"),
			closeLabel: viewModel.str("close", "Close"),
			onDismiss: {
				viewModel.showEpisodeList = false
				viewModel.scheduleAutoHide()
			},
			fillHeight: true
		) {
			ScrollViewReader { proxy in
				ScrollView(showsIndicators: false) {
					LazyVStack(spacing: 6) {
						ForEach(Array(viewModel.episodeList.enumerated()), id: \.element.itemId) { _, episode in
							Button {
								viewModel.selectEpisode(episode)
							} label: {
								row(for: episode)
							}
							.buttonStyle(EpisodeRowButtonStyle(isCurrent: episode.isCurrent))
							.id(episode.itemId)
						}
					}
					.padding(10)
				}
				.onAppear {
					if let current = viewModel.episodeList.first(where: { $0.isCurrent }) {
						proxy.scrollTo(current.itemId, anchor: .center)
					}
				}
			}
		}
	}

	private func row(for episode: EpisodeListItemRecord) -> some View {
		HStack(spacing: 10) {
			// 16:9 thumbnail (96x54), matching JS EpisodeList.tsx
			ZStack {
				thumbnail(for: episode)

				if episode.isCurrent {
					Image(systemName: "play.fill")
						.playerGlyph(inkSize: 7.5, weight: .bold)
						.foregroundStyle(Color(red: 16 / 255, green: 17 / 255, blue: 20 / 255))
						.frame(width: 18, height: 18)
						.background(Color.white, in: Circle())
						.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
						.padding(4)
				} else if episode.played {
					Image(systemName: "checkmark")
						.playerGlyph(inkSize: 8, weight: .bold)
						.foregroundStyle(.white)
						.frame(width: 18, height: 18)
						.background(Color(red: 18 / 255, green: 22 / 255, blue: 29 / 255, opacity: 0.8), in: Circle())
						.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topTrailing)
						.padding(4)
				}

				if episode.progressPercent > 0 && episode.progressPercent < 98 {
					GeometryReader { geometry in
						ZStack(alignment: .leading) {
							Rectangle().fill(Color.white.opacity(0.22))
							Rectangle()
								.fill(Color.white)
								.frame(width: geometry.size.width * min(1, max(0, episode.progressPercent / 100)))
						}
						.frame(height: 3)
						.frame(maxHeight: .infinity, alignment: .bottom)
					}
				}
			}
			.frame(width: 96, height: 54)
			.background(Color.white.opacity(0.06))
			.clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))

			VStack(alignment: .leading, spacing: 2) {
				HStack(spacing: 5) {
					if let index = episode.indexNumber {
						Text("E\(index)")
							.font(.system(size: 11.5, weight: .bold).monospacedDigit())
							.foregroundStyle(episode.isCurrent ? Color.white : HillsPlayerChrome.textSecondary)
					}
					Text(episode.title)
						.font(.system(size: 13.5, weight: episode.isCurrent ? .bold : .medium))
						.foregroundStyle(HillsPlayerChrome.textPrimary)
						.lineLimit(1)
				}
				if let runtime = episode.runtime, !runtime.isEmpty {
					Text(runtime)
						.font(.system(size: 11).monospacedDigit())
						.foregroundStyle(HillsPlayerChrome.textSecondary)
						.lineLimit(1)
				}
				if let overview = episode.overview, !overview.isEmpty {
					Text(overview)
						.font(.system(size: 11))
						.foregroundStyle(HillsPlayerChrome.textSecondary.opacity(0.72))
						.lineLimit(2)
				}
			}
			.frame(maxWidth: .infinity, alignment: .leading)
		}
		.padding(8)
		.overlay(
			RoundedRectangle(cornerRadius: 12, style: .continuous)
				.stroke(episode.isCurrent ? HillsPlayerChrome.pillBorder : Color.clear, lineWidth: 0.5)
		)
		.contentShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
	}

	@ViewBuilder
	private func thumbnail(for episode: EpisodeListItemRecord) -> some View {
		if let imageUrl = episode.imageUrl, let url = URL(string: imageUrl) {
			RemoteImage(url: url, headers: viewModel.imageHeaders) {
				placeholder
			}
		} else {
			placeholder
		}
	}

	private var placeholder: some View {
		ZStack {
			Color.white.opacity(0.06)
			Image(systemName: "film")
				.playerGlyph(inkSize: 16.5, weight: .regular)
				.foregroundStyle(HillsPlayerChrome.textSecondary)
		}
	}
}

private struct EpisodeRowButtonStyle: ButtonStyle {
	let isCurrent: Bool

	func makeBody(configuration: Configuration) -> some View {
		configuration.label
			.background(
				configuration.isPressed
					? Color.white.opacity(0.16)
					: (isCurrent ? HillsPlayerChrome.popoverRowSelected : Color.clear),
				in: RoundedRectangle(cornerRadius: 12, style: .continuous)
			)
			.contentShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
	}
}
#endif
