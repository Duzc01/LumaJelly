import ExpoModulesCore
import UIKit
#if os(iOS) && !targetEnvironment(macCatalyst)
import GoogleCast
#endif

enum PlayerDismissReason: String {
	case closeButton
	case programmatic
	case playbackEnded
	case error
	/// The connection to the TV is over (the remote player).
	case remoteEnded
}

internal final class NoPresenterException: Exception, @unchecked Sendable {
	override var reason: String {
		"Could not find a view controller to present the native player from"
	}
}

/// One presentation lifecycle of the native player: owns the engine, the view
/// controller and the view model, and funnels every dismissal path through a
/// single teardown ordering (see dismiss(reason:completion:)).
final class NativePlayerSession: PresentedPlayer {
	let engine: ChromeEngine
	let acceptsJsTransport = true
	/// The screen of a local engine; nil for one without, whose surface paths do not run.
	private var rendering: RenderingEngine? { engine as? RenderingEngine }
	let viewModel = PlayerViewModel()

	private var viewController: NativePlayerViewController?
	#if os(iOS)
	private var pushTransitionDelegate: PlayerPushTransitionDelegate?
	#endif
	private var isPendingStream = false
	private var currentOrientationLock: String = "landscape"
	private let emit: (String, [String: Any]) -> Void
	private let onTornDown: () -> Void
	private let presenterProvider: () -> UIViewController?
	private var isDismissing = false
	private var backgroundObserver: NSObjectProtocol?

	init(
		engine: ChromeEngine,
		emit: @escaping (String, [String: Any]) -> Void,
		onTornDown: @escaping () -> Void,
		presenterProvider: @escaping () -> UIViewController? = { nil }
	) {
		self.engine = engine
		self.emit = emit
		self.onTornDown = onTornDown
		self.presenterProvider = presenterProvider

		viewModel.engine = engine
		#if os(iOS)
		viewModel.followSystemControls()
		#endif
		viewModel.emit = emit
		viewModel.onDismissRequested = { [weak self] reason in
			self?.dismiss(reason: reason)
		}
		engine.delegate = viewModel
		backgroundObserver = NotificationCenter.default.addObserver(
			forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main
		) { [weak self] _ in self?.viewModel.syncPlayDidEnterBackground() }
	}

	deinit {
		if let backgroundObserver { NotificationCenter.default.removeObserver(backgroundObserver) }
	}

	// MARK: - Presentation

	func present(config: PlayerPresentConfigRecord, promise: Promise) throws {
		#if os(iOS) && !targetEnvironment(macCatalyst)
		OutputPickerPresenter.shared.dismissForPlayer()
		#endif
		guard let presenter = resolvePresenter() else {
			throw NoPresenterException()
		}

		try engine.start()

		isPendingStream = config.stream.pending
		currentOrientationLock = config.ui.orientationLock
		viewModel.apply(config: config)
		#if os(iOS) && !targetEnvironment(macCatalyst)
		if viewModel.capabilities.cast { followCast() }
		#endif

		#if os(iOS)
		let vc = NativePlayerViewController(
			engine: engine,
			viewModel: viewModel,
			orientationLock: config.ui.orientationLock,
			deferOrientationLock: true
		)
		vc.modalPresentationStyle = .fullScreen
		vc.modalTransitionStyle = .crossDissolve
		vc.modalPresentationCapturesStatusBarAppearance = true
		if !UIAccessibility.isReduceMotionEnabled {
			let transitionDelegate = PlayerPushTransitionDelegate()
			pushTransitionDelegate = transitionDelegate
			vc.transitioningDelegate = transitionDelegate
		}
		#else
		let vc = NativePlayerViewController(
			engine: engine,
			viewModel: viewModel,
			orientationLock: config.ui.orientationLock
		)
		vc.modalPresentationStyle = .fullScreen
		vc.modalTransitionStyle = .crossDissolve
		#endif
		viewController = vc

		// Kick the stream load off immediately so it races the push transition
		// instead of waiting for it.
		if !config.stream.pending {
			startStream(config: config)
		}

		presenter.present(vc, animated: true) { [weak self] in
			#if os(iOS)
			// Rotate only after the opaque fullscreen player has pushed in and
			// covered the detail screen underneath.
			if let self, !self.isDismissing, self.viewController === vc {
				vc.applyOrientationLock(self.currentOrientationLock)
			}
			#endif
			promise.resolve()
		}
	}

	#if os(iOS) && !targetEnvironment(macCatalyst)
	// The Cast button's glyph follows the receiver, and its sheet hands the video off: the sheet closes, then the view
	// model pauses here and asks JS to send the item. Remote opens the receiver's controls over the player, as the
	// app's sheet does.
	private func followCast() {
		viewModel.followCast()
		viewModel.onOutputSheetRequested = { [weak viewModel] anchor in
			guard let viewModel else { return }
			let presenter = OutputPickerPresenter.shared
			presenter.strings = OutputPickerStrings(viewModel.outputPickerStrings)
			presenter.present(
				anchor: anchor, playingHere: viewModel.metadata?.title,
				dlnaDevices: presenter.cachedDlnaDevices,
				onHandOff: { [weak viewModel] in viewModel?.requestCastHandOff() },
				onDlnaCast: { [weak viewModel] deviceId in viewModel?.requestDlnaCast(deviceId: deviceId) },
				onDlnaRemote: { [weak viewModel] deviceId in viewModel?.requestDlnaRemote(deviceId: deviceId) }
			) {
				GCKCastContext.sharedInstance().presentDefaultExpandedMediaControls()
			}
				viewModel.notifyOutputSheetOpened()
		}
	}
	#endif

	/// In-place stream swap while presented: track/bitrate re-negotiation and
	/// episode changes. The renderer replaces the current file on the live mpv
	/// handle — no destroy/restart dance is needed on this path.
	func load(config: PlayerPresentConfigRecord) {
		let isNewItem = config.metadata?.itemId != viewModel.metadata?.itemId
		let wasPending = isPendingStream
		isPendingStream = config.stream.pending
		currentOrientationLock = config.ui.orientationLock
		viewModel.prepareForReload()
		viewModel.apply(config: config)
		#if os(iOS) && !targetEnvironment(macCatalyst)
		if isNewItem || wasPending {
			viewController?.applyOrientationLock(config.ui.orientationLock)
		}
		// A stream that brings the Cast button needs its sheet: a player presented with a downloaded file had none.
		if viewModel.capabilities.cast && viewModel.onOutputSheetRequested == nil { followCast() }
		#endif
		if !config.stream.pending {
			startStream(config: config, force: true)
		}
	}

	private func startStream(config: PlayerPresentConfigRecord, force: Bool = false) {
		guard let loadConfig = config.stream.toVideoLoadConfig() else { return }
		engine.loadVideo(config: loadConfig, force: force)
		rendering?.setPictureInPictureAutoStartEnabled(config.ui.allowPip)
		engine.setSkipIntervals(forward: viewModel.seekForwardSec, backward: viewModel.seekBackwardSec)
		// Written on every swap, not only on a change: mpv's speed property
		// persists on the handle across loadfile, so an in-place swap from a 2×
		// stream to a 1× config must write 1.0 or the old speed carries over.
		// An engine that cannot change speed is left alone; mpv always can. A
		// group and a channel play at 1× (apply() above set both flags); the
		// saved speed stays the viewer's for everything else.
		if viewModel.capabilities.speed {
			let speed = viewModel.canChangeSpeed ? config.ui.initialPlaybackSpeed : 1.0
			engine.setSpeed(speed: speed)
			viewModel.speed = speed
		}
		// Same persistence rule as speed: sync offsets and gain survive on
		// the mpv handle across loadfile, so write the view model's current
		// values on every swap (apply() resets them when the item changes).
		rendering?.setSubtitleDelay(viewModel.subtitleDelay)
		engine.setAudioDelay(viewModel.audioDelay)
		engine.setVolumeBoost(viewModel.volumeBoostPercent)
		engine.setDialogueBoost(viewModel.dialogueBoostEnabled)
		engine.setMonoDownmix(viewModel.monoAudioEnabled)
		if let style = config.subtitleStyle {
			applySubtitleStyle(style)
		}
		// Zoom survives in-place swaps (layer gravity), but the subtitle
		// position compensation depends on the NEW video's aspect ratio.
		viewModel.applyZoomState()
		if let metadata = config.metadata {
			applyNowPlayingMetadata(metadata)
		}
	}

	private func applySubtitleStyle(_ style: SubtitleStyleRecord) {
		guard let rendering else { return }
		if let marginY = style.marginY { rendering.setSubtitleMarginY(marginY) }
		if let alignX = style.alignX { rendering.setSubtitleAlignX(alignX) }
		if let alignY = style.alignY { rendering.setSubtitleAlignY(alignY) }

		var appearance: [String: Any] = [:]
		if let color = style.color { appearance["color"] = color }
		if let font = style.font { appearance["font"] = font }
		if let background = style.background { appearance["background"] = background }
		if let padding = style.backgroundPadding { appearance["backgroundPadding"] = padding }
		if !appearance.isEmpty { rendering.setSubtitleStyle(config: appearance) }

		if let assOverride = style.assOverride { rendering.setSubtitleAssOverride(assOverride) }
	}

	func applyNowPlayingMetadata(_ metadata: MetadataRecord) {
		var dict: [String: String] = [:]
		if let title = metadata.title { dict["title"] = title }
		if let subtitle = metadata.subtitle { dict["artist"] = subtitle }
		if let artworkUri = metadata.artworkUri { dict["artworkUri"] = artworkUri }
		if !dict.isEmpty {
			engine.setNowPlayingMetadata(dict, artworkHeaders: metadata.artworkHeaders)
		}
	}

	private func resolvePresenter() -> UIViewController? {
		resolvePlayerPresenter(from: presenterProvider())
	}

	// MARK: - Teardown

	/// Every dismissal path (close button, programmatic dismiss(), EOF
	/// auto-close, fatal error) funnels through here. Ordering matters:
	/// 1. stop UI timers, 2. disarm/stop PiP, 3. emit onDismiss from a
	/// coherent position snapshot BEFORE engine teardown so JS reports the
	/// final progress correctly, 4. dismiss the VC, 5. shut the engine down
	/// in the completion so the last frame stays up during the fade.
	func dismiss(reason: PlayerDismissReason, completion: (() -> Void)? = nil) {
		guard !isDismissing else {
			completion?()
			return
		}
		isDismissing = true

		viewModel.willTeardown()
		#if os(iOS) && !targetEnvironment(macCatalyst)
		// The player's dismissal takes the sheet it opened down too, without telling the sheet.
		OutputPickerPresenter.shared.releasePlayerSheet()
		#endif
		rendering?.setPictureInPictureAutoStartEnabled(false)
		if rendering?.isPictureInPictureActive() == true {
			rendering?.stopPictureInPicture()
		}

		let duration = engine.getDuration()
		// Read the position off the view model, not the engine: the engine's
		// cache starts at 0 and only fills on mpv's first time-pos callback, so
		// an exit before that reports 0 and loses the resume point — the
		// reported bug. `position` is seeded with the stream's start position,
		// written by every authoritative tick and synchronously by every seek,
		// and never by the display link or a scrub, so it is exactly what the
		// last onProgress carried, or the target of a seek made since. Android
		// reads its authoritativePosition the same way.
		emit("onDismiss", [
			"positionSec": viewModel.position,
			"durationSec": duration,
			"reason": reason.rawValue,
		])

		let finish = { [weak self] in
			guard let self else { return }
			// shutdown() performs mpv_terminate_destroy on a background queue
			// (renderer.stop()) and hands the audio session back — never
			// reorder this to before the VC dismissal completes.
			self.engine.shutdown()
			self.viewController = nil
			#if os(iOS)
			self.pushTransitionDelegate = nil
			#endif
			self.onTornDown()
			completion?()
		}

		if let vc = viewController, let presenter = vc.presentingViewController {
			presenter.dismiss(animated: true) {
				// The landscape lock died with the VC, but iOS never re-reads
				// the hierarchy's supported orientations on its own after a
				// dismissal — the JS-side expo-screen-orientation unlock runs
				// on onDismiss, while this VC is still up, so its
				// re-evaluation resolves against our landscape mask. Without
				// this the app stays stuck in landscape until some navigation
				// forces a re-evaluation.
				#if os(iOS)
				presenter.setNeedsUpdateOfSupportedInterfaceOrientations()
				#endif
				finish()
			}
		} else {
			finish()
		}
	}

	/// Synchronous teardown for module destruction (app reload). No events —
	/// the JS side is going away with us.
	func teardownImmediately() {
		guard !isDismissing else { return }
		isDismissing = true
		viewModel.willTeardown()
		#if os(iOS) && !targetEnvironment(macCatalyst)
		OutputPickerPresenter.shared.releasePlayerSheet()
		#endif
		let presenter = viewController?.presentingViewController
		presenter?.dismiss(animated: false)
		#if os(iOS)
		presenter?.setNeedsUpdateOfSupportedInterfaceOrientations()
		#endif
		engine.shutdown()
		viewController = nil
		#if os(iOS)
		pushTransitionDelegate = nil
		#endif
	}
}

#if os(iOS)
/// Presents the fullscreen player with a smooth right-to-left push transition
/// (Hills / navigation-push style) while leaving dismissal on the controller's
/// default cross-dissolve so exiting from landscape never flashes a sideways
/// detail screen.
private final class PlayerPushTransitionDelegate: NSObject, UIViewControllerTransitioningDelegate {
	func animationController(
		forPresented presented: UIViewController,
		presenting: UIViewController,
		source: UIViewController
	) -> UIViewControllerAnimatedTransitioning? {
		PlayerPushPresentAnimator()
	}

	func animationController(
		forDismissed dismissed: UIViewController
	) -> UIViewControllerAnimatedTransitioning? {
		nil
	}
}

private final class PlayerPushPresentAnimator: NSObject, UIViewControllerAnimatedTransitioning {
	private static let duration: TimeInterval = 0.28

	func transitionDuration(using transitionContext: UIViewControllerContextTransitioning?) -> TimeInterval {
		Self.duration
	}

	func animateTransition(using transitionContext: UIViewControllerContextTransitioning) {
		guard let toVC = transitionContext.viewController(forKey: .to),
			let toView = transitionContext.view(forKey: .to)
		else {
			transitionContext.completeTransition(false)
			return
		}
		let containerView = transitionContext.containerView
		let finalFrame = transitionContext.finalFrame(for: toVC)
		let frame = finalFrame.isEmpty ? containerView.bounds : finalFrame
		let fromView = transitionContext.view(forKey: .from)

		toView.frame = frame
		toView.transform = CGAffineTransform(translationX: frame.width, y: 0)
		toView.layer.shadowColor = UIColor.black.cgColor
		toView.layer.shadowOpacity = 0.28
		toView.layer.shadowRadius = 12
		toView.layer.shadowOffset = CGSize(width: -4, height: 0)
		containerView.addSubview(toView)

		let parallaxOffset = -frame.width * 0.25
		UIView.animate(
			withDuration: Self.duration,
			delay: 0,
			options: [.curveEaseOut],
			animations: {
				toView.transform = .identity
				fromView?.transform = CGAffineTransform(translationX: parallaxOffset, y: 0)
			},
			completion: { finished in
				fromView?.transform = .identity
				toView.transform = .identity
				toView.layer.shadowOpacity = 0
				transitionContext.completeTransition(finished && !transitionContext.transitionWasCancelled)
			}
		)
	}
}
#endif
