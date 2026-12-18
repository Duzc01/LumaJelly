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
import androidx.compose.material.icons.filled.Bedtime
import androidx.compose.material.icons.filled.Bookmarks
import androidx.compose.material.icons.filled.Cast
import androidx.compose.material.icons.filled.CastConnected
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.FormatListBulleted
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.PictureInPicture
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.SkipNext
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
            onDismissRequest = {
                expanded = false
                viewModel.scheduleAutoHide()
            }
        ) {
            PopoverSectionHeader(viewModel.strings.get("quality", "Quality"))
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
                    var hasPreviousSection = false

                    if (includeBarDuplicates && viewModel.qualityMenu.isNotEmpty()) {
                        PopoverSubmenuTrigger(
                            label = viewModel.strings.get("quality", "Quality"),
                            value = viewModel.qualityMenu.firstOrNull { it.selected }?.label,
                            icon = Icons.Default.Tune,
                            onClick = { page = MoreMenuPage.Quality }
                        )
                        hasPreviousSection = true
                    }
                    if (includeBarDuplicates && viewModel.chapters.isNotEmpty()) {
                        PopoverSubmenuTrigger(
                            label = viewModel.strings.get("chapters", "Chapters"),
                            value = "${viewModel.chapters.size}",
                            icon = Icons.Default.Bookmarks,
                            onClick = { page = MoreMenuPage.Chapters }
                        )
                        hasPreviousSection = true
                    }
                    if (!viewModel.syncPlayActive && viewModel.capabilities.sleepTimer) {
                        PopoverSubmenuTrigger(
                            label = viewModel.strings.get("sleepTimer", "Sleep Timer"),
                            value = viewModel.sleepTimerMinutes?.let { sleepTimerLabel(it) },
                            icon = Icons.Default.Bedtime,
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
                            icon = Icons.Default.SkipNext,
                            selected = viewModel.hasActiveManualSkip,
                            onClick = {
                                closeMenu()
                                viewModel.controlsVisible = false
                                viewModel.showSkipIntroOutro = true
                            }
                        )
                        hasPreviousSection = true
                    }

                    val hasCast = viewModel.capabilities.cast && !viewModel.syncPlayActive && castAnchor != null
                    val hasQueue = viewModel.syncPlayActive
                    if ((hasCast || hasQueue) && hasPreviousSection) PopoverDivider()

                    if (hasCast) {
                        val connected = viewModel.castPhase == TargetPhase.CONNECTED
                        val castMenuLabel =
                            viewModel.uiOptions.outputPickerStrings["title"]
                                ?.takeIf { it.isNotBlank() }
                                ?: viewModel.castButtonLabel
                        PopoverActionRow(
                            label = castMenuLabel,
                            icon = if (connected) Icons.Default.CastConnected else Icons.Default.Cast,
                            selected = connected,
                            onClick = {
                                closeMenu()
                                viewModel.openOutputSheet(castAnchor!!)
                            }
                        )
                        hasPreviousSection = true
                    }
                    if (hasQueue) {
                        PopoverActionRow(
                            label = viewModel.syncStr("queue", "Queue"),
                            icon = Icons.Default.FormatListBulleted,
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
                            icon = Icons.Default.PictureInPicture,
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
                            label = viewModel.strings.get("technicalInfo", "Technical Info"),
                            icon = Icons.Default.Info,
                            selected = viewModel.showTechnicalInfo,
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
                    PopoverSubmenuHeader(
                        title = viewModel.strings.get("chapters", "Chapters"),
                        onBack = { page = MoreMenuPage.Root }
                    )
                    viewModel.chapters.forEachIndexed { i, ch ->
                        PopoverActionRow(
                            label = ch.name ?: "${i + 1}",
                            value = formatTimeSec(ch.startSec),
                            onClick = {
                                viewModel.seekTo(ch.startSec)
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
                        PopoverActionRow(
                            label = viewModel.strings.get("sleepTimerOff", "Turn Off"),
                            labelColor = PlayerDangerTint,
                            onClick = {
                                viewModel.cancelSleepTimer()
                                closeMenu()
                            }
                        )
                    }
                    PlayerConstants.SLEEP_TIMER_PRESET_MINUTES.forEach { mins ->
                        PopoverActionRow(
                            label = sleepTimerLabel(mins),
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
                    if (q.selected) return@DropdownMenuItem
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
