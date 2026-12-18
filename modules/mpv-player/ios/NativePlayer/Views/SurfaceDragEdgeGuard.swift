import CoreGraphics

/// Height of the strip at the top and at the bottom of the gesture surface
/// where a drag is left to the system. Notification Centre and Control Centre
/// are pulled in from the top edge, the home indicator (Control Centre on a
/// home button iPhone) from the bottom, and iOS delivers the start of those
/// swipes to the app before it takes the touch over: pulling the shade down
/// used to turn the volume or the brightness down on the way.
///
/// One minimum touch target: a finger coming in over the bezel lands well
/// inside it, and it covers the home indicator inset the bottom guard used
/// before.
let surfaceDragEdgeInset: CGFloat = 44

/// Whether a drag that began at `startY` on a gesture surface `surfaceHeight`
/// tall began in one of the edge strips. Such a drag does nothing until the
/// finger lifts, whichever way it moves: the home indicator is swiped
/// sideways too.
func surfaceDragStartsAtScreenEdge(startY: CGFloat, surfaceHeight: CGFloat) -> Bool {
	startY < surfaceDragEdgeInset || startY >= surfaceHeight - surfaceDragEdgeInset
}

private let horizontalSeekMinFullWidthSpanSec: Double = 90
private let horizontalSeekMaxFullWidthSpanSec: Double = 150
private let horizontalSeekDurationRatio: Double = 0.08
private let horizontalSeekMinWidthPt: CGFloat = 320

/// Hills / industry-standard horizontal swipe scrub span:
/// full-screen-width drag covers 90s..150s (capped to video duration), scaling at
/// 8% of duration between those bounds so short clips and feature films both
/// scrub with predictable precision.
func resolveHorizontalSwipeFullWidthSpanSec(durationSec: Double) -> Double {
	guard durationSec.isFinite, durationSec > 0 else { return 0 }
	let scaled = min(
		horizontalSeekMaxFullWidthSpanSec,
		max(horizontalSeekMinFullWidthSpanSec, durationSec * horizontalSeekDurationRatio)
	)
	return min(durationSec, scaled)
}

func calculateHorizontalSwipeSeekPosition(
	startPositionSec: Double,
	deltaX: CGFloat,
	containerWidth: CGFloat,
	durationSec: Double
) -> Double {
	guard durationSec.isFinite, durationSec > 0 else { return 0 }
	let safeStart = startPositionSec.isFinite ? min(max(startPositionSec, 0), durationSec) : 0
	let safeDeltaX = deltaX.isFinite ? Double(deltaX) : 0
	let effectiveWidth = max(Double(horizontalSeekMinWidthPt), containerWidth.isFinite ? Double(containerWidth) : 0)
	let spanSec = resolveHorizontalSwipeFullWidthSpanSec(durationSec: durationSec)
	let target = safeStart + (safeDeltaX / effectiveWidth) * spanSec
	return min(max(target, 0), durationSec)
}
