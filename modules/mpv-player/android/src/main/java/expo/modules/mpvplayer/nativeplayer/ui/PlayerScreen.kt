package expo.modules.mpvplayer.nativeplayer.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.calculateEndPadding
import androidx.compose.foundation.layout.calculateStartPadding
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.LockOpen
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.unit.max
import androidx.compose.ui.zIndex
import expo.modules.mpvplayer.nativeplayer.PlayerViewModel
import java.util.Locale
import kotlin.math.roundToInt

@Composable
fun PlayerScreen(
    viewModel: PlayerViewModel,
    onPipClick: (() -> Unit)? = null
) {
    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val isCompact = maxWidth < 500.dp
        val layoutDirection = LocalLayoutDirection.current
        val cutoutInsets = WindowInsets.displayCutout.asPaddingValues()
        val edgeStart = max(cutoutInsets.calculateStartPadding(layoutDirection), PlayerEdgeHorizontalMin)
        val edgeEnd = max(cutoutInsets.calculateEndPadding(layoutDirection), PlayerEdgeHorizontalMin)
        val edgeTop = max(cutoutInsets.calculateTopPadding(), 8.dp)
        val edgeBottom = max(cutoutInsets.calculateBottomPadding(), 10.dp)

        // Layer 1: Gesture plane (full screen touch and gesture handling)
        GesturePlane(viewModel = viewModel)

        // Layer 2: Gradient scrims
        AnimatedVisibility(
            visible = viewModel.controlsVisible,
            enter = fadeIn(),
            exit = fadeOut()
        ) {
            Box(modifier = Modifier.fillMaxSize()) {
                // Top scrim
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(104.dp)
                        .align(Alignment.TopCenter)
                        .background(
                            Brush.verticalGradient(
                                colors = listOf(PlayerDarkScrim, Color.Transparent)
                            )
                        )
                )

                // Bottom scrim
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(152.dp)
                        .align(Alignment.BottomCenter)
                        .background(
                            Brush.verticalGradient(
                                colors = listOf(Color.Transparent, PlayerDarkScrim)
                            )
                        )
                )
            }
        }

        // Layer 3: Controls (Top Bar, Center Controls, Bottom Bar)
        AnimatedVisibility(
            visible = viewModel.controlsVisible,
            enter = fadeIn(),
            exit = fadeOut()
        ) {
            Box(modifier = Modifier.fillMaxSize()) {
                PlayerTopBar(
                    viewModel = viewModel,
                    compact = isCompact,
                    onPipClick = onPipClick,
                    modifier = Modifier
                        .align(Alignment.TopCenter)
                        .zIndex(2f)
                        .padding(start = edgeStart, end = edgeEnd, top = edgeTop)
                )

                if (viewModel.capabilities.lockControls) {
                    Box(
                        modifier = Modifier
                            .align(Alignment.CenterStart)
                            .padding(start = edgeStart)
                            .size(PlayerPillHeight)
                            .clip(CircleShape)
                            .background(PlayerPillBackground)
                            .border(PlayerPillBorderWidth, PlayerPillBorder, CircleShape)
                            .clickable { viewModel.lockControls() },
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Default.LockOpen,
                            contentDescription = viewModel.strings.get("lockControls", "Lock Controls"),
                            tint = PlayerTextPrimary,
                            modifier = Modifier.size(19.dp)
                        )
                    }
                }

                if (viewModel.canChangeSpeed && viewModel.capabilities.speed) {
                    HillsSpeedPill(
                        viewModel = viewModel,
                        speed = viewModel.speed,
                        onSpeedChange = { viewModel.setSpeed(it) },
                        modifier = Modifier
                            .align(Alignment.CenterEnd)
                            .padding(end = edgeEnd)
                    )
                }

                PlayerBottomBar(
                    viewModel = viewModel,
                    horizontalPadding = 0.dp,
                    showsChromeRow = true,
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .zIndex(2f)
                        .padding(start = edgeStart, end = edgeEnd, bottom = edgeBottom)
                )
            }
        }

        // Layer 4: Buffering Spinner (center stays clean with only this spinner while buffering)
        if ((viewModel.isBuffering || viewModel.isSwitchingItem) && !viewModel.isScrubbing && viewModel.errorMessage == null) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .windowInsetsPadding(
                        WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal)
                    ),
                contentAlignment = Alignment.Center
            ) {
                CircularProgressIndicator(
                    color = Color.White,
                    modifier = Modifier.size(24.dp),
                    strokeWidth = 2.25.dp
                )
            }
        }

        // Layer 5: Transient Edge Sliders (shown only during brightness/volume gestures or hardware volume)
        Row(
            modifier = Modifier
                .fillMaxSize()
                .windowInsetsPadding(
                    WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal)
                )
                .padding(horizontal = 20.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (viewModel.uiOptions.showBrightnessSlider && viewModel.capabilities.brightness &&
                viewModel.brightnessSliderRevealed
            ) {
                BrightnessSliderView(
                    viewModel = viewModel,
                    controller = viewModel.brightnessController
                )
            }
            Spacer(modifier = Modifier.weight(1f))
            if (viewModel.uiOptions.showVolumeSlider &&
                viewModel.volumeSliderRevealed
            ) {
                VolumeSliderView(
                    viewModel = viewModel,
                    controller = viewModel.volumeController
                )
            }
        }

        // Layer 6: Action Pills (Skip Segment, Next Episode Countdown) — smooth spring dodge above bottom bar (Hills oz7 parity)
        val skipBottomPadding by animateDpAsState(
            targetValue = when {
                !viewModel.controlsVisible -> 24.dp
                isCompact -> 144.dp
                else -> 124.dp
            },
            animationSpec = spring(
                dampingRatio = Spring.DampingRatioNoBouncy,
                stiffness = Spring.StiffnessMediumLow
            ),
            label = "skipPillDodge"
        )
        if (!viewModel.controlsLocked) {
            val countdown = viewModel.countdownRemaining
            val next = viewModel.nextEpisode
            if (countdown != null && next != null) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(end = edgeEnd, bottom = edgeBottom + skipBottomPadding),
                    contentAlignment = Alignment.BottomEnd
                ) {
                    NextEpisodeCountdownView(
                        viewModel = viewModel,
                        next = next,
                        remaining = countdown
                    )
                }
            } else {
                // A type set to "auto" gets no pill: the user asked for it
                // to be handled for them, and the notice explains the jump.
                viewModel.activeSegment
                    ?.takeIf { it.skipMode != "auto" }
                    ?.let { segment ->
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(start = edgeStart, bottom = edgeBottom + skipBottomPadding),
                            contentAlignment = Alignment.BottomStart
                        ) {
                            SkipSegmentButton(viewModel = viewModel, segment = segment)
                        }
                    }
            }
        }

        // Layer 6b: "… skipped" notice, top centre
        viewModel.skippedSegmentNotice?.let { notice ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .windowInsetsPadding(
                        WindowInsets.safeDrawing.only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal)
                    )
                    .padding(top = 16.dp),
                contentAlignment = Alignment.TopCenter
            ) {
                SegmentSkippedNotice(text = notice)
            }
        }

        // Layer 7: 2x Hold-Speed Pill
        if (viewModel.isHoldSpeedActive) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .windowInsetsPadding(
                        WindowInsets.safeDrawing.only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal)
                    )
                    .padding(top = 24.dp),
                contentAlignment = Alignment.TopCenter
            ) {
                HoldSpeedPill(speedRate = viewModel.uiOptions.holdToSpeedRate)
            }
        }

        // Layer 7b: Horizontal Swipe Scrub Preview Pill (when controls are hidden)
        if (viewModel.isScrubbing && !viewModel.controlsVisible && viewModel.duration > 0.0) {
            Box(
                modifier = Modifier.fillMaxSize(),
                contentAlignment = Alignment.Center
            ) {
                ScrubPreviewPill(
                    positionSec = viewModel.scrubPosition,
                    durationSec = viewModel.duration,
                    deltaSec = viewModel.scrubPosition - viewModel.scrubStartPosition
                )
            }
        }

        // Layer 7c: Double-Tap Play/Pause Feedback Pill
        viewModel.doubleTapPlayPausePlaying?.let { playing ->
            Box(
                modifier = Modifier.fillMaxSize(),
                contentAlignment = Alignment.Center
            ) {
                DoubleTapPlayPausePill(playing = playing)
            }
        }

        // Layer 8: Double-Tap Seek Feedback Pill
        viewModel.doubleTapSeekForward?.let { forward ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .windowInsetsPadding(
                        WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal)
                    )
                    .padding(horizontal = 48.dp),
                contentAlignment = if (forward) Alignment.CenterEnd else Alignment.CenterStart
            ) {
                DoubleTapSeekPill(
                    forward = forward,
                    seconds = if (forward) viewModel.uiOptions.seekForwardSec else viewModel.uiOptions.seekBackwardSec
                )
            }
        }

        // Layer 9: Unlock Controls Pill (in lock mode) — left center slot matching the Lock button (Hills re5 parity)
        if (viewModel.controlsLocked && viewModel.unlockButtonRevealed) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(start = edgeStart),
                contentAlignment = Alignment.CenterStart
            ) {
                UnlockControlsPill(viewModel = viewModel)
            }
        }

        // Layer 10: Technical Info Overlay
        TechnicalInfoLayer(viewModel = viewModel)

        // Layer 11: Still Watching Overlay
        if (viewModel.showStillWatching) {
            StillWatchingOverlay(viewModel = viewModel)
        }

        // Layer 12: Sheets (Episode List & Subtitle Search)
        if (viewModel.showEpisodeList) {
            EpisodeListSheet(
                viewModel = viewModel,
                onDismiss = {
                    viewModel.showEpisodeList = false
                    viewModel.scheduleAutoHide()
                }
            )
        }

        if (viewModel.showSkipIntroOutro) {
            SkipIntroOutroSheet(
                viewModel = viewModel,
                onDismiss = {
                    viewModel.showSkipIntroOutro = false
                    viewModel.scheduleAutoHide()
                }
            )
        }

        if (viewModel.showSubtitleSearch) {
            SubtitleSearchSheet(
                viewModel = viewModel,
                onDismiss = {
                    viewModel.showSubtitleSearch = false
                    viewModel.scheduleAutoHide()
                }
            )
        }

        if (viewModel.showSubtitleScaleOverlay) {
            SubtitleScaleOverlay(viewModel)
        }

        if (viewModel.showSyncPlayQueue) {
            SyncPlayQueuePhoneSheet(viewModel)
        }

        // Layer 13: Playback error, above everything (iOS parity)
        PlayerErrorOverlay(viewModel = viewModel)
    }
}

@Composable
private fun HillsSpeedPill(
    viewModel: PlayerViewModel,
    speed: Double,
    onSpeedChange: (Double) -> Unit,
    modifier: Modifier = Modifier,
) {
    val step = 0.25
    val minSpeed = 0.5
    val maxSpeed = 3.0
    val presets = remember { listOf(3.0, 2.0, 1.5, 1.25, 1.0, 0.75, 0.5) }
    val isModified = kotlin.math.abs(speed - 1.0) > 0.01
    var menuExpanded by remember { mutableStateOf(false) }

    Box(modifier = modifier) {
        Column(
            modifier = Modifier
                .width(PlayerPillHeight)
                .clip(RoundedCornerShape(PlayerPillRadius))
                .background(PlayerPillBackground)
                .border(PlayerPillBorderWidth, PlayerPillBorder, RoundedCornerShape(PlayerPillRadius))
                .padding(vertical = 4.dp, horizontal = 3.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(1.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(width = PlayerPillButtonSize, height = 30.dp)
                    .clip(CircleShape)
                    .clickable(enabled = speed < maxSpeed) {
                        val next = (((speed + step) * 4.0).roundToInt() / 4.0).coerceIn(minSpeed, maxSpeed)
                        onSpeedChange(next)
                    },
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Default.Add,
                    contentDescription = "Increase playback speed",
                    tint = if (speed < maxSpeed) PlayerTextPrimary else PlayerTextPrimary.copy(alpha = 0.35f),
                    modifier = Modifier.size(16.dp)
                )
            }

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .clickable {
                        menuExpanded = true
                        viewModel.menuInteractionStarted()
                    }
                    .padding(vertical = 3.dp),
                contentAlignment = Alignment.Center
            ) {
                val label = if (speed % 1.0 == 0.0 || (speed * 10) % 1.0 == 0.0) {
                    String.format(Locale.US, "%.1f×", speed)
                } else {
                    String.format(Locale.US, "%.2f×", speed)
                }
                Text(
                    text = label,
                    color = if (isModified) PlayerAccentColor else PlayerTextPrimary,
                    fontSize = 10.5.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1
                )

                HillsDropdownMenu(
                    expanded = menuExpanded,
                    compact = true,
                    placement = PopoverPlacement.LeftCenter,
                    title = viewModel.strings.get("speed", "Speed"),
                    onDismissRequest = {
                        menuExpanded = false
                        viewModel.scheduleAutoHide()
                    }
                ) {
                    presets.forEach { preset ->
                        val selected = kotlin.math.abs(speed - preset) < 0.01
                        val presetLabel = if (preset % 1.0 == 0.0 || (preset * 10) % 1.0 == 0.0) {
                            String.format(Locale.US, "%.1f×", preset)
                        } else {
                            String.format(Locale.US, "%.2f×", preset)
                        }
                        PopoverActionRow(
                            label = presetLabel,
                            selected = selected,
                            onClick = {
                                onSpeedChange(preset)
                                menuExpanded = false
                                viewModel.scheduleAutoHide()
                            }
                        )
                    }
                }
            }

            Box(
                modifier = Modifier
                    .size(width = PlayerPillButtonSize, height = 30.dp)
                    .clip(CircleShape)
                    .clickable(enabled = speed > minSpeed) {
                        val next = (((speed - step) * 4.0).roundToInt() / 4.0).coerceIn(minSpeed, maxSpeed)
                        onSpeedChange(next)
                    },
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Default.Remove,
                    contentDescription = "Decrease playback speed",
                    tint = if (speed > minSpeed) PlayerTextPrimary else PlayerTextPrimary.copy(alpha = 0.35f),
                    modifier = Modifier.size(16.dp)
                )
            }
        }
    }
}
