#if os(iOS)
import SwiftUI

/// In-player remote subtitle search, rendered as a centered floating Hills card mirroring
/// JS `SubtitleSearchPanel.tsx` and Android `SubtitleSearchSheet.kt`.
struct SubtitleSearchView: View {
	@ObservedObject var viewModel: PlayerViewModel

	var body: some View {
		GeometryReader { geometry in
			let maxCardHeight = max(220, (geometry.size.height * 0.82).rounded())
			ZStack {
				Color.black.opacity(0.56)
					.ignoresSafeArea()
					.onTapGesture(perform: dismiss)

				VStack(spacing: 12) {
					HStack {
						Text(viewModel.str("searchSubtitles", "Search subtitles"))
							.font(.system(size: 16, weight: .semibold))
							.foregroundStyle(HillsPlayerChrome.textPrimary)
							.lineLimit(1)
						Spacer(minLength: 8)
						HillsCloseCircleButton(
							accessibilityLabel: viewModel.str("close", "Close"),
							iconSize: 11.5,
							action: dismiss
						)
					}

					if !viewModel.subtitleSearchLanguages.isEmpty {
						ScrollView(.horizontal, showsIndicators: false) {
							HStack(spacing: 6) {
								ForEach(viewModel.subtitleSearchLanguages, id: \.code) { language in
									let active = language.code == viewModel.subtitleSearchLanguage
									Button {
										viewModel.requestSubtitleSearch(language: language.code)
									} label: {
										Text(language.name)
											.font(.system(size: 12, weight: active ? .semibold : .medium))
											.foregroundStyle(
												active
													? Color(red: 16 / 255, green: 17 / 255, blue: 20 / 255)
													: HillsPlayerChrome.textSecondary
											)
											.padding(.horizontal, 11)
											.padding(.vertical, 5)
											.background(
												active ? Color.white : Color.white.opacity(0.08),
												in: Capsule()
											)
									}
									.buttonStyle(.plain)
									.disabled(viewModel.downloadingResultId != nil)
								}
							}
							.padding(.vertical, 2)
						}
					}

					content
				}
				.padding(16)
				.frame(maxWidth: .infinity, alignment: .leading)
				.frame(maxWidth: 460)
				.frame(maxHeight: maxCardHeight)
				.background(
					Color(red: 18 / 255, green: 19 / 255, blue: 24 / 255, opacity: 0.96),
					in: RoundedRectangle(cornerRadius: 18, style: .continuous)
				)
				.overlay(
					RoundedRectangle(cornerRadius: 18, style: .continuous)
						.stroke(HillsPlayerChrome.pillBorder, lineWidth: 0.5)
				)
				.clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
				.contentShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
				.onTapGesture {}
				.padding(20)
			}
			.frame(maxWidth: .infinity, maxHeight: .infinity)
		}
		.preferredColorScheme(.dark)
	}

	private func dismiss() {
		viewModel.showSubtitleSearch = false
		viewModel.scheduleAutoHide()
	}

	@ViewBuilder
	private var content: some View {
		switch viewModel.subtitleSearchStatus {
		case "searching":
			centerBox {
				ProgressView().tint(HillsPlayerChrome.textPrimary)
			}
		case "error":
			centerBox {
				Text(viewModel.subtitleSearchError ?? viewModel.str("searchFailed", "Search failed"))
					.font(.system(size: 13))
					.foregroundStyle(HillsPlayerChrome.textSecondary)
					.multilineTextAlignment(.center)
					.lineLimit(4)
			}
		default:
			if viewModel.subtitleSearchResults.isEmpty {
				centerBox {
					Text(viewModel.str("noSubtitlesFound", "No subtitles found"))
						.font(.system(size: 13))
						.foregroundStyle(HillsPlayerChrome.textSecondary)
						.multilineTextAlignment(.center)
				}
			} else {
				VStack(spacing: 8) {
					if let message = viewModel.subtitleSearchError {
						Text(message)
							.font(.system(size: 12))
							.foregroundStyle(Color(red: 239 / 255, green: 146 / 255, blue: 152 / 255))
							.frame(maxWidth: .infinity, alignment: .leading)
					}
					ScrollView(showsIndicators: false) {
						LazyVStack(spacing: 2) {
							ForEach(Array(viewModel.subtitleSearchResults.enumerated()), id: \.offset) { _, result in
								Button {
									viewModel.downloadSubtitleResult(result)
								} label: {
									row(for: result)
								}
								.buttonStyle(SubtitleResultButtonStyle())
								.disabled(viewModel.downloadingResultId != nil)
							}
						}
					}
					.frame(maxHeight: 280)
				}
			}
		}
	}

	private func centerBox<Content: View>(@ViewBuilder _ body: () -> Content) -> some View {
		VStack {
			body()
		}
		.frame(maxWidth: .infinity, minHeight: 140)
		.padding(.horizontal, 12)
	}

	private func row(for result: SubtitleSearchResultRecord) -> some View {
		let metaParts: [String] = [
			result.format.flatMap { $0.isEmpty ? nil : $0.uppercased() },
			result.providerName.isEmpty ? nil : result.providerName,
			result.isHashMatch ? "Hash" : nil,
		].compactMap { $0 }

		return HStack(spacing: 12) {
			VStack(alignment: .leading, spacing: 2) {
				Text(result.name)
					.font(.system(size: 13, weight: .medium))
					.foregroundStyle(HillsPlayerChrome.textPrimary)
					.lineLimit(2)
				if !metaParts.isEmpty {
					Text(metaParts.joined(separator: " · "))
						.font(.system(size: 11))
						.foregroundStyle(Color(red: 203 / 255, green: 213 / 255, blue: 225 / 255))
						.lineLimit(1)
				}
			}
			.frame(maxWidth: .infinity, alignment: .leading)

			if viewModel.downloadingResultId == result.id {
				ProgressView()
					.controlSize(.small)
					.tint(HillsPlayerChrome.textPrimary)
			} else {
				Image(systemName: "arrow.down.circle")
					.playerGlyph(inkSize: 16, weight: .medium)
					.foregroundStyle(HillsPlayerChrome.textPrimary)
			}
		}
		.padding(.horizontal, 10)
		.padding(.vertical, 10)
		.contentShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
	}
}

private struct SubtitleResultButtonStyle: ButtonStyle {
	func makeBody(configuration: Configuration) -> some View {
		configuration.label
			.background(
				configuration.isPressed ? Color.white.opacity(0.10) : Color.clear,
				in: RoundedRectangle(cornerRadius: 10, style: .continuous)
			)
	}
}
#endif
