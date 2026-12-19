#if os(tvOS)
import SwiftUI

/// The 16:9 poster of the TV player chrome. The episode shelf cards and the
/// trickplay scrub preview are deliberately the same object — same size, same
/// corner, same frosted band under the text — so both draw through here
/// instead of carrying their own copies of these numbers.
enum TVPoster {
	static let width: CGFloat = 300
	static let height: CGFloat = 168
	static let cornerRadius: CGFloat = 12
	/// Depth of the frosted band that grounds the text.
	static let scrimHeight: CGFloat = 110
	/// Text inset inside the band.
	static let textInsetH: CGFloat = 14
	static let textInsetV: CGFloat = 12
}

/// Frosted gradient rather than a flat black band: a material masked to fade
/// in toward the bottom keeps the artwork visible through it while still
/// grounding the text. The black underlay carries the contrast the material
/// alone cannot guarantee over a bright frame. Stack it over the artwork,
/// under the text; it aligns itself to the bottom of whatever it is in.
@available(tvOS 26.0, *)
struct TVPosterScrim: View {
	var body: some View {
		ZStack {
			LinearGradient(
				colors: [.black.opacity(0), .black.opacity(0.55)],
				startPoint: .top, endPoint: .bottom
			)
			Rectangle()
				.fill(.ultraThinMaterial)
				.mask(
					LinearGradient(
						stops: [
							.init(color: .clear, location: 0),
							.init(color: .black.opacity(0.65), location: 0.5),
							.init(color: .black, location: 1),
						],
						startPoint: .top, endPoint: .bottom
					)
				)
		}
		.frame(height: TVPoster.scrimHeight)
		.frame(maxHeight: .infinity, alignment: .bottom)
	}
}

/// Skip pill for the segment under the playhead, non-focusable on purpose, and shown only while
/// the chrome is hidden: Select triggers the skip via the VC recognizers
/// (Play/Pause stays playback-only). In the full chrome the controls row
/// hosts a focusable Skip button instead.
@available(tvOS 26.0, *)
struct TVSkipPill: View {
	@ObservedObject var viewModel: PlayerViewModel
	let segment: MediaSegmentRecord

	var body: some View {
		Text(viewModel.skipLabel(for: segment.type))
		.font(.callout.weight(.semibold))
		.foregroundStyle(.white)
		.padding(.horizontal, 28)
		.padding(.vertical, 14)
		// Liquid Glass, matching the .glass button style of the controls row —
		// a flat black capsule reads as a foreign tint next to the real material.
		.glassEffect(.regular, in: Capsule())
	}
}

/// Next-episode countdown card. Select = play now, Menu = cancel (VC
/// recognizers); Play/Pause stays playback-only and pausing freezes the
/// countdown. Mirrors NextEpisodeCountdownView content.
@available(tvOS 26.0, *)
struct TVCountdownCard: View {
	@ObservedObject var viewModel: PlayerViewModel
	let next: NextEpisodeRecord
	let remaining: Double

	var body: some View {
		HStack(spacing: 18) {
			if let imageUrl = next.imageUrl, let url = URL(string: imageUrl) {
				RemoteImage(url: url, headers: viewModel.imageHeaders) {
					Color.black.opacity(0.4)
				}
				.frame(width: 168, height: 94)
				.clipShape(RoundedRectangle(cornerRadius: 10))
			}
			VStack(alignment: .leading, spacing: 6) {
				Text("\(viewModel.str("nextEpisode", "Next episode")) · \(Int(remaining))s")
					.font(.caption)
					.foregroundStyle(.white.opacity(0.7))
				Text(next.title)
					.font(.callout.weight(.semibold))
					.foregroundStyle(.white)
					.lineLimit(1)
				if let subtitle = next.subtitle {
					Text(subtitle)
						.font(.caption)
						.foregroundStyle(.white.opacity(0.7))
						.lineLimit(1)
				}
			}
		}
		.padding(18)
		.frame(maxWidth: 620, alignment: .leading)
		.glassEffect(.regular, in: RoundedRectangle(cornerRadius: 18))
	}
}

/// "Are you still watching?" — focusable card (the VC hands the remote to
/// SwiftUI focus while it is up). Same actions as the iOS overlay. The
/// affirmative answer owns default focus so one Select continues playback.
@available(tvOS 26.0, *)
struct TVStillWatchingCard: View {
	private enum Choice: Hashable { case continueWatching, goBack }

	@ObservedObject var viewModel: PlayerViewModel
	let focusCoordinator: TVFocusCoordinator
	@FocusState private var focusedButton: Choice?

	var body: some View {
		VStack(spacing: 28) {
			Text(viewModel.str("stillWatching", "Are you still watching?"))
				.font(.title3.weight(.semibold))
				.foregroundStyle(.white)
			HStack(spacing: 20) {
				Button(viewModel.str("continueWatching", "Continue watching")) {
					viewModel.continueWatchingTapped()
				}
				.focused($focusedButton, equals: .continueWatching)
				Button(viewModel.str("goBack", "Go back")) {
					viewModel.stillWatchingCloseTapped()
				}
				.focused($focusedButton, equals: .goBack)
			}
		}
		.padding(48)
		.glassEffect(.regular, in: RoundedRectangle(cornerRadius: 24))
		.defaultFocus($focusedButton, .continueWatching, priority: .userInitiated)
		.focusSection()
		.tvFocusZone(
			.stillWatching, coordinator: focusCoordinator, focus: $focusedButton,
			target: { Choice.continueWatching })
	}
}

/// Horizontal episode shelf (bottom third). Focusable cards; Select fires
/// the existing onEpisodeSelected intent via viewModel.selectEpisode. The
/// card of the CURRENTLY PLAYING episode owns default focus — the engine
/// scrolls it into view on its first pick (the coordinator only points
/// focus here after the shelf has committed), so the shelf opens oriented
/// on where you are instead of at episode 1.
@available(tvOS 26.0, *)
struct TVEpisodeShelf: View {
	@ObservedObject var viewModel: PlayerViewModel
	let focusCoordinator: TVFocusCoordinator
	@FocusState private var focusedEpisode: String?
	/// See TVControlsRow.focusGate. It matters more here: the shelf's
	/// target is almost never the left-most card, so the engine's repair
	/// had no chance of guessing it.
	@State private var focusGate: String?
	@State private var scrollEpisodeID: String?
	@State private var browsedSeasonID: String?

	init(viewModel: PlayerViewModel, focusCoordinator: TVFocusCoordinator) {
		self.viewModel = viewModel
		self.focusCoordinator = focusCoordinator
		_scrollEpisodeID = State(initialValue: Self.initialEpisodeID(viewModel.displayedEpisodeList))
	}

	private static func initialEpisodeID(_ episodes: [EpisodeListItemRecord]) -> String? {
		episodes.first(where: \.isCurrent)?.itemId ?? episodes.first?.itemId
	}

	var body: some View {
		let episodes = viewModel.displayedEpisodeList
		let initialEpisodeID = Self.initialEpisodeID(episodes)
		let rowHeight = TVPoster.height + 60
		VStack(alignment: .leading, spacing: 16) {
			HStack(spacing: 24) {
				Text(viewModel.str("episodes", "Episodes"))
					.font(.title3.weight(.semibold))
					.foregroundStyle(.white)
				if viewModel.episodeSeasons.count > 1 {
					ScrollView(.horizontal, showsIndicators: false) {
						HStack(spacing: 12) {
							ForEach(viewModel.episodeSeasons, id: \.seasonId) { season in
								let selected = season.seasonId == viewModel.selectedEpisodeSeasonId
								Button {
									guard season.seasonId != viewModel.selectedEpisodeSeasonId else { return }
									browsedSeasonID = season.seasonId
									focusGate = nil
									viewModel.selectEpisodeSeason(season.seasonId)
									scrollEpisodeID = Self.initialEpisodeID(viewModel.displayedEpisodeList)
								} label: {
									Text(season.label)
										.font(.callout.weight(selected ? .bold : .medium))
										.padding(.horizontal, 18)
										.padding(.vertical, 8)
								}
								.buttonStyle(.glass)
								.buttonBorderShape(.capsule)
								.tvFocusGated(initialEpisodeID == nil ? nil : focusGate, season.seasonId)
							}
						}
						.padding(8)
					}
					.clipped()
				}
			}
			.padding(.horizontal, TVChromeMetrics.insetH)

			if viewModel.isLoadingSeasonEpisodes || episodes.isEmpty {
				HStack {
					Spacer()
					if viewModel.isLoadingSeasonEpisodes {
						ProgressView()
							.progressViewStyle(.circular)
							.tint(.white)
					}
					Spacer()
				}
				.frame(height: rowHeight)
			} else {
				ScrollView(.horizontal, showsIndicators: false) {
					HStack(spacing: 28) {
						ForEach(episodes, id: \.itemId) { episode in
							episodeCard(episode)
						}
					}
					.scrollTargetLayout()
					.padding(.horizontal, TVChromeMetrics.insetH)
					.padding(.vertical, 30)
				}
				.scrollPosition(id: $scrollEpisodeID, anchor: .center)
				.frame(height: rowHeight)
				.clipped()
				.id(browsedSeasonID)
			}
		}
		.focusSection()
		.padding(.vertical, 24)
		.frame(maxWidth: .infinity, alignment: .leading)
		.background(
			RoundedRectangle(cornerRadius: 24)
				.fill(Color(red: 22 / 255, green: 27 / 255, blue: 35 / 255).opacity(0.95))
		)
		.clipShape(RoundedRectangle(cornerRadius: 24))
		.overlay {
			RoundedRectangle(cornerRadius: 24)
				.stroke(.white.opacity(0.14), lineWidth: 1)
		}
		.padding(.horizontal, TVChromeMetrics.insetH)
		.padding(.bottom, TVChromeMetrics.insetV)
		.onChange(of: initialEpisodeID) { previous, target in
			guard browsedSeasonID == nil, previous == nil, let target else { return }
			scrollEpisodeID = target
			focusCoordinator.refresh()
		}
		.onExitCommand { viewModel.showEpisodeList = false }
		.onChange(of: focusedEpisode) { newValue in
			// Focus landed - let the other cards back in so the shelf scrolls.
			if newValue != nil { focusGate = nil }
		}
		.tvFocusZone(
			.shelf, coordinator: focusCoordinator, focus: $focusedEpisode,
			gate: $focusGate, target: { focusedEpisode ?? initialEpisodeID ?? scrollEpisodeID ?? "" })
	}

	/// Everything lives INSIDE the card - title and progress overlay the
	/// artwork rather than sitting under it, which is how the TV app's
	/// in-player episode shelf is built. `.card` is what carries the tvOS
	/// focus float (the layer tilts toward your thumb and a specular
	/// highlight tracks across it); it wraps whatever it is given, and here
	/// what it is given is the whole card, so there is nothing left over for
	/// it to draw a platter around.
	private func episodeCard(_ episode: EpisodeListItemRecord) -> some View {
		Button {
			viewModel.selectEpisode(episode)
		} label: {
			ZStack(alignment: .bottomLeading) {
				if let imageUrl = episode.imageUrl, let url = URL(string: imageUrl) {
					RemoteImage(url: url, headers: viewModel.imageHeaders) {
						Color.white.opacity(0.1)
					}
				} else {
					Color.white.opacity(0.1)
				}
				TVPosterScrim()
				VStack(alignment: .leading, spacing: 8) {
					Text(
						episode.indexNumber.map { "\($0). \(episode.title)" } ?? episode.title
					)
					.font(.system(size: 20, weight: .medium))
					.foregroundStyle(.white)
					.lineLimit(1)
					if episode.progressPercent > 0 {
						GeometryReader { geometry in
							Capsule().fill(.white.opacity(0.3))
								.overlay(alignment: .leading) {
									Capsule().fill(.white)
										.frame(
											width: geometry.size.width
												* CGFloat(min(max(episode.progressPercent / 100, 0), 1)))
								}
						}
						.frame(height: 4)
					}
				}
				.padding(.horizontal, TVPoster.textInsetH)
				.padding(.bottom, TVPoster.textInsetV)
			}
			.frame(width: TVPoster.width, height: TVPoster.height)
			.overlay(alignment: .topLeading) {
				// Matches the app's existing badge (TVPosterCard.tsx): solid
				// white, black content, radius 8, top-left. Replaces the white
				// border, which competed with the focus ring and read as a
				// second focus state. Inside the clip so it rounds with the card.
				if episode.isCurrent {
					HStack(spacing: 6) {
						Image(systemName: "play.fill")
							.font(.system(size: 13, weight: .bold))
						Text(viewModel.str("nowPlaying", "Now Playing"))
							.font(.system(size: 15, weight: .bold))
					}
					.foregroundStyle(.black)
					.padding(.horizontal, 10)
					.padding(.vertical, 6)
					.background(.white, in: RoundedRectangle(cornerRadius: 8))
					.padding(10)
				}
			}
			.clipShape(RoundedRectangle(cornerRadius: TVPoster.cornerRadius))
		}
		.buttonStyle(.card)
		.focused($focusedEpisode, equals: episode.itemId)
		.tvFocusGated(focusGate, episode.itemId)
	}
}
#endif
