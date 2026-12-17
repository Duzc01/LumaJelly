package expo.modules.mpvplayer.nativeplayer.ui

import android.graphics.Rect
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AspectRatio
import androidx.compose.material.icons.filled.Bedtime
import androidx.compose.material.icons.filled.Bookmarks
import androidx.compose.material.icons.filled.Cast
import androidx.compose.material.icons.filled.CastConnected
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.FormatListBulleted
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.PictureInPicture
import androidx.compose.material.icons.filled.RotateRight
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.SkipPrevious
import androidx.compose.material.icons.filled.Speed
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.VolumeUp
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import expo.modules.mpvplayer.cast.target.TargetPhase
import expo.modules.mpvplayer.nativeplayer.PlayerConstants
import expo.modules.mpvplayer.nativeplayer.PlayerViewModel

// The chrome's menus, apart from the bar that shows them: the local top bar and the remote screen's rows open
// the same ones. Each takes the content of its button, called with what opens the menu; the menu reads the
// capabilities as it did in the bar. Twin: PlayerMenus.swift.

/** Playback speed presets. */
@Composable
fun SpeedMenu(
    viewModel: PlayerViewModel,
    button: @Composable (open: () -> Unit) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    Box {
        button {
            expanded = true
            viewModel.menuInteractionStarted()
        }
        HillsDropdownMenu(
            expanded = expanded,
            onDismissRequest = {
                expanded = false
                viewModel.scheduleAutoHide()
            }
        ) {
            PopoverSectionHeader(viewModel.strings.get("speed", "Speed"))
            PlayerConstants.SPEED_PRESETS.forEach { opt ->
                DropdownMenuItem(
                    text = {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(speedLabel(opt), color = PlayerTextPrimary, modifier = Modifier.weight(1f))
                            if (kotlin.math.abs(viewModel.speed - opt) < 0.01) {
                                Spacer(modifier = Modifier.width(8.dp))
                                ChosenCheck()
                            }
                        }
                    },
                    onClick = {
                        viewModel.setSpeed(opt)
                        expanded = false
                    }
                )
            }
        }
    }
}

/** Quality picker popover (quality options only). */
@Composable
fun QualityMenu(
    viewModel: PlayerViewModel,
    button: @Composable (open: () -> Unit) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    Box {
        button {
            expanded = true
            viewModel.menuInteractionStarted()
        }
        HillsDropdownMenu(
            expanded = expanded,
            onDismissRequest = {
                expanded = false
                viewModel.scheduleAutoHide()
            }
        ) {
            PopoverSectionHeader(viewModel.strings.get("quality", "Quality"))
            viewModel.qualityMenu.forEach { q ->
                DropdownMenuItem(
                    text = {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(q.label, color = PlayerTextPrimary, modifier = Modifier.weight(1f))
                            if (q.selected) {
                                Spacer(modifier = Modifier.width(8.dp))
                                ChosenCheck()
                            }
                        }
                    },
                    onClick = {
                        viewModel.selectQuality(q)
                        expanded = false
                    }
                )
            }
        }
    }
}

private enum class AudioMenuPage { Root, Sync, VolumeBoost }

/** Audio tracks, then mpv's audio sync, volume boost, dialogue boost and mono downmix. */
@Composable
fun AudioMenu(
    viewModel: PlayerViewModel,
    /** False while the remote screen's track menus are inactive: an open menu closes. */
    enabled: Boolean = true,
    button: @Composable (open: () -> Unit) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    var page by remember { mutableStateOf(AudioMenuPage.Root) }
    LaunchedEffect(enabled) {
        if (!enabled) {
            expanded = false
            page = AudioMenuPage.Root
        }
    }
    Box {
        button {
            page = AudioMenuPage.Root
            expanded = true
            viewModel.menuInteractionStarted()
        }
        HillsDropdownMenu(
            expanded = expanded && enabled,
            onDismissRequest = {
                expanded = false
                page = AudioMenuPage.Root
                viewModel.scheduleAutoHide()
            }
        ) {
            when (page) {
                AudioMenuPage.Root -> {
                    PopoverSectionHeader(viewModel.strings.get("audio", "Audio Tracks"))
                    viewModel.audioMenu.forEach { item ->
                        DropdownMenuItem(
                            text = {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    TrackRowLabel(item.label, item.detail, modifier = Modifier.weight(1f))
                                    if (item.selected) {
                                        Spacer(modifier = Modifier.width(8.dp))
                                        ChosenCheck()
                                    }
                                }
                            },
                            onClick = {
                                viewModel.selectAudio(item)
                                expanded = false
                            }
                        )
                    }
                    // The blocks below drive mpv-only engine calls (no-ops on Media3) — hidden for exo.
                    if (viewModel.isMpvEngine && viewModel.capabilities.decoderSettings) {
                        PopoverDivider()
                        PopoverSubmenuTrigger(
                            label = viewModel.strings.get("audioSync", "Audio Sync"),
                            value = syncOffsetLabel(viewModel.audioDelay),
                            onClick = { page = AudioMenuPage.Sync }
                        )
                        PopoverSubmenuTrigger(
                            label = viewModel.strings.get("volumeBoost", "Volume Boost"),
                            value = if (viewModel.volumeBoostPercent == 100) {
                                viewModel.strings.get("off", "Off")
                            } else {
                                "${viewModel.volumeBoostPercent}%"
                            },
                            icon = Icons.Default.VolumeUp,
                            onClick = { page = AudioMenuPage.VolumeBoost }
                        )
                        DropdownMenuItem(
                            text = {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        viewModel.strings.get("dialogueBoost", "Dialogue Boost"),
                                        color = PlayerTextPrimary,
                                        modifier = Modifier.weight(1f)
                                    )
                                    if (viewModel.dialogueBoostEnabled) {
                                        Spacer(modifier = Modifier.width(8.dp))
                                        ChosenCheck()
                                    }
                                }
                            },
                            onClick = {
                                viewModel.toggleDialogueBoost()
                                expanded = false
                            }
                        )
                        DropdownMenuItem(
                            text = {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        viewModel.strings.get("monoAudio", "Mono Audio"),
                                        color = PlayerTextPrimary,
                                        modifier = Modifier.weight(1f)
                                    )
                                    if (viewModel.monoAudioEnabled) {
                                        Spacer(modifier = Modifier.width(8.dp))
                                        ChosenCheck()
                                    }
                                }
                            },
                            onClick = {
                                viewModel.toggleMonoAudio()
                                expanded = false
                            }
                        )
                    }
                }
                AudioMenuPage.Sync -> {
                    PopoverSubmenuHeader(
                        title = viewModel.strings.get("audioSync", "Audio Sync"),
                        onBack = { page = AudioMenuPage.Root }
                    )
                    PlayerConstants.SYNC_OFFSET_PRESETS.forEach { offset ->
                        DropdownMenuItem(
                            text = {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(syncOffsetLabel(offset), color = PlayerTextPrimary, modifier = Modifier.weight(1f))
                                    if (kotlin.math.abs(viewModel.audioDelay - offset) < 0.01) {
                                        Spacer(modifier = Modifier.width(8.dp))
                                        ChosenCheck()
                                    }
                                }
                            },
                            onClick = {
                                viewModel.setAudioDelay(offset)
                                expanded = false
                                page = AudioMenuPage.Root
                            }
                        )
                    }
                }
                AudioMenuPage.VolumeBoost -> {
                    PopoverSubmenuHeader(
                        title = viewModel.strings.get("volumeBoost", "Volume Boost"),
                        onBack = { page = AudioMenuPage.Root }
                    )
                    PlayerConstants.VOLUME_BOOST_PRESETS.forEach { percent ->
                        DropdownMenuItem(
                            text = {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        if (percent == 100) viewModel.strings.get("off", "Off") else "$percent%",
                                        color = PlayerTextPrimary,
                                        modifier = Modifier.weight(1f)
                                    )
                                    if (viewModel.volumeBoostPercent == percent) {
                                        Spacer(modifier = Modifier.width(8.dp))
                                        ChosenCheck()
                                    }
                                }
                            },
                            onClick = {
                                viewModel.setVolumeBoost(percent)
                                expanded = false
                                page = AudioMenuPage.Root
                            }
                        )
                    }
                }
            }
        }
    }
}

private enum class SubtitleMenuPage { Root, Sync }

/** Subtitle tracks, then size, sync and the subtitle search. */
@Composable
fun SubtitleMenu(
    viewModel: PlayerViewModel,
    /** False while the remote screen's track menus are inactive: an open menu closes. */
    enabled: Boolean = true,
    button: @Composable (open: () -> Unit) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    var page by remember { mutableStateOf(SubtitleMenuPage.Root) }
    LaunchedEffect(enabled) {
        if (!enabled) {
            expanded = false
            page = SubtitleMenuPage.Root
        }
    }
    Box {
        button {
            page = SubtitleMenuPage.Root
            expanded = true
            viewModel.menuInteractionStarted()
        }
        HillsDropdownMenu(
            expanded = expanded && enabled,
            onDismissRequest = {
                expanded = false
                page = SubtitleMenuPage.Root
                viewModel.scheduleAutoHide()
            }
        ) {
            when (page) {
                SubtitleMenuPage.Root -> {
                    PopoverSectionHeader(viewModel.strings.get("subtitles", "Subtitles"))
                    viewModel.subtitleMenu.forEach { item ->
                        DropdownMenuItem(
                            text = {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    TrackRowLabel(item.label, item.detail, modifier = Modifier.weight(1f))
                                    if (item.selected) {
                                        Spacer(modifier = Modifier.width(8.dp))
                                        ChosenCheck()
                                    }
                                }
                            },
                            onClick = {
                                viewModel.selectSubtitle(item)
                                expanded = false
                            }
                        )
                    }
                    if (viewModel.capabilities.decoderSettings || viewModel.uiOptions.subtitleSearchEnabled) {
                        PopoverDivider()
                    }
                    if (!viewModel.subtitleScaleLocked && viewModel.capabilities.decoderSettings) {
                        DropdownMenuItem(
                            text = {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        viewModel.strings.get("subtitleSize", "Subtitle Size"),
                                        color = PlayerTextPrimary,
                                        modifier = Modifier.weight(1f)
                                    )
                                    Text(
                                        "${viewModel.subtitleScale}×",
                                        color = PlayerTextSecondary,
                                        fontSize = 12.sp
                                    )
                                }
                            },
                            onClick = {
                                expanded = false
                                viewModel.subtitleScaleOverlayActivity++
                                viewModel.showSubtitleScaleOverlay = true
                            }
                        )
                    }
                    if (viewModel.capabilities.decoderSettings) {
                        PopoverSubmenuTrigger(
                            label = viewModel.strings.get("subtitleSync", "Subtitle Sync"),
                            value = syncOffsetLabel(viewModel.subtitleDelay),
                            onClick = { page = SubtitleMenuPage.Sync }
                        )
                    }
                    if (viewModel.uiOptions.subtitleSearchEnabled) {
                        DropdownMenuItem(
                            text = {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(
                                        Icons.Default.Search,
                                        contentDescription = null,
                                        tint = PlayerTextPrimary,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(
                                        viewModel.strings.get("searchSubtitles", "Search Subtitles"),
                                        color = PlayerTextPrimary
                                    )
                                }
                            },
                            onClick = {
                                expanded = false
                                viewModel.openSubtitleSearch()
                            }
                        )
                    }
                }
                SubtitleMenuPage.Sync -> {
                    PopoverSubmenuHeader(
                        title = viewModel.strings.get("subtitleSync", "Subtitle Sync"),
                        onBack = { page = SubtitleMenuPage.Root }
                    )
                    PlayerConstants.SYNC_OFFSET_PRESETS.forEach { offset ->
                        DropdownMenuItem(
                            text = {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(syncOffsetLabel(offset), color = PlayerTextPrimary, modifier = Modifier.weight(1f))
                                    if (kotlin.math.abs(viewModel.subtitleDelay - offset) < 0.01) {
                                        Spacer(modifier = Modifier.width(8.dp))
                                        ChosenCheck()
                                    }
                                }
                            },
                            onClick = {
                                viewModel.setSubtitleDelay(offset)
                                expanded = false
                                page = SubtitleMenuPage.Root
                            }
                        )
                    }
                }
            }
        }
    }
}

private enum class MoreMenuPage { Root, Quality, Chapters, Speed, SleepTimer }

/** Secondary & restored player actions grouped in Hills-style nested submenus. */
@Composable
fun MoreMenu(
    viewModel: PlayerViewModel,
    compact: Boolean,
    castAnchor: Rect? = null,
    onPipClick: (() -> Unit)? = null,
    button: @Composable (open: () -> Unit) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    var page by remember { mutableStateOf(MoreMenuPage.Root) }
    val closeMenu = {
        expanded = false
        page = MoreMenuPage.Root
    }
    Box {
        button {
            page = MoreMenuPage.Root
            expanded = true
            viewModel.menuInteractionStarted()
        }
        HillsDropdownMenu(
            expanded = expanded,
            onDismissRequest = {
                closeMenu()
                viewModel.scheduleAutoHide()
            }
        ) {
            when (page) {
                MoreMenuPage.Root -> {
                    val currentIdx = viewModel.episodeList.indexOfFirst { it.isCurrent }
                    val canGoPrevious = if (viewModel.syncPlayActive) {
                        viewModel.syncPlay?.hasPrevious == true
                    } else {
                        currentIdx > 0
                    }
                    val canGoNext = if (viewModel.syncPlayActive) {
                        viewModel.syncPlay?.hasNext == true
                    } else {
                        viewModel.nextEpisode != null || (currentIdx >= 0 && currentIdx < viewModel.episodeList.size - 1)
                    }

                    if (viewModel.qualityMenu.isNotEmpty()) {
                        PopoverSubmenuTrigger(
                            label = viewModel.strings.get("quality", "Quality"),
                            value = viewModel.qualityMenu.firstOrNull { it.selected }?.label,
                            icon = Icons.Default.Tune,
                            onClick = { page = MoreMenuPage.Quality }
                        )
                    }
                    if (viewModel.canChangeSpeed && viewModel.capabilities.speed) {
                        PopoverSubmenuTrigger(
                            label = viewModel.strings.get("speed", "Speed"),
                            value = speedLabel(viewModel.speed),
                            icon = Icons.Default.Speed,
                            onClick = { page = MoreMenuPage.Speed }
                        )
                    }
                    if (viewModel.chapters.isNotEmpty()) {
                        PopoverSubmenuTrigger(
                            label = viewModel.strings.get("chapters", "Chapters"),
                            value = "${viewModel.chapters.size}",
                            icon = Icons.Default.Bookmarks,
                            onClick = { page = MoreMenuPage.Chapters }
                        )
                    }
                    if (!viewModel.syncPlayActive && viewModel.capabilities.sleepTimer) {
                        PopoverSubmenuTrigger(
                            label = viewModel.strings.get("sleepTimer", "Sleep Timer"),
                            value = viewModel.sleepTimerMinutes?.let { sleepTimerLabel(it) },
                            icon = Icons.Default.Bedtime,
                            onClick = { page = MoreMenuPage.SleepTimer }
                        )
                    }

                    val hasNavOrCast = (viewModel.capabilities.cast && !viewModel.syncPlayActive && castAnchor != null) ||
                        viewModel.syncPlayActive || viewModel.episodeList.isNotEmpty() || canGoPrevious || canGoNext
                    if (hasNavOrCast) PopoverDivider()

                    if (viewModel.capabilities.cast && !viewModel.syncPlayActive && castAnchor != null) {
                        val connected = viewModel.castPhase == TargetPhase.CONNECTED
                        DropdownMenuItem(
                            text = {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(
                                        imageVector = if (connected) Icons.Default.CastConnected else Icons.Default.Cast,
                                        contentDescription = null,
                                        tint = PlayerTextPrimary,
                                        modifier = Modifier.size(17.dp)
                                    )
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(viewModel.castButtonLabel, color = PlayerTextPrimary)
                                }
                            },
                            onClick = {
                                closeMenu()
                                viewModel.openOutputSheet(castAnchor)
                            }
                        )
                    }
                    if (viewModel.syncPlayActive) {
                        DropdownMenuItem(
                            text = {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Default.FormatListBulleted, contentDescription = null, tint = PlayerTextPrimary, modifier = Modifier.size(17.dp))
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(viewModel.syncStr("queue", "Queue"), color = PlayerTextPrimary)
                                }
                            },
                            onClick = {
                                closeMenu()
                                viewModel.openSyncPlayQueue()
                            }
                        )
                    } else if (viewModel.episodeList.isNotEmpty()) {
                        DropdownMenuItem(
                            text = {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Default.FormatListBulleted, contentDescription = null, tint = PlayerTextPrimary, modifier = Modifier.size(17.dp))
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(viewModel.strings.get("episodes", "Episodes"), color = PlayerTextPrimary)
                                }
                            },
                            onClick = {
                                closeMenu()
                                viewModel.showEpisodeList = true
                                viewModel.scheduleAutoHide()
                            }
                        )
                    }
                    if (canGoPrevious) {
                        DropdownMenuItem(
                            text = {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Default.SkipPrevious, contentDescription = null, tint = PlayerTextPrimary, modifier = Modifier.size(17.dp))
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(viewModel.strings.get("previousEpisode", "Previous"), color = PlayerTextPrimary)
                                }
                            },
                            onClick = {
                                closeMenu()
                                viewModel.playPreviousEpisode()
                            }
                        )
                    }
                    if (canGoNext) {
                        DropdownMenuItem(
                            text = {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Default.SkipNext, contentDescription = null, tint = PlayerTextPrimary, modifier = Modifier.size(17.dp))
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(viewModel.strings.get("nextEpisode", "Next"), color = PlayerTextPrimary)
                                }
                            },
                            onClick = {
                                closeMenu()
                                viewModel.playNextEpisode()
                            }
                        )
                    }

                    val hasDisplayControls = viewModel.capabilities.zoom || onPipClick != null ||
                        viewModel.capabilities.rotate || viewModel.capabilities.lockControls
                    if (hasDisplayControls) PopoverDivider()

                    if (viewModel.capabilities.zoom) {
                        DropdownMenuItem(
                            text = {
                                Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Default.AspectRatio, contentDescription = null, tint = PlayerTextPrimary, modifier = Modifier.size(17.dp))
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(viewModel.strings.get("zoomToFill", "Zoom to Fill"), color = PlayerTextPrimary, modifier = Modifier.weight(1f))
                                    if (viewModel.isZoomedToFill) {
                                        Spacer(modifier = Modifier.width(8.dp))
                                        ChosenCheck()
                                    }
                                }
                            },
                            onClick = {
                                viewModel.toggleZoomToFill()
                                closeMenu()
                            }
                        )
                    }
                    if (onPipClick != null) {
                        DropdownMenuItem(
                            text = {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Default.PictureInPicture, contentDescription = null, tint = PlayerTextPrimary, modifier = Modifier.size(17.dp))
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(viewModel.str("pictureInPicture", "Picture in picture"), color = PlayerTextPrimary)
                                }
                            },
                            onClick = {
                                closeMenu()
                                onPipClick()
                            }
                        )
                    }
                    if (viewModel.capabilities.rotate) {
                        DropdownMenuItem(
                            text = {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Default.RotateRight, contentDescription = null, tint = PlayerTextPrimary, modifier = Modifier.size(17.dp))
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(viewModel.strings.get("rotate", "Rotate"), color = PlayerTextPrimary)
                                }
                            },
                            onClick = {
                                viewModel.requestRotate()
                                closeMenu()
                            }
                        )
                    }
                    if (viewModel.capabilities.lockControls) {
                        DropdownMenuItem(
                            text = {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Default.Lock, contentDescription = null, tint = PlayerTextPrimary, modifier = Modifier.size(17.dp))
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(viewModel.strings.get("lockControls", "Lock Controls"), color = PlayerTextPrimary)
                                }
                            },
                            onClick = {
                                viewModel.lockControls()
                                closeMenu()
                            }
                        )
                    }
                    if (viewModel.capabilities.technicalInfo) {
                        PopoverDivider()
                        DropdownMenuItem(
                            text = {
                                Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Default.Info, contentDescription = null, tint = PlayerTextPrimary, modifier = Modifier.size(17.dp))
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(viewModel.strings.get("technicalInfo", "Technical Info"), color = PlayerTextPrimary, modifier = Modifier.weight(1f))
                                    if (viewModel.showTechnicalInfo) {
                                        Spacer(modifier = Modifier.width(8.dp))
                                        ChosenCheck()
                                    }
                                }
                            },
                            onClick = {
                                viewModel.showTechnicalInfo = !viewModel.showTechnicalInfo
                                closeMenu()
                            }
                        )
                    }
                }
                MoreMenuPage.Quality -> {
                    PopoverSubmenuHeader(
                        title = viewModel.strings.get("quality", "Quality"),
                        onBack = { page = MoreMenuPage.Root }
                    )
                    viewModel.qualityMenu.forEach { q ->
                        DropdownMenuItem(
                            text = {
                                Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                    Text(q.label, color = PlayerTextPrimary, modifier = Modifier.weight(1f))
                                    if (q.selected) {
                                        Spacer(modifier = Modifier.width(8.dp))
                                        ChosenCheck()
                                    }
                                }
                            },
                            onClick = {
                                viewModel.selectQuality(q)
                                closeMenu()
                            }
                        )
                    }
                }
                MoreMenuPage.Chapters -> {
                    PopoverSubmenuHeader(
                        title = viewModel.strings.get("chapters", "Chapters"),
                        onBack = { page = MoreMenuPage.Root }
                    )
                    viewModel.chapters.forEachIndexed { i, ch ->
                        DropdownMenuItem(
                            text = {
                                Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                    Text(
                                        ch.name ?: "${i + 1}",
                                        color = PlayerTextPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f)
                                    )
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(formatTimeSec(ch.startSec), color = PlayerTextSecondary, fontSize = 12.sp)
                                }
                            },
                            onClick = {
                                viewModel.seekTo(ch.startSec)
                                closeMenu()
                            }
                        )
                    }
                }
                MoreMenuPage.Speed -> {
                    PopoverSubmenuHeader(
                        title = viewModel.strings.get("speed", "Speed"),
                        onBack = { page = MoreMenuPage.Root }
                    )
                    PlayerConstants.SPEED_PRESETS.forEach { opt ->
                        DropdownMenuItem(
                            text = {
                                Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                    Text(speedLabel(opt), color = PlayerTextPrimary, modifier = Modifier.weight(1f))
                                    if (kotlin.math.abs(viewModel.speed - opt) < 0.01) {
                                        Spacer(modifier = Modifier.width(8.dp))
                                        ChosenCheck()
                                    }
                                }
                            },
                            onClick = {
                                viewModel.setSpeed(opt)
                                closeMenu()
                            }
                        )
                    }
                }
                MoreMenuPage.SleepTimer -> {
                    PopoverSubmenuHeader(
                        title = viewModel.strings.get("sleepTimer", "Sleep Timer"),
                        onBack = { page = MoreMenuPage.Root }
                    )
                    if (viewModel.sleepTimerMinutes != null) {
                        DropdownMenuItem(
                            text = { Text(viewModel.strings.get("sleepTimerOff", "Turn Off"), color = PlayerDangerTint) },
                            onClick = {
                                viewModel.cancelSleepTimer()
                                closeMenu()
                            }
                        )
                    }
                    PlayerConstants.SLEEP_TIMER_PRESET_MINUTES.forEach { mins ->
                        DropdownMenuItem(
                            text = {
                                Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                    Text(sleepTimerLabel(mins), color = PlayerTextPrimary, modifier = Modifier.weight(1f))
                                    if (viewModel.sleepTimerMinutes == mins) {
                                        Spacer(modifier = Modifier.width(8.dp))
                                        ChosenCheck()
                                    }
                                }
                            },
                            onClick = {
                                viewModel.setSleepTimer(mins)
                                closeMenu()
                            }
                        )
                    }
                }
            }
        }
    }
}

/** The quality choices, as a section of a menu; [onPicked] closes that menu. */
@Composable
fun ColumnScope.QualityMenuItems(viewModel: PlayerViewModel, onPicked: () -> Unit) {
    if (viewModel.qualityMenu.isNotEmpty()) {
        PopoverSectionHeader(viewModel.strings.get("quality", "Quality"))
        viewModel.qualityMenu.forEach { q ->
            DropdownMenuItem(
                text = {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(q.label, color = PlayerTextPrimary, modifier = Modifier.weight(1f))
                        if (q.selected) {
                            Spacer(modifier = Modifier.width(8.dp))
                            ChosenCheck()
                        }
                    }
                },
                onClick = {
                    viewModel.selectQuality(q)
                    onPicked()
                }
            )
        }
        PopoverDivider()
    }
}

/** The chapters, each seeking to its start, as a section of a menu; [onPicked] closes that menu. */
@Composable
fun ColumnScope.ChapterMenuItems(viewModel: PlayerViewModel, onPicked: () -> Unit) {
    if (viewModel.chapters.isNotEmpty()) {
        PopoverSectionHeader(viewModel.strings.get("chapters", "Chapters"))
        viewModel.chapters.forEachIndexed { i, ch ->
            DropdownMenuItem(
                text = {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            ch.name ?: "${i + 1}",
                            color = PlayerTextPrimary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            formatTimeSec(ch.startSec),
                            color = PlayerTextSecondary,
                            fontSize = 12.sp
                        )
                    }
                },
                onClick = {
                    viewModel.seekTo(ch.startSec)
                    onPicked()
                }
            )
        }
        PopoverDivider()
    }
}

/** The check beside the chosen entry, in the screen's active color when it provides one. */
@Composable
private fun ChosenCheck() {
    Icon(
        Icons.Default.Check,
        contentDescription = null,
        modifier = Modifier.size(16.dp),
        tint = LocalPlayerActiveColor.current ?: LocalContentColor.current,
    )
}

/** A track's label, with its format and flags on a second line when JS gave some. */
@Composable
private fun TrackRowLabel(label: String, detail: String?, modifier: Modifier = Modifier) {
    Column(modifier = modifier) {
        Text(label, color = PlayerTextPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
        TrackRowText.detailLine(detail)?.let {
            Text(it, fontSize = 11.5.sp, color = PlayerTextSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}
