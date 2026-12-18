package expo.modules.mpvplayer.nativeplayer.ui

import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateCentroidSize
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.PointerInputChange
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChange
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import expo.modules.mpvplayer.nativeplayer.PlayerConstants
import expo.modules.mpvplayer.nativeplayer.PlayerViewModel
import expo.modules.mpvplayer.nativeplayer.UIOptionsRecord
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

internal enum class DragAxis { HORIZONTAL, VERTICAL }

private const val HORIZONTAL_SEEK_MIN_SPAN_SEC = 90.0
private const val HORIZONTAL_SEEK_MAX_SPAN_SEC = 150.0
private const val HORIZONTAL_SEEK_DURATION_RATIO = 0.08
private const val HORIZONTAL_SEEK_MIN_WIDTH_PX = 320f

/**
 * Hills / industry-standard horizontal swipe seek math:
 * a full-screen-width horizontal drag spans 90s..150s (capped to duration),
 * scaling at 8% of duration between those bounds so short clips, episodes,
 * and long movies all scrub predictably without jumping tens of minutes.
 */
internal fun resolveHorizontalSwipeFullWidthSpanSec(durationSec: Double): Double {
    if (!durationSec.isFinite() || durationSec <= 0.0) return 0.0
    val scaled = (durationSec * HORIZONTAL_SEEK_DURATION_RATIO)
        .coerceIn(HORIZONTAL_SEEK_MIN_SPAN_SEC, HORIZONTAL_SEEK_MAX_SPAN_SEC)
    return min(durationSec, scaled)
}

internal fun calculateHorizontalSwipeSeekPosition(
    startPositionSec: Double,
    deltaX: Float,
    containerWidth: Float,
    durationSec: Double
): Double {
    if (!durationSec.isFinite() || durationSec <= 0.0) return 0.0
    val safeStart = if (startPositionSec.isFinite()) startPositionSec.coerceIn(0.0, durationSec) else 0.0
    val safeDeltaX = if (deltaX.isFinite()) deltaX else 0f
    val effectiveWidth = max(HORIZONTAL_SEEK_MIN_WIDTH_PX, if (containerWidth.isFinite()) containerWidth else 0f)
    val spanSec = resolveHorizontalSwipeFullWidthSpanSec(durationSec)
    val deltaSec = (safeDeltaX / effectiveWidth) * spanSec
    return (safeStart + deltaSec).coerceIn(0.0, durationSec)
}

/**
 * Whether a touch that went down at [y] on a gesture plane [height] tall
 * began in one of the edge strips, [edgePx] high, that are left to the
 * system. See [PlayerConstants.EDGE_DRAG_DEAD_ZONE_DP].
 */
internal fun startsAtScreenEdge(y: Float, height: Float, edgePx: Float): Boolean =
    y < edgePx || y >= height - edgePx

/**
 * Whether a drag that locked on [axis] does anything: sideways it scrubs, up
 * or down it sets the brightness on the left half and the volume on the
 * right. One whose gesture is switched off does nothing until the finger
 * lifts, and neither does a scrub on a live stream, which has no timeline.
 */
internal fun dragIsAllowed(
    axis: DragAxis,
    onLeftHalf: Boolean,
    options: UIOptionsRecord,
    isLive: Boolean
): Boolean = when {
    axis == DragAxis.HORIZONTAL -> !isLive
    onLeftHalf -> options.brightnessSwipeEnabled
    else -> options.volumeSwipeEnabled
}

@Composable
fun GesturePlane(
    viewModel: PlayerViewModel,
    modifier: Modifier = Modifier
) {
    val density = LocalDensity.current
    val verticalTravelPx = with(density) { PlayerConstants.VERTICAL_DRAG_RANGE_DP.dp.toPx() }
    val edgeDeadZonePx = with(density) { PlayerConstants.EDGE_DRAG_DEAD_ZONE_DP.dp.toPx() }

    var dragAxis by remember { mutableStateOf<DragAxis?>(null) }
    var dragOnLeftHalf by remember { mutableStateOf(false) }
    var dragStartPositionSec by remember { mutableStateOf(0.0) }
    var dragStartLevel by remember { mutableStateOf(0f) }
    var dragSuppressed by remember { mutableStateOf(false) }
    var pinchFlipped by remember { mutableStateOf(false) }

    Box(
        modifier = modifier
            .fillMaxSize()
            .pointerInput(Unit) {
                detectTapGestures(
                    onTap = {
                        viewModel.toggleControls()
                    },
                    onDoubleTap = {
                        if (!viewModel.controlsLocked && !viewModel.showStillWatching) {
                            val willPlay = !viewModel.isPlaying
                            viewModel.togglePlayPause()
                            viewModel.flashDoubleTapPlayPauseFeedback(willPlay)
                        } else {
                            viewModel.toggleControls()
                        }
                    },
                    onLongPress = {
                        if (!viewModel.controlsLocked && viewModel.uiOptions.holdToSpeedEnabled) {
                            viewModel.startHoldSpeed()
                        }
                    }
                )
            }
            .pointerInput(viewModel.isHoldSpeedActive) {
                // When hold-to-speed is engaged, release on pointer lift
                if (viewModel.isHoldSpeedActive) {
                    awaitPointerEventScope {
                        while (true) {
                            val event = awaitPointerEvent()
                            if (event.changes.all { !it.pressed }) {
                                viewModel.stopHoldSpeed()
                                break
                            }
                        }
                    }
                }
            }
            .pointerInput(verticalTravelPx, edgeDeadZonePx, viewModel.controlsLocked) {
                if (viewModel.controlsLocked) return@pointerInput

                awaitEachGesture {
                    val down = awaitFirstDown(requireUnconsumed = false)
                    val width = size.width.toFloat()
                    val height = size.height.toFloat()
                    val startedAtEdge = startsAtScreenEdge(down.position.y, height, edgeDeadZonePx)

                    dragAxis = null
                    dragOnLeftHalf = down.position.x < (width / 2)
                    dragStartPositionSec = viewModel.displayPosition.coerceAtLeast(0.0)
                    val supportsVolumeBoost = viewModel.capabilities.decoderSettings
                    dragStartLevel = if (dragOnLeftHalf) {
                        viewModel.brightnessController?.brightness ?: 0.5f
                    } else {
                        val sysVol = viewModel.volumeController?.volume ?: 0.5f
                        val boostExtra = if (supportsVolumeBoost && sysVol >= 0.99f) {
                            ((viewModel.volumeBoostPercent - 100) / 100f).coerceIn(0f, 1f)
                        } else {
                            0f
                        }
                        sysVol + boostExtra
                    }
                    dragSuppressed = false
                    pinchFlipped = false

                    var totalPanX = 0f
                    var totalPanY = 0f
                    var accumulatedZoom = 1f

                    do {
                        val event = awaitPointerEvent()
                        val pointers = event.changes

                        // Check for pinch zoom if 2+ pointers
                        if (pointers.size >= 2 && viewModel.uiOptions.pinchToZoomEnabled && viewModel.capabilities.zoom) {
                            dragSuppressed = true
                            val zoomChange = event.calculateZoom()
                            accumulatedZoom *= zoomChange

                            if (!pinchFlipped) {
                                if (accumulatedZoom > PlayerConstants.PINCH_ZOOM_IN_THRESHOLD && !viewModel.isZoomedToFill) {
                                    viewModel.toggleZoomToFill()
                                    pinchFlipped = true
                                } else if (accumulatedZoom < PlayerConstants.PINCH_ZOOM_OUT_THRESHOLD && viewModel.isZoomedToFill) {
                                    viewModel.toggleZoomToFill()
                                    pinchFlipped = true
                                }
                            }
                            pointers.forEach { it.consume() }
                            continue
                        }

                        if (dragSuppressed || viewModel.isHoldSpeedActive) {
                            pointers.forEach { it.consume() }
                            continue
                        }

                        // A swipe in from the top or bottom edge is the
                        // system's. Nothing is consumed, so a tap in the
                        // strip still toggles the controls.
                        if (startedAtEdge) continue

                        val pan = event.calculatePan()
                        totalPanX += pan.x
                        totalPanY += pan.y

                        // Determine drag axis lock on first significant movement (> 10px)
                        if (dragAxis == null) {
                            if (abs(totalPanX) > 15f || abs(totalPanY) > 15f) {
                                val axis = if (abs(totalPanX) > abs(totalPanY)) {
                                    DragAxis.HORIZONTAL
                                } else {
                                    DragAxis.VERTICAL
                                }
                                dragAxis = axis
                                if (!dragIsAllowed(axis, dragOnLeftHalf, viewModel.uiOptions, viewModel.isLive)) {
                                    dragAxis = null
                                    dragSuppressed = true
                                } else if (dragAxis == DragAxis.HORIZONTAL) {
                                    viewModel.startScrubbing()
                                } else {
                                    if (dragOnLeftHalf) {
                                        // An engine with no screen here leaves no brightness to drive.
                                        if (viewModel.capabilities.brightness) {
                                            viewModel.brightnessController?.isUserInteracting = true
                                            viewModel.revealBrightnessSliderTransiently()
                                        }
                                    } else {
                                        viewModel.volumeController?.isUserInteracting = true
                                        viewModel.revealVolumeSliderTransiently()
                                    }
                                }
                            }
                        }

                        // Apply locked drag
                        when (dragAxis) {
                            DragAxis.HORIZONTAL -> {
                                val newPos = calculateHorizontalSwipeSeekPosition(
                                    startPositionSec = dragStartPositionSec,
                                    deltaX = totalPanX,
                                    containerWidth = width,
                                    durationSec = viewModel.duration
                                )
                                viewModel.updateScrub(newPos)
                                pointers.forEach { it.consume() }
                            }
                            DragAxis.VERTICAL -> {
                                val deltaFraction = -(totalPanY / verticalTravelPx)
                                if (dragOnLeftHalf) {
                                    val newLevel = (dragStartLevel + deltaFraction).coerceIn(0.0f, 1.0f)
                                    if (viewModel.capabilities.brightness) {
                                        viewModel.brightnessController?.setBrightness(newLevel)
                                        viewModel.revealBrightnessSliderTransiently()
                                    }
                                } else {
                                    // Hills-style seamless volume swipe: 0..100% system volume, then 100..200% software boost.
                                    val maxLevel = if (supportsVolumeBoost) 2.0f else 1.0f
                                    val newLevel = (dragStartLevel + deltaFraction).coerceIn(0.0f, maxLevel)
                                    if (newLevel <= 1.0f) {
                                        viewModel.volumeController?.setVolume(newLevel)
                                        if (supportsVolumeBoost && viewModel.volumeBoostPercent != 100) {
                                            viewModel.setVolumeBoost(100)
                                        }
                                    } else {
                                        viewModel.volumeController?.setVolume(1.0f)
                                        val boostPercent = (100 + ((newLevel - 1.0f) * 100f).roundToInt()).coerceIn(100, 200)
                                        if (viewModel.volumeBoostPercent != boostPercent) {
                                            viewModel.setVolumeBoost(boostPercent)
                                        }
                                    }
                                    viewModel.revealVolumeSliderTransiently()
                                }
                                pointers.forEach { it.consume() }
                            }
                            null -> {}
                        }

                    } while (event.changes.any { it.pressed })

                    // Gesture ended
                    if (dragAxis == DragAxis.HORIZONTAL) {
                        viewModel.finishScrubbing(viewModel.scrubPosition)
                    } else if (dragAxis == DragAxis.VERTICAL) {
                        viewModel.brightnessController?.isUserInteracting = false
                        viewModel.volumeController?.isUserInteracting = false
                    }
                    if (viewModel.isHoldSpeedActive) {
                        viewModel.stopHoldSpeed()
                    }
                }
            }
    )
}
