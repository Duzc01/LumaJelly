#if os(tvOS)
import SwiftUI

/// Stable identifiers for focus memory across chrome hide/show cycles.
enum TVControl: Hashable {
	case previousEpisode, skipBack, previousChapter, playPause
	case nextChapter, skipForward, nextEpisode, skipSegment
	case mute
	case back, zoom, quality, audio, subtitles, speed, episodes, more, chapters, syncPlay, timeline
}

@available(tvOS 26.0, *)
struct TVControlsRow: View {
	@ObservedObject var viewModel: PlayerViewModel
	/// Owned by the root view (which outlives this row): the last focused
	/// control, restored when the chrome reappears.
	@Binding var lastFocused: TVControl?
	@ObservedObject var focusCoordinator: TVFocusCoordinator
	let onExit: () -> Void
	@FocusState private var focusedControl: TVControl?
	/// While non-nil, every control except this one is out of the focus
	/// graph. Held for the frame in which the chrome host joins the graph,
	/// so the engine's geometric repair has exactly one candidate - the
	/// remembered control - instead of the left-most button. Cleared the
	/// moment focus lands (below), with a backstop in tvFocusZone.
	@State private var focusGate: TVControl?

	/// The control that should own default focus when the row (re)appears:
	/// the remembered one when it still exists, play/pause otherwise. Fed to
	/// `.defaultFocus(_:_:priority:)` below, evaluated when the scope takes
	/// focus — which the coordinator triggers once this host is live.
	private var defaultFocusTarget: TVControl {
		guard let lastFocused, isAvailable(lastFocused) else { return .playPause }
		return lastFocused
	}

	// The group's queue decides these, and it changes under a focused button
	// (pressing Next on the second to last item). `.disabled` would take the
	// button out of the focus graph and move focus to a neighbour, so the
	// button stays focusable, dims, and drops the press.
	private var canStepPrevious: Bool {
		!viewModel.isSyncPlayActive || viewModel.syncPlay?.hasPrevious == true
	}

	private var canStepNext: Bool {
		!viewModel.isSyncPlayActive || viewModel.syncPlay?.hasNext == true
	}

	private func isAvailable(_ control: TVControl) -> Bool {
		switch control {
		case .previousEpisode, .nextEpisode:
			return viewModel.isSyncPlayActive || viewModel.metadata?.isEpisode == true
		case .previousChapter, .nextChapter, .chapters:
			return !viewModel.chapters.isEmpty
		case .quality:
			return !viewModel.qualityMenu.isEmpty
		case .audio:
			return !viewModel.audioMenu.isEmpty
		case .subtitles:
			return !viewModel.subtitleMenu.isEmpty || viewModel.subtitleSearchEnabled
		case .episodes:
			return !viewModel.isSyncPlayActive
				&& (!viewModel.episodeList.isEmpty || !viewModel.episodeSeasons.isEmpty)
		case .syncPlay:
			return viewModel.isSyncPlayActive
		case .skipSegment:
			return viewModel.activeSegment != nil
		case .speed:
			return viewModel.canChangeSpeed
		case .skipBack, .skipForward:
			// A live stream has nowhere to skip to.
			return !viewModel.isLive
		case .timeline:
			return !viewModel.isLive
		case .zoom:
			return viewModel.capabilities.zoom
		case .mute, .playPause, .more, .back:
			return true
		}
	}

	var body: some View {
		VStack(spacing: 16) {
			TVMetadataHeader(viewModel: viewModel)
			topButtons.focusSection()
			Spacer()
			TVTransportBar(
				viewModel: viewModel, time: viewModel.time, focus: $focusedControl,
				upTarget: { focusedControl = .back },
				downTarget: { focusedControl = .playPause }
			)
			.tvFocusGated(focusGate, TVControl.timeline)
			.focusSection()
			bottomButtons.focusSection()
		}
		.defaultFocus($focusedControl, defaultFocusTarget, priority: .userInitiated)
		.focusSection()
		.onChange(of: focusedControl) { newValue in
			if let newValue {
				lastFocused = newValue
				focusGate = nil
				viewModel.scheduleAutoHide()
			}
		}
		.tvFocusZone(
			.chrome, coordinator: focusCoordinator, focus: $focusedControl,
			gate: $focusGate, target: { defaultFocusTarget })
	}

	private var topButtons: some View {
		HStack {
			iconButton("chevron.left", action: onExit)
				.accessibilityLabel(viewModel.str("close", "Close"))
				.focused($focusedControl, equals: .back)
				.tvFocusGated(focusGate, TVControl.back)
			Spacer()
			HStack(spacing: 12) {
				if viewModel.capabilities.zoom {
					iconButton(viewModel.isZoomedToFill
						? "arrow.down.right.and.arrow.up.left"
						: "arrow.up.left.and.arrow.down.right") { viewModel.toggleZoomToFill() }
						.accessibilityLabel(viewModel.str("zoomToFill", "Zoom to fill"))
						.focused($focusedControl, equals: .zoom)
						.tvFocusGated(focusGate, TVControl.zoom)
				}
				if isAvailable(.quality) {
					menuButton(.quality, icon: "slider.horizontal.3", label: viewModel.str("quality", "Quality"), control: .quality)
				}
				menuButton(.more, icon: "ellipsis", label: viewModel.str("playback_options", "More"), control: .more)
			}
			.padding(8)
			.background(HillsPlayerChrome.pillFill, in: Capsule())
			.overlay(Capsule().strokeBorder(HillsPlayerChrome.pillBorder))
		}
	}

	private var bottomButtons: some View {
		HStack(spacing: 16) {
			HStack(spacing: 12) {
				if viewModel.isSyncPlayActive || viewModel.metadata?.isEpisode == true {
					iconButton("backward.end.fill") {
						if canStepPrevious { viewModel.playPreviousEpisode() }
					}
						.opacity(canStepPrevious ? 1 : 0.4)
						.focused($focusedControl, equals: .previousEpisode)
						.tvFocusGated(focusGate, TVControl.previousEpisode)
				}
				if isAvailable(.skipBack) {
					seekIconButton("gobackward", viewModel.seekBackwardSec) {
						viewModel.seekBackward()
					}
					.focused($focusedControl, equals: .skipBack)
					.tvFocusGated(focusGate, TVControl.skipBack)
				}
				if !viewModel.chapters.isEmpty {
					iconButton("backward.fill") { viewModel.goToPreviousChapter() }
						.focused($focusedControl, equals: .previousChapter)
						.tvFocusGated(focusGate, TVControl.previousChapter)
				}
				iconButton(viewModel.isPlaying ? "pause.fill" : "play.fill") {
					viewModel.togglePlayPause()
				}
				.focused($focusedControl, equals: .playPause)
				.tvFocusGated(focusGate, TVControl.playPause)
				if !viewModel.chapters.isEmpty {
					iconButton("forward.fill") { viewModel.goToNextChapter() }
						.focused($focusedControl, equals: .nextChapter)
						.tvFocusGated(focusGate, TVControl.nextChapter)
				}
				if isAvailable(.skipForward) {
					seekIconButton("goforward", viewModel.seekForwardSec) {
						viewModel.seekForward()
					}
					.focused($focusedControl, equals: .skipForward)
					.tvFocusGated(focusGate, TVControl.skipForward)
				}
				if viewModel.isSyncPlayActive || viewModel.metadata?.isEpisode == true {
					iconButton("forward.end.fill") {
						if canStepNext { viewModel.playNextEpisode() }
					}
						.opacity(canStepNext ? 1 : 0.4)
						.focused($focusedControl, equals: .nextEpisode)
						.tvFocusGated(focusGate, TVControl.nextEpisode)
				}
				iconButton(viewModel.isMuted ? "speaker.slash.fill" : "speaker.wave.2.fill") {
					viewModel.toggleMute()
				}
				.focused($focusedControl, equals: .mute)
				.tvFocusGated(focusGate, TVControl.mute)
			}
			.padding(.horizontal, 12)
			.padding(.vertical, 8)
			.background(
				Capsule()
					.fill(Color(red: 28 / 255, green: 33 / 255, blue: 40 / 255).opacity(0.72))
					.overlay(
						Capsule()
							.strokeBorder(Color.white.opacity(0.14), lineWidth: 1)
					)
			)
			if let segment = viewModel.activeSegment {
				Button {
					viewModel.skipActiveSegment()
				} label: {
					Text(viewModel.skipLabel(for: segment.type))
					.font(.system(size: 22, weight: .semibold))
					.frame(height: 34)
				}
				.buttonStyle(.glass)
				.focused($focusedControl, equals: .skipSegment)
				.tvFocusGated(focusGate, TVControl.skipSegment)
			}

			Spacer(minLength: 12)

			HStack(spacing: 12) {
				if viewModel.isSyncPlayActive {
					iconButton("person.2.fill") { viewModel.openSyncPlayQueue() }
						.accessibilityLabel(viewModel.syncStr("queue", "Queue"))
						.accessibilityIdentifier("syncplay-open-queue")
						.focused($focusedControl, equals: .syncPlay)
						.tvFocusGated(focusGate, TVControl.syncPlay)
				}
				if !viewModel.isSyncPlayActive
					&& (!viewModel.episodeList.isEmpty || !viewModel.episodeSeasons.isEmpty)
				{
					iconButton("list.bullet") {
						viewModel.resetEpisodeSeasonSelection()
						viewModel.showEpisodeList = true
					}
					.focused($focusedControl, equals: .episodes)
					.tvFocusGated(focusGate, TVControl.episodes)
				}
				if !viewModel.chapters.isEmpty {
					menuButton(.chapters, icon: "bookmark", label: viewModel.str("chapters", "Chapters"), control: .chapters)
				}
				if !viewModel.audioMenu.isEmpty {
					menuButton(.audio, icon: "music.note", label: viewModel.str("audio", "Audio"), control: .audio)
				}
				if !viewModel.subtitleMenu.isEmpty || viewModel.subtitleSearchEnabled {
					menuButton(.subtitles, icon: "captions.bubble", label: viewModel.str("subtitles", "Subtitles"), control: .subtitles)
				}
				if isAvailable(.speed) {
					menuButton(.speed, icon: "timer", label: viewModel.str("speed", "Speed"), control: .speed)
				}
			}
			.padding(.horizontal, 12)
			.padding(.vertical, 8)
			.background(
				Capsule()
					.fill(Color(red: 28 / 255, green: 33 / 255, blue: 40 / 255).opacity(0.72))
					.overlay(
						Capsule()
							.strokeBorder(Color.white.opacity(0.14), lineWidth: 1)
					)
			)
		}
	}

	private func menuButton(_ page: TVPlayerMenuPage, icon: String, label: String, control: TVControl) -> some View {
		iconButton(icon) {
			viewModel.tvMenuPage = page
			viewModel.controlsVisible = false
		}
		.accessibilityLabel(label)
		.focused($focusedControl, equals: control)
		.tvFocusGated(focusGate, control)
	}

	// MARK: - Transport icon buttons

	private func iconButton(_ systemName: String, action: @escaping () -> Void) -> some View {
		Button(action: action) {
			icon(systemName)
		}
		.buttonStyle(.glass)
		.buttonBorderShape(.circle)
	}

	private func icon(_ systemName: String) -> some View {
		Image(systemName: systemName)
			.font(.system(size: 22, weight: .semibold))
			.frame(width: 34, height: 34)
	}

	private func seekIconButton(_ prefix: String, _ seconds: Double, action: @escaping () -> Void) -> some View {
		Button(action: action) {
			SeekGlyph(prefix: prefix, seconds: seconds, size: 22)
				.frame(width: 34, height: 34)
		}
		.buttonStyle(.glass)
		.buttonBorderShape(.circle)
	}
}
#endif
