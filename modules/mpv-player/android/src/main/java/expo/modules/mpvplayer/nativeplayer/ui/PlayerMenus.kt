package expo.modules.mpvplayer.nativeplayer.ui

import android.graphics.Rect
import androidx.compose.foundation.layout.Box
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.FormatListBulleted
import androidx.compose.material.icons.automirrored.outlined.VolumeUp
import androidx.compose.material.icons.filled.Tv
import androidx.compose.material.icons.outlined.Bedtime
import androidx.compose.material.icons.outlined.Bookmarks
import androidx.compose.material.icons.outlined.FormatSize
import androidx.compose.material.icons.outlined.Hearing
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.PictureInPicture
import androidx.compose.material.icons.outlined.RecordVoiceOver
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.SkipNext
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material.icons.outlined.Tv
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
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
            compact = true,
            placement = PopoverPlacement.BottomEnd,
            title = viewModel.strings.get("speed", "Speed"),
            onDismissRequest = {
                expanded = false
                viewModel.scheduleAutoHide()
            }
        ) {
            PlayerConstants.SPEED_PRESETS.forEach { opt ->
                PopoverActionRow(
                    label = speedLabel(opt),
                    selected = kotlin.math.abs(viewModel.speed - opt) < 0.01,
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
            placement = PopoverPlacement.BottomEnd,
            title = viewModel.strings.get("quality", "Quality"),
            onDismissRequest = {
                expanded = false
                viewModel.scheduleAutoHide()
            }
        ) {
            viewModel.qualityMenu.forEach { q ->
                PopoverActionRow(
                    label = q.label,
                    selected = q.selected,
                    enabled = !q.selected,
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
    placement: PopoverPlacement = PopoverPlacement.BottomEnd,
    button: @Composable (open: () -> Unit) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    var page by remember { mutableStateOf(AudioMenuPage.Root) }
    val title = when (page) {
        AudioMenuPage.Root -> viewModel.strings.get("audio", "Audio")
        AudioMenuPage.Sync -> viewModel.strings.get("audioSync", "Audio Sync")
        AudioMenuPage.VolumeBoost -> viewModel.strings.get("volumeBoost", "Volume Boost")
    }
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
            placement = placement,
            title = title,
            onBack = if (page == AudioMenuPage.Root) null else ({ page = AudioMenuPage.Root }),
            onDismissRequest = {
                expanded = false
                page = AudioMenuPage.Root
                viewModel.scheduleAutoHide()
            }
        ) {
            when (page) {
                AudioMenuPage.Root -> {
                    viewModel.audioMenu.forEach { item ->
                        PopoverActionRow(
                            label = item.label,
                            subtitle = TrackRowText.detailLine(item.detail),
                            selected = item.selected,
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
                            icon = Icons.Outlined.Schedule,
                            onClick = { page = AudioMenuPage.Sync }
                        )
                        PopoverSubmenuTrigger(
                            label = viewModel.strings.get("volumeBoost", "Volume Boost"),
                            value = if (viewModel.volumeBoostPercent == 100) {
                                viewModel.strings.get("off", "Off")
                            } else {
                                "${viewModel.volumeBoostPercent}%"
                            },
                            icon = Icons.AutoMirrored.Outlined.VolumeUp,
                            onClick = { page = AudioMenuPage.VolumeBoost }
                        )
                        PopoverActionRow(
                            label = viewModel.strings.get("dialogueBoost", "Dialogue Boost"),
                            icon = Icons.Outlined.RecordVoiceOver,
                            selected = viewModel.dialogueBoostEnabled,
                            onClick = {
                                viewModel.toggleDialogueBoost()
                                expanded = false
                            }
                        )
                        PopoverActionRow(
                            label = viewModel.strings.get("monoAudio", "Mono Audio"),
                            icon = Icons.Outlined.Hearing,
                            selected = viewModel.monoAudioEnabled,
                            onClick = {
                                viewModel.toggleMonoAudio()
                                expanded = false
                            }
                        )
                    }
                }
                AudioMenuPage.Sync -> {
                    PlayerConstants.SYNC_OFFSET_PRESETS.forEach { offset ->
                        PopoverActionRow(
                            label = syncOffsetLabel(offset),
                            selected = kotlin.math.abs(viewModel.audioDelay - offset) < 0.01,
                            onClick = {
                                viewModel.setAudioDelay(offset)
                                expanded = false
                                page = AudioMenuPage.Root
                            }
                        )
                    }
                }
                AudioMenuPage.VolumeBoost -> {
                    PlayerConstants.VOLUME_BOOST_PRESETS.forEach { percent ->
                        PopoverActionRow(
                            label = if (percent == 100) viewModel.strings.get("off", "Off") else "$percent%",
                            selected = viewModel.volumeBoostPercent == percent,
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
    placement: PopoverPlacement = PopoverPlacement.BottomEnd,
    button: @Composable (open: () -> Unit) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    var page by remember { mutableStateOf(SubtitleMenuPage.Root) }
    val title = when (page) {
        SubtitleMenuPage.Root -> viewModel.strings.get("subtitles", "Subtitles")
        SubtitleMenuPage.Sync -> viewModel.strings.get("subtitleSync", "Subtitle Sync")
    }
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
            placement = placement,
            title = title,
            onBack = if (page == SubtitleMenuPage.Root) null else ({ page = SubtitleMenuPage.Root }),
            onDismissRequest = {
                expanded = false
                page = SubtitleMenuPage.Root
                viewModel.scheduleAutoHide()
            }
        ) {
            when (page) {
                SubtitleMenuPage.Root -> {
                    viewModel.subtitleMenu.forEach { item ->
                        PopoverActionRow(
                            label = item.label,
                            subtitle = TrackRowText.detailLine(item.detail),
                            selected = item.selected,
                            onClick = {
                                viewModel.selectSubtitle(item)
                                expanded = false
                            }
                        )
                    }
                    if (
                        viewModel.subtitleMenu.isNotEmpty() &&
                        (viewModel.capabilities.decoderSettings || viewModel.uiOptions.subtitleSearchEnabled)
                    ) {
                        PopoverDivider()
                    }
                    if (viewModel.capabilities.decoderSettings) {
                        PopoverActionRow(
                            label = viewModel.strings.get("subtitleSize", "Subtitle Size"),
                            value = String.format(java.util.Locale.US, "%.1f×", viewModel.subtitleScale),
                            icon = Icons.Outlined.FormatSize,
                            enabled = !viewModel.subtitleScaleLocked,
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
                            icon = Icons.Outlined.Schedule,
                            onClick = { page = SubtitleMenuPage.Sync }
                        )
                    }
                    if (viewModel.uiOptions.subtitleSearchEnabled) {
                        PopoverActionRow(
                            label = viewModel.strings.get("searchSubtitles", "Search Subtitles"),
                            icon = Icons.Outlined.Search,
                            onClick = {
                                expanded = false
                                viewModel.openSubtitleSearch()
                            }
                        )
                    }
                }
                SubtitleMenuPage.Sync -> {
                    PlayerConstants.SYNC_OFFSET_PRESETS.forEach { offset ->
                        PopoverActionRow(
                            label = syncOffsetLabel(offset),
                            selected = kotlin.math.abs(viewModel.subtitleDelay - offset) < 0.01,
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

private enum class MoreMenuPage { Root, Quality, Chapters, SleepTimer }

/**
 * Secondary player actions that are not already exposed as standalone pills on the local chrome.
 * [includeBarDuplicates] stays true for RemoteMoreButton where Quality/Chapters are not shown outside.
 */
@Composable
fun MoreMenu(
    viewModel: PlayerViewModel,
    compact: Boolean,
    castAnchor: Rect? = null,
    onPipClick: (() -> Unit)? = null,
    includeBarDuplicates: Boolean = false,
    placement: PopoverPlacement = PopoverPlacement.BottomEnd,
    button: @Composable (open: () -> Unit) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    var page by remember { mutableStateOf(MoreMenuPage.Root) }
    val title = when (page) {
        MoreMenuPage.Root -> viewModel.str("playbackOptions", "Playback options")
        MoreMenuPage.Quality -> viewModel.strings.get("quality", "Quality")
        MoreMenuPage.Chapters -> viewModel.strings.get("chapters", "Chapters")
        MoreMenuPage.SleepTimer -> viewModel.strings.get("sleepTimer", "Sleep Timer")
    }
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
            placement = placement,
            title = title,
            onBack = if (page == MoreMenuPage.Root) null else ({ page = MoreMenuPage.Root }),
            onDismissRequest = {
                closeMenu()
                viewModel.scheduleAutoHide()
            }
        ) {
            when (page) {
                MoreMenuPage.Root -> {
                    var hasPreviousSection = false

                    if (includeBarDuplicates && viewModel.qualityMenu.isNotEmpty()) {
                        PopoverSubmenuTrigger(
                            label = viewModel.strings.get("quality", "Quality"),
                            value = viewModel.qualityMenu.firstOrNull { it.selected }?.label,
                            icon = Icons.Outlined.Tune,
                            onClick = { page = MoreMenuPage.Quality }
                        )
                        hasPreviousSection = true
                    }
                    if (includeBarDuplicates && viewModel.chapters.isNotEmpty()) {
                        PopoverSubmenuTrigger(
                            label = viewModel.strings.get("chapters", "Chapters"),
                            value = "${viewModel.chapters.size}",
                            icon = Icons.Outlined.Bookmarks,
                            onClick = { page = MoreMenuPage.Chapters }
                        )
                        hasPreviousSection = true
                    }
                    if (!viewModel.syncPlayActive && viewModel.capabilities.sleepTimer) {
                        PopoverSubmenuTrigger(
                            label = viewModel.strings.get("sleepTimer", "Sleep Timer"),
                            value = viewModel.sleepTimerMinutes?.let { "$it min" },
                            icon = Icons.Outlined.Bedtime,
                            onClick = { page = MoreMenuPage.SleepTimer }
                        )
                        hasPreviousSection = true
                    }
                    if (!includeBarDuplicates && !viewModel.isLive) {
                        if (hasPreviousSection) PopoverDivider()
                        val skipBadge = if (viewModel.hasActiveManualSkip) {
                            if (viewModel.skipIntroOutro.skipMode == "auto") {
                                viewModel.str("skipStatusAuto", "Auto")
                            } else {
                                viewModel.str("skipStatusOn", "On")
                            }
                        } else {
                            null
                        }
                        PopoverActionRow(
                            label = viewModel.str("skipIntroOutro", "Skip Intro/Outro"),
                            value = skipBadge,
                            icon = Icons.Outlined.SkipNext,
                            onClick = {
                                closeMenu()
                                viewModel.controlsVisible = false
                                viewModel.showSkipIntroOutro = true
                            }
                        )
                        hasPreviousSection = true
                    }

                    val hasCast = viewModel.capabilities.cast && !viewModel.syncPlayActive && (castAnchor != null || !includeBarDuplicates)
                    val hasQueue = viewModel.syncPlayActive
                    if ((hasCast || hasQueue) && hasPreviousSection) PopoverDivider()

                    if (hasCast) {
                        val connected = viewModel.castPhase == TargetPhase.CONNECTED
                        val connecting = viewModel.castPhase == TargetPhase.CONNECTING
                        val castMenuLabel =
                            viewModel.uiOptions.outputPickerStrings["title"]
                                ?.takeIf { it.isNotBlank() }
                                ?: viewModel.castButtonLabel
                        val castStatusValue = when {
                            connected -> viewModel.castDeviceName ?: viewModel.strings.get("castConnected", "Connected")
                            connecting -> viewModel.strings.get("castConnecting", "Connecting")
                            else -> null
                        }
                        PopoverActionRow(
                            label = castMenuLabel,
                            value = castStatusValue,
                            icon = if (connected) Icons.Filled.Tv else Icons.Outlined.Tv,
                            selected = connected,
                            onClick = {
                                closeMenu()
                                // Local player centers the output picker (matching JS useDirectPlayerCast);
                                // remote screen keeps its anchored popover.
                                viewModel.openOutputSheet(if (includeBarDuplicates) castAnchor else null)
                            }
                        )
                        hasPreviousSection = true
                    }
                    if (hasQueue) {
                        PopoverActionRow(
                            label = viewModel.syncStr("queue", "Queue"),
                            icon = Icons.AutoMirrored.Outlined.FormatListBulleted,
                            onClick = {
                                closeMenu()
                                viewModel.openSyncPlayQueue()
                            }
                        )
                        hasPreviousSection = true
                    }

                    if (onPipClick != null) {
                        if (hasPreviousSection) PopoverDivider()
                        PopoverActionRow(
                            label = viewModel.str("pictureInPicture", "Picture in picture"),
                            icon = Icons.Outlined.PictureInPicture,
                            onClick = {
                                closeMenu()
                                onPipClick()
                            }
                        )
                        hasPreviousSection = true
                    }
                    if (viewModel.capabilities.technicalInfo) {
                        if (hasPreviousSection) PopoverDivider()
                        PopoverActionRow(
                            label = if (viewModel.showTechnicalInfo) {
                                viewModel.strings.get("hideTechnicalInfo", "Hide Technical Info")
                            } else {
                                viewModel.strings.get("technicalInfo", "Technical Info")
                            },
                            icon = Icons.Outlined.Info,
                            selected = viewModel.showTechnicalInfo,
                            onClick = {
                                viewModel.showTechnicalInfo = !viewModel.showTechnicalInfo
                                closeMenu()
                            }
                        )
                    }
                }
                MoreMenuPage.Quality -> {
                    viewModel.qualityMenu.forEach { q ->
                        PopoverActionRow(
                            label = q.label,
                            selected = q.selected,
                            enabled = !q.selected,
                            onClick = {
                                viewModel.selectQuality(q)
                                closeMenu()
                            }
                        )
                    }
                }
                MoreMenuPage.Chapters -> {
                    val activeChapterIdx = activeChapterIndex(viewModel)
                    viewModel.chapters.forEachIndexed { i, ch ->
                        PopoverActionRow(
                            label = ch.name ?: "${i + 1}",
                            value = formatTimeSec(ch.startSec),
                            selected = i == activeChapterIdx,
                            onClick = {
                                viewModel.seekTo(ch.startSec)
                                closeMenu()
                            }
                        )
                    }
                }
                MoreMenuPage.SleepTimer -> {
                    if (viewModel.sleepTimerMinutes != null) {
                        PopoverActionRow(
                            label = viewModel.strings.get("sleepTimerOff", "Turn Off"),
                            onClick = {
                                viewModel.cancelSleepTimer()
                                closeMenu()
                            }
                        )
                        PopoverDivider()
                    }
                    PlayerConstants.SLEEP_TIMER_PRESET_MINUTES.forEach { mins ->
                        PopoverActionRow(
                            label = "$mins min",
                            selected = viewModel.sleepTimerMinutes == mins,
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

private fun activeChapterIndex(viewModel: PlayerViewModel): Int {
    val pos = viewModel.displayPosition
    var idx = -1
    viewModel.chapters.forEachIndexed { i, ch ->
        if (pos >= ch.startSec) idx = i
    }
    return idx
}
