package expo.modules.mpvplayer.nativeplayer.ui.tv

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bookmarks
import androidx.compose.material.icons.filled.ClosedCaption
import androidx.compose.material.icons.filled.FastForward
import androidx.compose.material.icons.filled.FastRewind
import androidx.compose.material.icons.filled.FormatListBulleted
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.SkipPrevious
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material.icons.filled.VolumeOff
import androidx.compose.material.icons.filled.VolumeUp
// tv-material3's Icon, not compose.material3's: the TV IconButton feeds its
// content color through the TV library's LocalContentColor, which the mobile
// Icon never reads (it defaults to black).
import androidx.tv.material3.Icon
import androidx.tv.material3.LocalContentColor
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.BorderStroke
import androidx.tv.material3.Border
import androidx.tv.material3.Button
import androidx.tv.material3.ButtonDefaults
import androidx.tv.material3.IconButton
import androidx.tv.material3.IconButtonDefaults
import androidx.tv.material3.Text
import expo.modules.mpvplayer.nativeplayer.PlayerViewModel
import expo.modules.mpvplayer.nativeplayer.TvMenuScreen
import expo.modules.mpvplayer.nativeplayer.ui.SeekIcon
import kotlinx.coroutines.delay

enum class TvControl {
    BACK,
    ZOOM,
    PREV_EPISODE,
    SKIP_BACK,
    PREV_CHAPTER,
    PLAY_PAUSE,
    NEXT_CHAPTER,
    SKIP_FORWARD,
    NEXT_EPISODE,
    MUTE,
    SKIP_SEGMENT,
    EPISODES,
    CHAPTERS,
    QUALITY,
    AUDIO,
    SUBTITLES,
    SPEED,
    SYNCPLAY_QUEUE,
    MORE
}

@Composable
fun TvControlsRow(
    viewModel: PlayerViewModel,
    lastFocused: TvControl?,
    onControlFocused: (TvControl) -> Unit,
    focusRequesters: Map<TvControl, FocusRequester> = remember {
        TvControl.entries.associateWith { FocusRequester() }
    },
    modifier: Modifier = Modifier
) {
    val isEpisode = viewModel.metadata?.isEpisode == true && !viewModel.syncPlayActive
    val showPrevious = isEpisode || viewModel.syncPlay?.hasPrevious == true
    val showNext = isEpisode || viewModel.syncPlay?.hasNext == true
    val hasChapters = viewModel.chapters.isNotEmpty()
    val hasEpisodes =
        (viewModel.episodeList.isNotEmpty() || viewModel.episodeSeasons.isNotEmpty()) &&
            !viewModel.syncPlayActive
    val hasQuality = viewModel.qualityMenu.isNotEmpty()
    val hasAudio = viewModel.audioMenu.isNotEmpty()
    val hasSubtitles = viewModel.subtitleMenu.isNotEmpty() || viewModel.uiOptions.subtitleSearchEnabled
    val activeSegment = viewModel.activeSegment
    // A live stream has nowhere to skip to.
    val canSkip = !viewModel.isLive

    fun isAvailable(control: TvControl): Boolean = when (control) {
        TvControl.BACK -> true
        TvControl.ZOOM -> viewModel.capabilities.zoom
        TvControl.PREV_EPISODE -> showPrevious
        TvControl.NEXT_EPISODE -> showNext
        TvControl.SYNCPLAY_QUEUE -> viewModel.syncPlayActive
        TvControl.SPEED -> viewModel.canChangeSpeed
        TvControl.PREV_CHAPTER, TvControl.NEXT_CHAPTER, TvControl.CHAPTERS -> hasChapters
        TvControl.EPISODES -> hasEpisodes
        TvControl.QUALITY -> hasQuality
        TvControl.AUDIO -> hasAudio
        TvControl.SUBTITLES -> hasSubtitles
        TvControl.SKIP_SEGMENT -> activeSegment != null
        TvControl.SKIP_BACK, TvControl.SKIP_FORWARD -> canSkip
        TvControl.MUTE, TvControl.PLAY_PAUSE, TvControl.MORE -> true
    }

    val defaultFocusTarget = if (lastFocused != null && isAvailable(lastFocused)) {
        lastFocused
    } else {
        TvControl.PLAY_PAUSE
    }

    // Fires on mount (tick 0) and again whenever the view model asks for a
    // focus restore — e.g. after a focused overlay/button unmounted and left
    // the Compose tree without any focused node.
    LaunchedEffect(viewModel.tvControlsFocusRestoreTick) {
        delay(40L)
        runCatching {
            focusRequesters[defaultFocusTarget]?.requestFocus()
        }
    }

    // The skip button can vanish while focused (clicked, or the segment
    // expired under the user) — put focus back on a control that exists.
    LaunchedEffect(activeSegment) {
        if (activeSegment == null && lastFocused == TvControl.SKIP_SEGMENT) {
            viewModel.restoreTvControlsFocus()
        }
    }

    // Previous and Next follow the group's queue, the queue button and the
    // speed button follow membership, the skips follow the stream (a channel
    // loaded over a film). One of them unmounting under the focus (Next
    // pressed on the second to last item) leaves the remote dead.
    LaunchedEffect(showPrevious, showNext, viewModel.syncPlayActive, canSkip) {
        if (viewModel.controlsVisible && lastFocused != null && !isAvailable(lastFocused)) {
            viewModel.restoreTvControlsFocus()
        }
    }

    // The same channel also swaps the bar below for the LIVE badge. The bar can
    // hold the focus, which lastFocused does not follow, and Compose drops it
    // with the bar: the next key went nowhere. Only on the change, not on mount.
    val isLive = viewModel.isLive
    var wasLive by remember { mutableStateOf(isLive) }
    LaunchedEffect(isLive) {
        if (isLive && !wasLive && viewModel.controlsVisible) {
            viewModel.restoreTvControlsFocus()
        }
        wasLive = isLive
    }

    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        TvPillGroup {
            if (showPrevious) {
                TvPillIconButton(
                    control = TvControl.PREV_EPISODE,
                    icon = Icons.Filled.SkipPrevious,
                    contentDescription = if (viewModel.syncPlayActive) viewModel.syncStr("previous", "Previous") else "Previous Episode",
                    focusRequester = focusRequesters.getValue(TvControl.PREV_EPISODE),
                    onFocused = onControlFocused,
                    onClick = { viewModel.playPreviousEpisode() }
                )
            }

            if (canSkip) {
                TvPillIconButton(
                    control = TvControl.SKIP_BACK,
                    focusRequester = focusRequesters.getValue(TvControl.SKIP_BACK),
                    onFocused = onControlFocused,
                    onClick = { viewModel.seekBy(-viewModel.uiOptions.seekBackwardSec) }
                ) {
                    SeekIcon(
                        forward = false,
                        seconds = viewModel.uiOptions.seekBackwardSec,
                        tint = LocalContentColor.current,
                        contentDescription = "Skip Back",
                        modifier = Modifier.size(TvMetrics.ICON_SIZE)
                    )
                }
            }

            if (hasChapters) {
                TvPillIconButton(
                    control = TvControl.PREV_CHAPTER,
                    icon = Icons.Filled.FastRewind,
                    contentDescription = "Previous Chapter",
                    focusRequester = focusRequesters.getValue(TvControl.PREV_CHAPTER),
                    onFocused = onControlFocused,
                    onClick = { viewModel.goToPreviousChapter() }
                )
            }

            TvPillIconButton(
                control = TvControl.PLAY_PAUSE,
                icon = if (viewModel.isPlaying) Icons.Filled.Pause else Icons.Filled.PlayArrow,
                contentDescription = if (viewModel.isPlaying) viewModel.syncStr("pause", "Pause") else viewModel.syncStr("play", "Play"),
                focusRequester = focusRequesters.getValue(TvControl.PLAY_PAUSE),
                onFocused = onControlFocused,
                onClick = { viewModel.togglePlayPause() }
            )

            if (hasChapters) {
                TvPillIconButton(
                    control = TvControl.NEXT_CHAPTER,
                    icon = Icons.Filled.FastForward,
                    contentDescription = "Next Chapter",
                    focusRequester = focusRequesters.getValue(TvControl.NEXT_CHAPTER),
                    onFocused = onControlFocused,
                    onClick = { viewModel.goToNextChapter() }
                )
            }

            if (canSkip) {
                TvPillIconButton(
                    control = TvControl.SKIP_FORWARD,
                    focusRequester = focusRequesters.getValue(TvControl.SKIP_FORWARD),
                    onFocused = onControlFocused,
                    onClick = { viewModel.seekBy(viewModel.uiOptions.seekForwardSec) }
                ) {
                    SeekIcon(
                        forward = true,
                        seconds = viewModel.uiOptions.seekForwardSec,
                        tint = LocalContentColor.current,
                        contentDescription = "Skip Forward",
                        modifier = Modifier.size(TvMetrics.ICON_SIZE)
                    )
                }
            }

            if (showNext) {
                TvPillIconButton(
                    control = TvControl.NEXT_EPISODE,
                    icon = Icons.Filled.SkipNext,
                    contentDescription = if (viewModel.syncPlayActive) viewModel.syncStr("next", "Next") else "Next Episode",
                    focusRequester = focusRequesters.getValue(TvControl.NEXT_EPISODE),
                    onFocused = onControlFocused,
                    onClick = { viewModel.playNextEpisode() }
                )
            }

            TvPillIconButton(
                control = TvControl.MUTE,
                icon = if (viewModel.isMuted) Icons.Filled.VolumeOff else Icons.Filled.VolumeUp,
                contentDescription = if (viewModel.isMuted) "Unmute" else "Mute",
                focusRequester = focusRequesters.getValue(TvControl.MUTE),
                onFocused = onControlFocused,
                active = viewModel.isMuted,
                onClick = { viewModel.toggleMute() }
            )
        }

        if (activeSegment != null) {
            val segmentLabel = viewModel.skipLabel(activeSegment.type)
            Button(
                onClick = { viewModel.skipActiveSegment() },
                modifier = Modifier
                    .focusRequester(focusRequesters.getValue(TvControl.SKIP_SEGMENT))
                    .onFocusChanged {
                        if (it.isFocused) {
                            onControlFocused(TvControl.SKIP_SEGMENT)
                            viewModel.scheduleAutoHide()
                        }
                    },
                colors = ButtonDefaults.colors(
                    containerColor = TvPalette.SurfaceGlass,
                    focusedContainerColor = TvPalette.FocusFill,
                    contentColor = TvPalette.OnSurface,
                    focusedContentColor = TvPalette.OnFocus
                ),
                border = ButtonDefaults.border(
                    border = Border(
                        border = BorderStroke(1.dp, TvPalette.Hairline)
                    )
                )
            ) {
                Text(
                    text = segmentLabel,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold
                )
            }
        }

        Spacer(modifier = Modifier.weight(1f))

        val hasBottomRightControls =
            viewModel.syncPlayActive || hasEpisodes || hasChapters || hasAudio || hasSubtitles || viewModel.canChangeSpeed
        if (hasBottomRightControls) {
            TvPillGroup {
                if (viewModel.syncPlayActive) {
                    TvPillIconButton(
                        control = TvControl.SYNCPLAY_QUEUE,
                        icon = Icons.Filled.FormatListBulleted,
                        contentDescription = viewModel.syncStr("queue", "Queue"),
                        focusRequester = focusRequesters.getValue(TvControl.SYNCPLAY_QUEUE),
                        onFocused = onControlFocused,
                        onClick = { viewModel.openSyncPlayQueue() }
                    )
                }
                if (hasEpisodes) {
                    TvPillIconButton(
                        control = TvControl.EPISODES,
                        icon = Icons.Filled.FormatListBulleted,
                        contentDescription = "Episodes",
                        focusRequester = focusRequesters.getValue(TvControl.EPISODES),
                        onFocused = onControlFocused,
                        onClick = {
                            viewModel.resetEpisodeSeasonSelection()
                            viewModel.showEpisodeList = true
                        }
                    )
                }

                if (hasChapters) {
                    TvPillIconButton(
                        control = TvControl.CHAPTERS,
                        icon = Icons.Filled.Bookmarks,
                        contentDescription = "Chapters",
                        focusRequester = focusRequesters.getValue(TvControl.CHAPTERS),
                        onFocused = onControlFocused,
                        onClick = { viewModel.openTvMenu(TvMenuScreen.CHAPTERS) }
                    )
                }

                if (hasAudio) {
                    TvPillIconButton(
                        control = TvControl.AUDIO,
                        icon = Icons.Filled.MusicNote,
                        contentDescription = "Audio",
                        focusRequester = focusRequesters.getValue(TvControl.AUDIO),
                        onFocused = onControlFocused,
                        onClick = { viewModel.openTvMenu(TvMenuScreen.AUDIO_ROOT) }
                    )
                }

                if (hasSubtitles) {
                    TvPillIconButton(
                        control = TvControl.SUBTITLES,
                        icon = Icons.Filled.ClosedCaption,
                        contentDescription = "Subtitles",
                        focusRequester = focusRequesters.getValue(TvControl.SUBTITLES),
                        onFocused = onControlFocused,
                        onClick = { viewModel.openTvMenu(TvMenuScreen.SUBTITLES_ROOT) }
                    )
                }

                if (viewModel.canChangeSpeed) {
                    TvPillIconButton(
                        control = TvControl.SPEED,
                        icon = Icons.Filled.Timer,
                        contentDescription = "Speed",
                        focusRequester = focusRequesters.getValue(TvControl.SPEED),
                        onFocused = onControlFocused,
                        active = kotlin.math.abs(viewModel.speed - 1.0) >= 0.01,
                        onClick = { viewModel.openTvMenu(TvMenuScreen.SPEED) }
                    )
                }
            }
        }
    }
}

@Composable
internal fun TvPillGroup(
    modifier: Modifier = Modifier,
    content: @Composable RowScope.() -> Unit
) {
    Row(
        modifier = modifier
            .clip(RoundedCornerShape(999.dp))
            .background(TvPalette.SurfaceGlass)
            .border(1.dp, TvPalette.Hairline, RoundedCornerShape(999.dp))
            .padding(horizontal = 5.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        content = content
    )
}

@Composable
internal fun TvPillIconButton(
    control: TvControl,
    icon: ImageVector,
    contentDescription: String,
    focusRequester: FocusRequester,
    onFocused: (TvControl) -> Unit,
    onClick: () -> Unit,
    active: Boolean = false,
    modifier: Modifier = Modifier
) {
    TvPillIconButton(control, focusRequester, onFocused, onClick, active, modifier) {
        Icon(
            imageVector = icon,
            contentDescription = contentDescription,
            modifier = Modifier.size(TvMetrics.ICON_SIZE)
        )
    }
}

@Composable
internal fun TvPillIconButton(
    control: TvControl,
    focusRequester: FocusRequester,
    onFocused: (TvControl) -> Unit,
    onClick: () -> Unit,
    active: Boolean = false,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit
) {
    IconButton(
        onClick = onClick,
        modifier = modifier
            .size(TvMetrics.PILL_BUTTON_SIZE)
            .focusRequester(focusRequester)
            .onFocusChanged {
                if (it.isFocused) {
                    onFocused(control)
                }
            },
        colors = IconButtonDefaults.colors(
            containerColor = if (active) TvPalette.RowSelected else Color.Transparent,
            focusedContainerColor = TvPalette.FocusFill,
            contentColor = TvPalette.OnSurface,
            focusedContentColor = TvPalette.OnFocus
        )
    ) {
        content()
    }
}

@Composable
internal fun TvIconButton(
    control: TvControl,
    icon: ImageVector,
    contentDescription: String,
    focusRequester: FocusRequester,
    onFocused: (TvControl) -> Unit,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    TvIconButton(control, focusRequester, onFocused, onClick, modifier) {
        Icon(
            imageVector = icon,
            contentDescription = contentDescription,
            modifier = Modifier.size(TvMetrics.ICON_SIZE)
        )
    }
}

/** The round control with any glyph; the content reads its focus colour from LocalContentColor. */
@Composable
internal fun TvIconButton(
    control: TvControl,
    focusRequester: FocusRequester,
    onFocused: (TvControl) -> Unit,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit
) {
    var isFocused by remember { mutableStateOf(false) }
    IconButton(
        onClick = onClick,
        modifier = modifier
            .size(TvMetrics.CONTROL_SIZE)
            .focusRequester(focusRequester)
            .onFocusChanged {
                isFocused = it.isFocused
                if (it.isFocused) {
                    onFocused(control)
                }
            }
            // Hairline only while unfocused; the focused fill is solid white.
            .then(
                if (isFocused) Modifier
                else Modifier.border(1.dp, TvPalette.Hairline, CircleShape)
            ),
        colors = IconButtonDefaults.colors(
            containerColor = TvPalette.SurfaceGlass,
            focusedContainerColor = TvPalette.FocusFill,
            contentColor = TvPalette.OnSurface,
            focusedContentColor = TvPalette.OnFocus
        )
    ) {
        content()
    }
}
