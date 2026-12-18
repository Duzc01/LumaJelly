#if os(iOS)
import Combine
import SwiftUI
import UIKit

/// Root overlay for the presented native player. Flat dark look modeled on
/// the iOS system player: white SF Symbols, gradient scrims, monospaced-digit
/// time labels. Subtitles are burned into the video frames by mpv
/// (avfoundation-composite-osd), so this overlay never has to dodge them.
struct PlayerControlsRootView: View {
	@ObservedObject var viewModel: PlayerViewModel

	private enum DragAxis { case horizontal, vertical }

	// One gesture session on the background surface: the axis locks on the
	// first movement and sticks for the whole drag (mirror of the JS
	// useGestureDetection).
	@State private var dragAxis: DragAxis?
	@State private var dragOnLeftHalf = false
	@State private var dragStartPosition: Double = 0
	@State private var dragStartLevel: Double = 0
	@State private var bottomBarHeight: CGFloat = 0
	/// A pinch or an engaged 2× hold took over this touch sequence — the drag
	/// must stay dead until the fingers lift, or its accumulated translation
	/// (finger spread / hold drift) would scrub or yank the sliders against a
	/// stale baseline.
	@State private var dragSuppressed = false

	/// Points of vertical travel for a full 0→1 volume/brightness swing.
	private let verticalDragRange: CGFloat = 280

	var body: some View {
		GeometryReader { geometry in
			content(
				size: geometry.size,
				safeAreaInsets: geometry.safeAreaInsets
			)
		}
	}

	private func content(size: CGSize, safeAreaInsets: EdgeInsets) -> some View {
		let leadingPad = max(HillsPlayerChrome.horizontalEdgeMin - safeAreaInsets.leading, 4)
		let trailingPad = max(HillsPlayerChrome.horizontalEdgeMin - safeAreaInsets.trailing, 4)
		let topPad = max(8 - safeAreaInsets.top, 4)
		let bottomSafeAreaInset = safeAreaInsets.bottom
		ZStack {
			// Tap-to-toggle catcher behind everything interactive; also the
			// gesture surface — controls layered above receive their own
			// touches first, so drags here only start on empty video area.
			tapSurface(size: size)
				.gesture(surfaceDragGesture(size: size))
				.gesture(holdSpeedGesture)

			if viewModel.controlsVisible {
				scrims
				topChrome(
					compact: size.width < 500,
					foldsPictureInPicture: false,
					leadingPad: leadingPad,
					trailingPad: trailingPad,
					topPad: topPad
				)
					.transition(.opacity)
					.zIndex(2)
			}

			if viewModel.showSubtitleScaleControl {
				SubtitleScaleOverlay(
					viewModel: viewModel,
					onClose: closeSubtitleScaleControl
				)
				.frame(maxWidth: 360)
				.frame(
					maxHeight: .infinity,
					alignment: viewModel.subtitlesAtTop ? .bottom : .top
				)
				.padding(.vertical, 64)
				.padding(.horizontal, 24)
				.transition(.scale(scale: 0.95).combined(with: .opacity))
				.zIndex(2)
			}

			if viewModel.isBuffering && !viewModel.isScrubbing && viewModel.errorMessage == nil {
				ProgressView()
					.controlSize(.regular)
					.tint(.white)
			}

			adaptivePlaybackChrome(
				bottomSafeAreaInset: bottomSafeAreaInset,
				leadingPad: leadingPad,
				trailingPad: trailingPad
			)

			if viewModel.controlsVisible {
				fullWidthBottomChrome(leadingPad: leadingPad, trailingPad: trailingPad)
					.transition(.opacity)
					.zIndex(1)
			}

			// Hold-to-speed feedback pill; lives outside controlsVisible so it
			// shows over clean video too.
			if viewModel.isHoldSpeedActive {
				VStack {
					HStack(spacing: 5) {
						Text(viewModel.holdSpeedLabel)
							.font(.footnote.weight(.bold).monospacedDigit())
						Image(systemName: "forward.fill")
							.font(.system(size: 11, weight: .semibold))
					}
					.foregroundStyle(Color(red: 245 / 255, green: 247 / 255, blue: 250 / 255))
					.padding(.horizontal, 14)
					.padding(.vertical, 8)
					.background(Color(red: 28 / 255, green: 33 / 255, blue: 40 / 255, opacity: 0.60), in: Capsule())
					.overlay(Capsule().stroke(.white.opacity(0.10), lineWidth: 0.5))
					Spacer()
				}
				.padding(.top, 24)
				.transition(.opacity)
				.allowsHitTesting(false)
			}

			// Double-tap seek feedback: the numbered seek glyph flashes on the
			// tapped half; lives outside controlsVisible so it shows over
			// clean video too. id(forward) swaps sides via a crossfade instead
			// of sliding the pill across the screen.
			if let forward = viewModel.doubleTapSeekForward {
				HStack {
					if forward { Spacer() }
					DoubleTapSeekPill(
						forward: forward,
						seconds: forward ? viewModel.seekForwardSec : viewModel.seekBackwardSec
					)
					if !forward { Spacer() }
				}
				.id(forward)
				.padding(.horizontal, 48)
				.transition(.opacity)
				.allowsHitTesting(false)
			}

				if viewModel.isScrubbing && !viewModel.controlsVisible && viewModel.duration > 0 {
					scrubPreviewPill(
						positionSec: viewModel.scrubPosition,
						durationSec: viewModel.duration,
						deltaSec: viewModel.scrubPosition - viewModel.scrubStartPosition
					)
					.transition(.opacity)
					.allowsHitTesting(false)
				}

				if let playing = viewModel.doubleTapPlayPausePlaying {
					Image(systemName: playing ? "play.fill" : "pause.fill")
						.font(.system(size: 26, weight: .semibold))
						.foregroundStyle(HillsPlayerChrome.textPrimary)
						.frame(width: 60, height: 60)
						.background(HillsPlayerChrome.pillFill, in: Circle())
						.overlay(Circle().stroke(HillsPlayerChrome.pillBorder, lineWidth: HillsPlayerChrome.pillBorderWidth))
						.transition(.opacity)
						.allowsHitTesting(false)
				}

			// Lock mode: taps reveal the transient unlock pill at the same left-edge slot as the lock button (Hills re5 parity).
			if viewModel.controlsLocked && viewModel.unlockButtonRevealed {
				HStack {
					Button {
						viewModel.unlockControls()
					} label: {
						HStack(spacing: 6) {
							Image(systemName: "lock.open.fill")
								.font(.system(size: 13, weight: .semibold))
							Text(viewModel.str("unlock", "Unlock"))
								.font(.footnote.weight(.semibold))
						}
						.foregroundStyle(HillsPlayerChrome.textPrimary)
						.padding(.horizontal, 14)
						.frame(height: HillsPlayerChrome.pillHeight)
						.background(HillsPlayerChrome.pillFill, in: Capsule())
						.overlay(Capsule().stroke(HillsPlayerChrome.pillBorder, lineWidth: HillsPlayerChrome.pillBorderWidth))
					}
					Spacer()
				}
				.padding(.leading, leadingPad)
				.padding(.trailing, trailingPad)
				.transition(.opacity)
			}

			TechnicalInfoLayer(viewModel: viewModel)

			if viewModel.showStillWatching {
				// Above the bars layer (zIndex 1); shown even in lock mode —
				// the video has ended and this is the only way forward.
				StillWatchingOverlay(viewModel: viewModel)
					.transition(.opacity)
					.zIndex(2)
			}

			if let message = viewModel.errorMessage {
				errorOverlay(message: message)
					.zIndex(3)
			}
		}
		// Any touch-down anywhere on the overlay (buttons included — the
		// gesture is simultaneous, so it never steals their taps) re-arms the
		// auto-hide so the chrome can't vanish mid-press.
		.simultaneousGesture(
			DragGesture(minimumDistance: 0)
				.onChanged { _ in viewModel.touchInteractionOccurred() }
		)
		.animation(.easeInOut(duration: 0.2), value: viewModel.showStillWatching)
		.animation(.easeInOut(duration: 0.2), value: viewModel.activeSegment?.startSec)
		.animation(.easeInOut(duration: 0.2), value: viewModel.countdownRemaining != nil)
		.animation(.easeInOut(duration: 0.2), value: viewModel.volumeSliderRevealed)
		.animation(.easeInOut(duration: 0.2), value: viewModel.brightnessSliderRevealed)
		.animation(.easeInOut(duration: 0.2), value: viewModel.unlockButtonRevealed)
		.animation(.easeInOut(duration: 0.15), value: viewModel.isHoldSpeedActive)
		.animation(.easeInOut(duration: 0.15), value: viewModel.showSubtitleScaleControl)
		.animation(.easeInOut(duration: 0.15), value: viewModel.doubleTapSeekForward)
		.onPreferenceChange(BottomBarHeightPreferenceKey.self) { height in
			bottomBarHeight = height
		}
		.overlayPreferenceValue(PlayerChromeAnchorPreferenceKey.self) { anchors in
			GeometryReader { geometry in
				if viewModel.controlsVisible,
					let scrubberAnchor = anchors.scrubber {
					let scrubberFrame = geometry[scrubberAnchor]
					let chapterMinY = anchors.brightness.map { geometry[$0].maxY }
						?? scrubberFrame.minY
					let chapterHeight = max(scrubberFrame.midY - chapterMinY, 0)
					let chapterMaxX = anchors.chapterObstructions
						.map { geometry[$0].minX }
						.min() ?? scrubberFrame.maxX
					let chapterWidth = max(chapterMaxX - scrubberFrame.minX, 0)
					if chapterWidth > 0, chapterHeight > 0 {
						CurrentChapterLabel(viewModel: viewModel, time: viewModel.time)
							.frame(
								width: chapterWidth,
								height: chapterHeight,
								alignment: .leading
							)
							.clipped()
							.position(
								x: scrubberFrame.minX + chapterWidth / 2,
								y: chapterMinY + chapterHeight / 2
							)
							.allowsHitTesting(false)
					}
				}
			}
		}
		.animation(.easeInOut(duration: 0.2), value: viewModel.controlsVisible)
		// SwiftUI never delivers onEnded when the SYSTEM cancels the touch
		// (incoming call, Control Center edge swipe, backgrounding) — release
		// an engaged hold here or playback stays stuck at 2×.
		.onReceive(
			NotificationCenter.default.publisher(
				for: UIApplication.willResignActiveNotification
			)
		) { _ in
			viewModel.endHoldSpeed()
			// A drag the system cancels never reaches onEnded either: undo
			// what it started, or the next drag keeps its axis (and could
			// seek although that swipe is off) or stays ignored.
			if dragAxis == .horizontal { viewModel.cancelScrub() }
			if dragAxis == .vertical {
				if dragOnLeftHalf {
					viewModel.brightnessController.isUserInteracting = false
				} else {
					viewModel.volumeController.isUserInteracting = false
				}
			}
			dragAxis = nil
			dragSuppressed = false
		}
		.sheet(isPresented: $viewModel.showEpisodeList) {
			EpisodeListView(viewModel: viewModel)
		}
		.sheet(isPresented: $viewModel.showSkipIntroOutro) {
			SkipIntroOutroSheet(viewModel: viewModel)
		}
		.sheet(isPresented: $viewModel.showSyncPlayQueue) {
			SyncPlayQueueView(viewModel: viewModel)
		}
		.sheet(isPresented: $viewModel.showSubtitleSearch) {
			SubtitleSearchView(viewModel: viewModel)
		}
	}

	// MARK: - Surface gestures

	/// The tap catcher. Double-tap anywhere on unlocked video toggles play/pause
	/// (composed exclusively before the single tap that toggles chrome). In lock
	/// mode or while adjusting subtitle scale, single-tap stays immediate.
	@ViewBuilder
	private func tapSurface(size: CGSize) -> some View {
		let surface = Color.clear.contentShape(Rectangle())
		if !viewModel.controlsLocked && !viewModel.showSubtitleScaleControl {
			surface.gesture(
				TapGesture(count: 2)
					.onEnded {
							let willPlay = !viewModel.isPlaying
						viewModel.togglePlayPause()
							viewModel.flashDoubleTapPlayPauseFeedback(willPlay: willPlay)
					}
					.exclusively(
						before: TapGesture().onEnded { handleSurfaceTap() }
					)
			)
		} else {
			surface.onTapGesture { handleSurfaceTap() }
		}
	}

	private func handleSurfaceTap() {
		viewModel.toggleControls()
	}

	@ViewBuilder
	private func scrubPreviewPill(positionSec: Double, durationSec: Double, deltaSec: Double) -> some View {
		let fraction = durationSec > 0 ? min(max(positionSec / durationSec, 0), 1) : 0
		let roundedDelta = Int(deltaSec.rounded())
		let sign = roundedDelta >= 0 ? "+" : "-"
		let absDelta = abs(roundedDelta)
		let deltaLabel = absDelta < 60
			? "\(sign)\(absDelta)s"
			: "\(sign)\(formatPlayerTime(Double(absDelta)))"
		VStack(spacing: 6) {
			HStack(spacing: 6) {
				Image(systemName: roundedDelta >= 0 ? "forward.fill" : "backward.fill")
					.font(.system(size: 13, weight: .semibold))
					.foregroundStyle(HillsPlayerChrome.textPrimary)
				Text(formatPlayerTime(positionSec))
					.font(.callout.weight(.bold).monospacedDigit())
					.foregroundStyle(HillsPlayerChrome.textPrimary)
				Text("/ \(formatPlayerTime(durationSec))")
					.font(.footnote.weight(.medium).monospacedDigit())
					.foregroundStyle(HillsPlayerChrome.textSecondary)
			}
			Text(deltaLabel)
				.font(.caption.weight(.semibold).monospacedDigit())
				.foregroundStyle(HillsPlayerChrome.textPrimary.opacity(0.85))
			ZStack(alignment: .leading) {
				Capsule()
					.fill(.white.opacity(0.24))
				Capsule()
					.fill(HillsPlayerChrome.textPrimary)
					.frame(width: 164 * fraction)
			}
			.frame(width: 164, height: 3.5)
		}
		.padding(.horizontal, 18)
		.padding(.vertical, 12)
		.background(HillsPlayerChrome.pillFill, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
		.overlay(
			RoundedRectangle(cornerRadius: 16, style: .continuous)
				.stroke(HillsPlayerChrome.pillBorder, lineWidth: 0.5)
		)
	}

	/// Press-and-hold anywhere on empty video = 2× until release. The long
	/// press alone ends the moment its duration elapses, so it sequences into
	/// a zero-distance drag that keeps the composite alive until the finger
	/// lifts — onEnded is the release. beginHoldSpeed re-entry-guards itself,
	/// so the repeated onChanged ticks during the drag phase are harmless.
	private var holdSpeedGesture: some Gesture {
		LongPressGesture(minimumDuration: 0.5)
			.sequenced(before: DragGesture(minimumDistance: 0))
			.onChanged { value in
				if case .second = value {
					viewModel.beginHoldSpeed()
				}
			}
			.onEnded { _ in
				viewModel.endHoldSpeed()
			}
	}

	/// Horizontal drag anywhere = scrub (Apple TV app style, through the same
	/// beginScrub/updateScrub/endScrub path as the scrubber, so trickplay,
	/// chapter haptics and pause-while-scrubbing come along). Vertical drag =
	/// brightness on the left half, volume on the right (JS GestureOverlay
	/// parity), with the edge pills transiently revealed as feedback.
	private func surfaceDragGesture(size: CGSize) -> some Gesture {
		DragGesture(minimumDistance: 12)
			.onChanged { value in
				guard !viewModel.controlsLocked,
					!viewModel.showStillWatching,
					viewModel.errorMessage == nil
				else { return }

				// iOS briefly delivers an edge swipe (Notification Centre,
				// Control Centre, the home indicator) before taking ownership.
				// Ignore the sequence before it changes player state.
				if surfaceDragStartsAtScreenEdge(
					startY: value.startLocation.y, surfaceHeight: size.height
				) {
					return
				}

				// A two-finger pinch or an engaged 2× hold owns this touch
				// sequence. Abandon any in-flight drag and ignore the rest;
				// resuming would apply accumulated movement to a stale baseline.
				if viewModel.isPinching || viewModel.isHoldSpeedActive || dragSuppressed {
					if !dragSuppressed {
						dragSuppressed = true
						if dragAxis == .vertical {
							if dragOnLeftHalf {
								viewModel.brightnessController.isUserInteracting = false
							} else {
								viewModel.volumeController.isUserInteracting = false
							}
						}
						dragAxis = nil
					}
					return
				}

				if dragAxis == nil {
					let horizontal = abs(value.translation.width) >= abs(value.translation.height)
					let onLeftHalf = value.startLocation.x < size.width / 2
					let allowed = horizontal
						? !viewModel.isLive
						: (onLeftHalf ? viewModel.brightnessSwipeEnabled : viewModel.volumeSwipeEnabled)
					// A drag whose gesture is switched off does nothing until the
					// finger lifts, rather than switching axis or side mid-drag.
					if !allowed {
						dragSuppressed = true
						return
					}
					if horizontal {
						dragAxis = .horizontal
						if viewModel.duration > 0 {
							viewModel.beginScrub()
							dragStartPosition = viewModel.scrubPosition
						}
					} else {
						dragAxis = .vertical
						dragOnLeftHalf = onLeftHalf
						if dragOnLeftHalf {
							// First: starting the interaction reads the screen's brightness. An engine with no
							// screen here leaves no brightness to drive.
							viewModel.brightnessController.isUserInteracting = viewModel.capabilities.brightness
							dragStartLevel = viewModel.brightnessController.brightness
						} else {
							let sysVol = viewModel.volumeController.volume
							let boostExtra = (viewModel.capabilities.decoderSettings && sysVol >= 0.99)
								? max(0, min(1, Double(viewModel.volumeBoostPercent - 100) / 100.0))
								: 0
							dragStartLevel = sysVol + boostExtra
							viewModel.volumeController.isUserInteracting = true
						}
					}
				}

				switch dragAxis {
				case .horizontal:
					guard viewModel.isScrubbing, viewModel.duration > 0, size.width > 0 else { return }
					let targetSec = calculateHorizontalSwipeSeekPosition(
						startPositionSec: dragStartPosition,
						deltaX: value.translation.width,
						containerWidth: size.width,
						durationSec: viewModel.duration
					)
					viewModel.updateScrub(fraction: targetSec / viewModel.duration)
				case .vertical:
					let level = dragStartLevel - value.translation.height / verticalDragRange
					if dragOnLeftHalf {
						if viewModel.capabilities.brightness {
							viewModel.brightnessController.setBrightness(level)
							viewModel.revealBrightnessSliderTransiently()
						}
					} else {
						// Hills-style seamless volume swipe: 0..100% system volume, then 100..200% software boost.
						let supportsBoost = viewModel.capabilities.decoderSettings
						let clamped = max(0, min(supportsBoost ? 2.0 : 1.0, level))
						if clamped <= 1.0 {
							viewModel.volumeController.setVolume(clamped)
							if supportsBoost && viewModel.volumeBoostPercent != 100 {
								viewModel.setVolumeBoost(100)
							}
						} else {
							viewModel.volumeController.setVolume(1.0)
							let boost = max(100, min(200, 100 + Int(((clamped - 1.0) * 100.0).rounded())))
							if viewModel.volumeBoostPercent != boost {
								viewModel.setVolumeBoost(boost)
							}
						}
						viewModel.revealVolumeSliderTransiently()
					}
				case nil:
					break
				}
			}
			.onEnded { _ in
				dragSuppressed = false
				if dragAxis == .horizontal, viewModel.isScrubbing {
					viewModel.endScrub()
				}
				if dragAxis == .vertical {
					if dragOnLeftHalf {
						viewModel.brightnessController.isUserInteracting = false
					} else {
						viewModel.volumeController.isUserInteracting = false
					}
				}
				dragAxis = nil
			}
	}

	private var scrims: some View {
		VStack(spacing: 0) {
			LinearGradient(
				colors: [Color.black.opacity(0.56), Color.black.opacity(0)],
				startPoint: .top, endPoint: .bottom
			)
			.frame(height: 104)
			Spacer()
			LinearGradient(
				colors: [Color.black.opacity(0), Color.black.opacity(0.68)],
				startPoint: .top, endPoint: .bottom
			)
			.frame(height: 152)
		}
		.ignoresSafeArea()
		.allowsHitTesting(false)
	}

	private func closeSubtitleScaleControl() {
		viewModel.showSubtitleScaleControl = false
		viewModel.scheduleAutoHide()
	}

	private func topChrome(
		compact: Bool,
		foldsPictureInPicture: Bool,
		leadingPad: CGFloat,
		trailingPad: CGFloat,
		topPad: CGFloat
	) -> some View {
		VStack(spacing: 0) {
			PlayerTopBar(viewModel: viewModel, compact: compact, foldsPictureInPicture: foldsPictureInPicture)
			Spacer()
		}
		.padding(.leading, leadingPad)
		.padding(.trailing, trailingPad)
		.padding(.top, topPad)
	}

	private var brightnessSliderVisible: Bool {
		viewModel.showBrightnessSlider && viewModel.capabilities.brightness
			&& viewModel.brightnessSliderRevealed
	}

	private var volumeSliderVisible: Bool {
		viewModel.showVolumeSlider
			&& viewModel.volumeSliderRevealed
	}

	private func adaptivePlaybackChrome(
		bottomSafeAreaInset: CGFloat,
		leadingPad: CGFloat,
		trailingPad: CGFloat
	) -> some View {
		HStack {
			if brightnessSliderVisible {
				BrightnessSliderView(
					viewModel: viewModel,
					controller: viewModel.brightnessController
				)
				.anchorPreference(
					key: PlayerChromeAnchorPreferenceKey.self,
					value: .bounds
				) { anchor in
					PlayerChromeAnchors(brightness: anchor)
				}
				.transition(.opacity)
			} else if viewModel.controlsVisible && viewModel.capabilities.lockControls {
				Button {
					viewModel.lockControls()
				} label: {
					Image(systemName: "lock.open")
						.font(.system(size: 16, weight: .semibold))
						.foregroundStyle(HillsPlayerChrome.textPrimary)
						.frame(width: HillsPlayerChrome.pillHeight, height: HillsPlayerChrome.pillHeight)
						.background(HillsPlayerChrome.pillFill, in: Circle())
						.overlay(Circle().stroke(HillsPlayerChrome.pillBorder, lineWidth: HillsPlayerChrome.pillBorderWidth))
				}
				.accessibilityLabel(viewModel.str("lockControls", "Lock Controls"))
				.transition(.opacity)
			} else if viewModel.controlsVisible && volumeSliderVisible {
				VolumeSliderView(
					viewModel: viewModel,
					controller: viewModel.volumeController
				)
				.hidden()
				.allowsHitTesting(false)
				.accessibilityHidden(true)
			}

			ZStack {
				// Hills clean center frame: no transport pills over the video;
				// play/pause lives in the bottom bar and seek uses gestures.
				bottomChrome(bottomSafeAreaInset: bottomSafeAreaInset)
					.zIndex(1)
			}
			.frame(maxWidth: .infinity, maxHeight: .infinity)

			if volumeSliderVisible {
				VolumeSliderView(
					viewModel: viewModel,
					controller: viewModel.volumeController
				)
				.transition(.opacity)
			} else if viewModel.controlsVisible && viewModel.canChangeSpeed {
				HillsSpeedPill(
					speed: viewModel.speed,
					onSpeedChange: { viewModel.setSpeed($0) }
				)
				.transition(.opacity)
			} else if viewModel.controlsVisible && brightnessSliderVisible {
				BrightnessSliderView(
					viewModel: viewModel,
					controller: viewModel.brightnessController
				)
				.hidden()
				.allowsHitTesting(false)
				.accessibilityHidden(true)
			}
		}
		.padding(.leading, leadingPad)
		.padding(.trailing, trailingPad)
	}

	private func bottomChrome(bottomSafeAreaInset: CGFloat) -> some View {
		let hiddenControlsBottomPadding: CGFloat? =
			bottomSafeAreaInset > 0 ? bottomSafeAreaInset : nil

		return VStack {
			Spacer()
			HStack(alignment: .bottom) {
				if let notice = viewModel.skippedSegmentNotice {
					Text(notice)
						.font(.subheadline.weight(.medium))
						.foregroundStyle(.white)
						.padding(.horizontal, 16)
						.padding(.vertical, 10)
						.background(.ultraThinMaterial, in: Capsule())
						.overlay(Capsule().stroke(.white.opacity(0.2), lineWidth: 1))
						.anchorPreference(
							key: PlayerChromeAnchorPreferenceKey.self,
							value: .bounds
						) { anchor in
							PlayerChromeAnchors(chapterObstructions: [anchor])
						}
						.transition(.opacity)
				}
				Spacer()
				if !viewModel.controlsLocked {
					if let countdown = viewModel.countdownRemaining, let next = viewModel.nextEpisode {
						NextEpisodeCountdownView(
							viewModel: viewModel, next: next, remaining: countdown
						)
						.anchorPreference(
							key: PlayerChromeAnchorPreferenceKey.self,
							value: .bounds
						) { anchor in
							PlayerChromeAnchors(chapterObstructions: [anchor])
						}
					} else if let segment = viewModel.activeSegment, segment.skipMode != "auto" {
						SkipSegmentButton(viewModel: viewModel, segment: segment)
							.anchorPreference(
								key: PlayerChromeAnchorPreferenceKey.self,
								value: .bounds
							) { anchor in
								PlayerChromeAnchors(chapterObstructions: [anchor])
							}
					}
				}
			}
		}
		.padding(
			.bottom,
			viewModel.controlsVisible ? bottomBarHeight : hiddenControlsBottomPadding
		)
		.animation(.spring(response: 0.28, dampingFraction: 0.88), value: viewModel.controlsVisible)
	}

	private func fullWidthBottomChrome(leadingPad: CGFloat, trailingPad: CGFloat) -> some View {
		VStack {
			Spacer()
			PlayerBottomBar(viewModel: viewModel, time: viewModel.time, showsChromeRow: true)
				.background {
					GeometryReader { geometry in
						Color.clear.preference(
							key: BottomBarHeightPreferenceKey.self,
							value: geometry.size.height
						)
					}
				}
		}
		.padding(.leading, leadingPad)
		.padding(.trailing, trailingPad)
	}

	private func errorOverlay(message: String) -> some View {
		VStack(spacing: 16) {
			Image(systemName: "exclamationmark.triangle.fill")
				.font(.system(size: 40))
				.foregroundStyle(.yellow)
			Text(viewModel.str("playbackError", "Playback error"))
				.font(.headline)
				.foregroundStyle(.white)
			Text(message)
				.font(.footnote)
				.foregroundStyle(.white.opacity(0.8))
				.multilineTextAlignment(.center)
				.lineLimit(4)
			Button {
				viewModel.dismissError()
			} label: {
				Text(viewModel.str("close", "Close"))
					.font(.headline)
					.padding(.horizontal, 28)
					.padding(.vertical, 10)
					.background(.white.opacity(0.2), in: Capsule())
					.foregroundStyle(.white)
			}
		}
		.padding(32)
		.frame(maxWidth: 420)
		.background(.black.opacity(0.85), in: RoundedRectangle(cornerRadius: 20))
	}
}

private struct BottomBarHeightPreferenceKey: PreferenceKey {
	static var defaultValue: CGFloat = 0

	static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) {
		value = max(value, nextValue())
	}
}

private struct PlayerChromeAnchors {
	var brightness: Anchor<CGRect>?
	var scrubber: Anchor<CGRect>?
	var chapterObstructions: [Anchor<CGRect>]

	init(
		brightness: Anchor<CGRect>? = nil,
		scrubber: Anchor<CGRect>? = nil,
		chapterObstructions: [Anchor<CGRect>] = []
	) {
		self.brightness = brightness
		self.scrubber = scrubber
		self.chapterObstructions = chapterObstructions
	}
}

private struct PlayerChromeAnchorPreferenceKey: PreferenceKey {
	static var defaultValue = PlayerChromeAnchors()

	static func reduce(value: inout PlayerChromeAnchors, nextValue: () -> PlayerChromeAnchors) {
		let next = nextValue()
		value.brightness = next.brightness ?? value.brightness
		value.scrubber = next.scrubber ?? value.scrubber
		value.chapterObstructions.append(contentsOf: next.chapterObstructions)
	}
}

/// The current chapter's name, drawn above the bar (the remote screen's too).
struct CurrentChapterLabel: View {
	@ObservedObject var viewModel: PlayerViewModel
	@ObservedObject var time: PlaybackTimeModel

	var body: some View {
		if let chapterName = viewModel.chapterName(at: time.displayPosition) {
			Text(chapterName)
				.font(.caption)
				.foregroundStyle(.white.opacity(0.7))
				.lineLimit(1)
		}
	}
}

private struct SubtitleScaleOverlay: View {
	@ObservedObject var viewModel: PlayerViewModel
	let onClose: () -> Void

	var body: some View {
		Group {
			#if os(iOS)
			if #available(iOS 26.0, *) {
				content.glassEffect(.regular, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
			} else {
				materialContent
			}
			#else
			materialContent
			#endif
		}
		.shadow(color: .black.opacity(0.25), radius: 12, y: 4)
	}

	private var content: some View {
		VStack(spacing: 12) {
			HStack {
				Text(viewModel.str("subtitleSize", "Subtitle size"))
					.font(.headline)
				Spacer()
				Text(String(format: "%.1f×", viewModel.subtitleScale))
					.font(.subheadline.monospacedDigit())
					.foregroundStyle(.white.opacity(0.75))
				Button(action: onClose) {
					Image(systemName: "xmark.circle.fill")
						.font(.title3)
						.foregroundStyle(.white.opacity(0.75))
						.frame(width: 32, height: 32)
				}
				.buttonStyle(.plain)
				.accessibilityLabel(viewModel.str("close", "Close"))
			}

			Slider(
				value: Binding(
					get: { viewModel.subtitleScale },
					set: { viewModel.setSubtitleScale($0) }
				),
				in: 0.1 ... 3,
				step: 0.1,
				label: { Text(viewModel.str("subtitleSize", "Subtitle size")) },
				minimumValueLabel: { Text("A").font(.caption2) },
				maximumValueLabel: { Text("A").font(.title3) }
			)
			.tint(.white)
			.disabled(viewModel.subtitleScaleLocked)
			.accessibilityValue(Text(String(format: "%.1f×", viewModel.subtitleScale)))
		}
		.foregroundStyle(.white)
		.padding(16)
	}

	private var materialContent: some View {
		content.background(.regularMaterial, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
	}
}

/// Bottom bar: the custom scrubber, then time labels with the wall-clock
/// finish time under the remaining time (JS TimeDisplay). The root overlay
/// positions the current chapter relative to this scrubber's anchor.
struct PlayerBottomBar: View {
	@ObservedObject var viewModel: PlayerViewModel
	/// The fast clock — time labels and the chapter caption tick off this.
	@ObservedObject var time: PlaybackTimeModel
	/// The remote screen's right side: "Ends at" and the duration on one line, in place of the time left.
	var showsDuration = false
	/// Local phone player renders Hills-style title, inline time, scrubber, and bottom play/audio/CC row.
	var showsChromeRow = false

	private static let endsAtFormatter: DateFormatter = {
		let formatter = DateFormatter()
		// The JS player renders hour12:false 2-digit — a fixed 24h format.
		formatter.dateFormat = "HH:mm"
		return formatter
	}()

	var body: some View {
		// A live stream has no timeline: the badge stands where a film has
		// its bar and its times.
		if viewModel.isLive {
			HStack(alignment: .center) {
				LiveBadge(
					text: viewModel.str("live", "LIVE"),
					fontSize: 12, horizontalPadding: 8, verticalPadding: 3
				)
				Spacer()
				sleepCountdown
				if showsChromeRow {
					bottomTrackActions
				}
			}
			.padding(.bottom, 8)
		} else {
			timeline
		}
	}

	@ViewBuilder
	private var timeline: some View {
		let position = viewModel.isScrubbing ? viewModel.scrubPosition : time.displayPosition
		let remaining = max(0, viewModel.duration - position)

		VStack(alignment: .leading, spacing: showsChromeRow ? 4 : 6) {
			if showsChromeRow {
				let currentChapter = viewModel.chapterName(at: position)
				if (viewModel.metadata?.title?.isEmpty == false) || currentChapter != nil || viewModel.sleepTimerMinutes != nil {
					HStack(alignment: .firstTextBaseline, spacing: 8) {
						if let title = viewModel.metadata?.title, !title.isEmpty {
							Text(title)
								.font(.subheadline.weight(.semibold))
								.foregroundStyle(HillsPlayerChrome.textPrimary)
								.lineLimit(1)
						}
						if let subtitle = viewModel.metadata?.subtitle, !subtitle.isEmpty {
							Text(subtitle)
								.font(.caption)
								.foregroundStyle(HillsPlayerChrome.textPrimary.opacity(0.68))
								.lineLimit(1)
						}
						if let currentChapter {
							Text("· \(currentChapter)")
								.font(.caption2.weight(.medium))
								.foregroundStyle(HillsPlayerChrome.textPrimary.opacity(0.65))
								.lineLimit(1)
						}
						Spacer(minLength: 4)
						sleepCountdown
					}
				}

				HStack(spacing: 10) {
					Text(formatPlayerTime(position))
						.font(.caption.weight(.medium).monospacedDigit())
						.foregroundStyle(HillsPlayerChrome.textPrimary)
						.frame(minWidth: 42, alignment: .leading)

					ScrubberView(viewModel: viewModel, time: time)
						.anchorPreference(
							key: PlayerChromeAnchorPreferenceKey.self,
							value: .bounds
						) { anchor in
							PlayerChromeAnchors(scrubber: anchor)
						}

					Text(formatPlayerTime(viewModel.duration))
						.font(.caption.weight(.medium).monospacedDigit())
						.foregroundStyle(HillsPlayerChrome.textPrimary.opacity(0.85))
						.frame(minWidth: 42, alignment: .trailing)
				}
			} else {
				ScrubberView(viewModel: viewModel, time: time)
					.anchorPreference(
						key: PlayerChromeAnchorPreferenceKey.self,
						value: .bounds
					) { anchor in
						PlayerChromeAnchors(scrubber: anchor)
					}
			}

			if showsChromeRow {
				let currentIdx = viewModel.episodeList.firstIndex(where: { $0.isCurrent })
				let canGoPrevious = viewModel.isSyncPlayActive
					? (viewModel.syncPlay?.hasPrevious == true)
					: (currentIdx ?? 0) > 0
				let canGoNext = viewModel.isSyncPlayActive
					? (viewModel.syncPlay?.hasNext == true)
					: (viewModel.nextEpisode != nil || (currentIdx != nil && currentIdx! < viewModel.episodeList.count - 1))

				HStack(spacing: 8) {
					HStack(spacing: 2) {
						Button {
							viewModel.playPreviousEpisode()
						} label: {
							Image(systemName: "backward.end.fill")
								.font(.system(size: 15, weight: .semibold))
								.foregroundStyle(canGoPrevious ? HillsPlayerChrome.textPrimary : HillsPlayerChrome.iconDisabled)
								.frame(width: HillsPlayerChrome.pillButtonSize, height: HillsPlayerChrome.pillButtonSize)
								.contentShape(Rectangle())
						}
						.disabled(!canGoPrevious)
						.accessibilityLabel(viewModel.str("previousEpisode", "Previous"))

						Button {
							viewModel.togglePlayPause()
						} label: {
							Image(systemName: viewModel.isPlaying ? "pause.fill" : "play.fill")
								.font(.system(size: 18, weight: .semibold))
								.foregroundStyle(HillsPlayerChrome.textPrimary)
								.frame(width: HillsPlayerChrome.pillButtonSize, height: HillsPlayerChrome.pillButtonSize)
								.contentShape(Rectangle())
						}
						.accessibilityLabel(viewModel.isPlaying ? viewModel.str("pause", "Pause") : viewModel.str("play", "Play"))

						Button {
							viewModel.playNextEpisode()
						} label: {
							Image(systemName: "forward.end.fill")
								.font(.system(size: 15, weight: .semibold))
								.foregroundStyle(canGoNext ? HillsPlayerChrome.textPrimary : HillsPlayerChrome.iconDisabled)
								.frame(width: HillsPlayerChrome.pillButtonSize, height: HillsPlayerChrome.pillButtonSize)
								.contentShape(Rectangle())
						}
						.disabled(!canGoNext)
						.accessibilityLabel(viewModel.str("nextEpisode", "Next"))
					}
					.padding(.horizontal, 3)
					.frame(height: HillsPlayerChrome.pillHeight)
					.background(HillsPlayerChrome.pillFill, in: Capsule())
					.overlay(Capsule().stroke(HillsPlayerChrome.pillBorder, lineWidth: HillsPlayerChrome.pillBorderWidth))

					Spacer()

					bottomTrackActions
				}
				.padding(.top, 2)
			} else {
				HStack(alignment: .top) {
					Text(formatTime(position))
					Spacer()
					if showsDuration {
						HStack(spacing: 8) {
							if viewModel.duration > 0 && remaining > 0 {
								// caption2 is the 11 pt it was at the default size and grows with Dynamic Type, on one
								// line: a second one would push the remote screen's bottom row off it. It shrinks for
								// width only; the row is offered less height than its times take.
								Text(endsAtLabel(remaining: remaining))
									.font(.caption2.monospacedDigit())
									.lineLimit(1)
									.minimumScaleFactor(0.5)
									.fixedSize(horizontal: false, vertical: true)
									.foregroundStyle(.white.opacity(0.6))
							}
							Text(formatTime(viewModel.duration))
						}
					} else {
					VStack(alignment: .trailing, spacing: 1) {
						Text("-" + formatTime(remaining))
						if viewModel.duration > 0 {
							Text(endsAtLabel(remaining: remaining))
								.font(.system(size: 10).monospacedDigit())
								.foregroundStyle(.white.opacity(0.55))
						}
						sleepCountdown
					}
					}
				}
				.font(.footnote.monospacedDigit())
				.foregroundStyle(.white.opacity(0.85))
			}
		}
		.padding(.bottom, 8)
		// The timeline runs left to right in every language: the bar's drag reads its x from the left edge, and
		// a mirrored layout drew the elapsed part from the right.
		.environment(\.layoutDirection, .leftToRight)
	}

	@ViewBuilder
	private var bottomTrackActions: some View {
		let hasChapters = !viewModel.chapters.isEmpty
		let hasAudio = !viewModel.audioMenu.isEmpty
		let hasSubtitles = !viewModel.subtitleMenu.isEmpty
		let hasEpisodesOrQueue = !viewModel.episodeList.isEmpty || viewModel.isSyncPlayActive
		if hasChapters || hasAudio || hasSubtitles || hasEpisodesOrQueue {
			HStack(spacing: 2) {
				if hasChapters {
					ChaptersMenu(viewModel: viewModel) {
						Image(systemName: "bookmark")
							.font(.system(size: 16, weight: .semibold))
							.foregroundStyle(HillsPlayerChrome.textPrimary)
							.frame(width: HillsPlayerChrome.pillButtonSize, height: HillsPlayerChrome.pillButtonSize)
							.contentShape(Rectangle())
					}
				}
				if hasAudio {
					AudioMenu(viewModel: viewModel) {
						Image(systemName: "music.note")
							.font(.system(size: 17, weight: .semibold))
							.foregroundStyle(HillsPlayerChrome.textPrimary)
							.frame(width: HillsPlayerChrome.pillButtonSize, height: HillsPlayerChrome.pillButtonSize)
							.contentShape(Rectangle())
					}
				}
				if hasSubtitles {
					let subtitleActive = viewModel.subtitleMenu.first(where: { $0.selected })?.jellyfinIndex ?? -1 >= 0
					SubtitleMenu(viewModel: viewModel) {
						Image(systemName: "captions.bubble")
							.font(.system(size: 17, weight: .semibold))
							.foregroundStyle(HillsPlayerChrome.textPrimary)
							.frame(width: HillsPlayerChrome.pillButtonSize, height: HillsPlayerChrome.pillButtonSize)
							.background(subtitleActive ? Color.white.opacity(0.18) : Color.clear, in: Circle())
							.contentShape(Rectangle())
					}
				}
				if hasEpisodesOrQueue {
					Button {
						if viewModel.isSyncPlayActive {
							viewModel.openSyncPlayQueue()
						} else {
							viewModel.showEpisodeList = true
							viewModel.scheduleAutoHide()
						}
					} label: {
						Image(systemName: "list.bullet")
							.font(.system(size: 17, weight: .semibold))
							.foregroundStyle(HillsPlayerChrome.textPrimary)
							.frame(width: HillsPlayerChrome.pillButtonSize, height: HillsPlayerChrome.pillButtonSize)
							.contentShape(Rectangle())
					}
					.accessibilityLabel(
						viewModel.isSyncPlayActive
							? viewModel.syncStr("queue", "Queue")
							: viewModel.str("episodes", "Episodes")
					)
				}
			}
			.padding(.horizontal, 3)
			.frame(height: HillsPlayerChrome.pillHeight)
			.background(HillsPlayerChrome.pillFill, in: Capsule())
			.overlay(Capsule().stroke(HillsPlayerChrome.pillBorder, lineWidth: HillsPlayerChrome.pillBorderWidth))
		}
	}

	@ViewBuilder
	private var sleepCountdown: some View {
		if viewModel.sleepTimerMinutes != nil, let end = viewModel.sleepTimerEndDate {
			// TimelineView ticks the label on its own — the
			// countdown must keep moving while paused, when the
			// display-link clock driving this bar is frozen.
			TimelineView(.periodic(from: .now, by: 1)) { context in
				HStack(spacing: 3) {
					Image(systemName: "moon.zzz.fill")
						.font(.system(size: 9))
					Text(formatTime(max(0, end.timeIntervalSince(context.date))))
						.font(.system(size: 10).monospacedDigit())
				}
				.foregroundStyle(.white.opacity(0.55))
			}
		}
	}

	/// Wall-clock finish time. The i18n template carries a %TIME% placeholder;
	/// translations without one (e.g. sv "slutar") get the time appended.
	private func endsAtLabel(remaining: Double) -> String {
		// Real remaining wall time, not speed-adjusted — matches the JS player.
		let time = Self.endsAtFormatter.string(from: Date().addingTimeInterval(remaining))
		let template = viewModel.str("endsAt", "Ends at %TIME%")
		if template.contains("%TIME%") {
			return template.replacingOccurrences(of: "%TIME%", with: time)
		}
		return "\(template) \(time)"
	}
}

// formatTime lives in Views/TimeFormatting.swift (shared with the tvOS UI).

private struct HillsSpeedPill: View {
	let speed: Double
	let onSpeedChange: (Double) -> Void

	private let step = 0.25
	private let minSpeed = 0.5
	private let maxSpeed = 3.0
	private let presets: [Double] = [3.0, 2.0, 1.5, 1.25, 1.0, 0.75, 0.5]

	private var isModified: Bool { abs(speed - 1.0) > 0.01 }

	private func formatSpeed(_ value: Double) -> String {
		if value.truncatingRemainder(dividingBy: 1.0) == 0 || (value * 10).truncatingRemainder(dividingBy: 1.0) == 0 {
			return String(format: "%.1f×", value)
		}
		return String(format: "%.2f×", value)
	}

	var body: some View {
		VStack(spacing: 1) {
			Button {
				let next = min(maxSpeed, max(minSpeed, ((speed + step) * 4.0).rounded() / 4.0))
				onSpeedChange(next)
			} label: {
				Image(systemName: "plus")
					.font(.system(size: 13, weight: .semibold))
					.foregroundStyle(speed < maxSpeed ? HillsPlayerChrome.textPrimary : HillsPlayerChrome.iconDisabled)
					.frame(width: HillsPlayerChrome.pillButtonSize, height: 30)
					.contentShape(Circle())
			}
			.disabled(speed >= maxSpeed)

			Menu {
				ForEach(presets, id: \.self) { preset in
					Button {
						onSpeedChange(preset)
					} label: {
						if abs(speed - preset) < 0.01 {
							Label(formatSpeed(preset), systemImage: "checkmark")
						} else {
							Text(formatSpeed(preset))
						}
					}
				}
			} label: {
				Text(formatSpeed(speed))
					.font(.system(size: 10.5, weight: .semibold).monospacedDigit())
					.foregroundStyle(isModified ? Color.white : HillsPlayerChrome.textPrimary)
					.frame(width: HillsPlayerChrome.pillButtonSize, height: 20)
					.contentShape(Rectangle())
			}

			Button {
				let next = min(maxSpeed, max(minSpeed, ((speed - step) * 4.0).rounded() / 4.0))
				onSpeedChange(next)
			} label: {
				Image(systemName: "minus")
					.font(.system(size: 13, weight: .semibold))
					.foregroundStyle(speed > minSpeed ? HillsPlayerChrome.textPrimary : HillsPlayerChrome.iconDisabled)
					.frame(width: HillsPlayerChrome.pillButtonSize, height: 30)
					.contentShape(Circle())
			}
			.disabled(speed <= minSpeed)
		}
		.padding(.vertical, 4)
		.frame(width: HillsPlayerChrome.pillHeight)
		.background(HillsPlayerChrome.pillFill, in: RoundedRectangle(cornerRadius: HillsPlayerChrome.pillRadius, style: .continuous))
		.overlay(RoundedRectangle(cornerRadius: HillsPlayerChrome.pillRadius, style: .continuous).stroke(HillsPlayerChrome.pillBorder, lineWidth: HillsPlayerChrome.pillBorderWidth))
	}
}
#endif
