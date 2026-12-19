package expo.modules.mpvplayer.nativeplayer.ui

import android.graphics.Bitmap
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bedtime
import androidx.compose.material.icons.filled.Bookmarks
import androidx.compose.material.icons.filled.ClosedCaption
import androidx.compose.material.icons.filled.FormatListBulleted
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.SkipPrevious
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import expo.modules.mpvplayer.nativeplayer.PlayerViewModel
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlinx.coroutines.delay
import kotlin.math.ceil
import kotlin.math.roundToInt

/** The timeline runs left to right in every language: the bar's touch reads its x from the left edge, and a
 *  mirrored layout drew the elapsed part from the right. */
@Composable
fun PlayerBottomBar(
    viewModel: PlayerViewModel,
    modifier: Modifier = Modifier,
    // The remote screen rests the bar while the TV has nothing to seek in: TalkBack says it disabled and adjusts nothing.
    enabled: Boolean = true,
    // The air on each side of the track and the times; couched, the remote screen sets none, so the ink meets its column.
    horizontalPadding: Dp = PlayerBottomBarHorizontalPadding,
    // Local phone player renders Hills-style title, inline time, scrubber, and bottom play/audio/CC row.
    showsChromeRow: Boolean = false,
) {
    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
        BottomBarContent(viewModel, modifier, enabled, horizontalPadding, showsChromeRow)
    }
}

/** The bar's air on each side, the local player's. */
val PlayerBottomBarHorizontalPadding = 16.dp

@Composable
private fun BottomBarContent(
    viewModel: PlayerViewModel,
    modifier: Modifier,
    enabled: Boolean,
    horizontalPadding: Dp,
    showsChromeRow: Boolean,
) {
    // A live stream has no timeline: the badge stands where a film has its
    // bar and its times.
    if (viewModel.isLive) {
        Row(
            modifier = modifier
                .fillMaxWidth()
                .padding(horizontal = horizontalPadding, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            LiveBadge(
                text = viewModel.strings.get("live"),
                fontSize = 12.sp,
                padding = PaddingValues(horizontal = 8.dp, vertical = 3.dp)
            )
            if (showsChromeRow) {
                Spacer(modifier = Modifier.weight(1f))
                BottomTrackActions(viewModel)
            }
        }
        return
    }

    val duration = viewModel.duration
    val position = if (viewModel.isScrubbing) viewModel.scrubPosition else viewModel.displayPosition
    val progress = if (duration > 0) (position / duration).coerceIn(0.0, 1.0) else 0.0
    val cacheProgress = if (duration > 0) ((position + viewModel.cacheSeconds) / duration).coerceIn(0.0, 1.0) else 0.0

    // Find current chapter
    val currentChapter = viewModel.chapters.lastOrNull { position >= it.startSec }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = horizontalPadding, vertical = if (showsChromeRow) 8.dp else 12.dp)
    ) {
        if (showsChromeRow) {
            val title = viewModel.metadata?.title
            val subtitle = viewModel.metadata?.subtitle
            val sleepEndMs = viewModel.sleepTimerEndDate
            var sleepRemainingMin by remember(sleepEndMs) {
                mutableStateOf(
                    sleepEndMs?.let {
                        ceil(((it - System.currentTimeMillis()).coerceAtLeast(0L)) / 60_000.0).toInt().coerceAtLeast(1)
                    }
                )
            }
            LaunchedEffect(sleepEndMs) {
                if (sleepEndMs == null) {
                    sleepRemainingMin = null
                    return@LaunchedEffect
                }
                while (true) {
                    val remainingMs = (sleepEndMs - System.currentTimeMillis()).coerceAtLeast(0L)
                    sleepRemainingMin = ceil(remainingMs / 60_000.0).toInt().coerceAtLeast(1)
                    if (remainingMs == 0L) break
                    delay(15_000L)
                }
            }
            if (!title.isNullOrBlank() || currentChapter?.name != null || sleepRemainingMin != null) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        modifier = Modifier.weight(1f),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        if (!title.isNullOrBlank()) {
                            Text(
                                text = title,
                                color = PlayerTextPrimary,
                                fontSize = 15.sp,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f, fill = false)
                            )
                        }
                        if (!subtitle.isNullOrBlank()) {
                            Text(
                                text = subtitle,
                                color = PlayerTextPrimary.copy(alpha = 0.68f),
                                fontSize = 12.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        currentChapter?.name?.let { chName ->
                            Text(
                                text = "· $chName",
                                color = PlayerTextPrimary.copy(alpha = 0.65f),
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Medium,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                    sleepRemainingMin?.let { mins ->
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Default.Bedtime,
                                contentDescription = null,
                                tint = PlayerTextSecondary,
                                modifier = Modifier.size(11.dp)
                            )
                            Text(
                                text = "${mins}m",
                                color = PlayerTextSecondary,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Medium
                            )
                        }
                    }
                }
                Spacer(modifier = Modifier.height(4.dp))
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = formatPlayerTimeSec(position),
                    color = PlayerTextPrimary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                    modifier = Modifier.widthIn(min = 42.dp)
                )
                ScrubberBar(
                    viewModel = viewModel,
                    progress = progress,
                    cacheProgress = cacheProgress,
                    position = position,
                    duration = duration,
                    enabled = enabled,
                    modifier = Modifier.weight(1f),
                )
                Text(
                    text = formatPlayerTimeSec(duration),
                    color = PlayerTextPrimary.copy(alpha = 0.85f),
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                    textAlign = TextAlign.End,
                    modifier = Modifier.widthIn(min = 42.dp)
                )
            }
        } else {
            // Chapter name on the left above the scrubber (remote player compact layout)
            currentChapter?.name?.let { chName ->
                Text(
                    text = chName,
                    color = Color.White.copy(alpha = 0.75f),
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(bottom = 6.dp)
                )
            }

            // Scrubber with time labels
            ScrubberBar(
                viewModel = viewModel,
                progress = progress,
                cacheProgress = cacheProgress,
                position = position,
                duration = duration,
                enabled = enabled,
            )
        }

        if (showsChromeRow) {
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

            Spacer(modifier = Modifier.height(2.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    modifier = Modifier
                        .height(PlayerPillHeight)
                        .clip(RoundedCornerShape(PlayerPillRadius))
                        .background(PlayerPillBackground)
                        .border(PlayerPillBorderWidth, PlayerPillBorder, RoundedCornerShape(PlayerPillRadius))
                        .padding(horizontal = 3.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    IconButton(
                        onClick = { viewModel.playPreviousEpisode() },
                        enabled = canGoPrevious,
                        modifier = Modifier.size(PlayerPillButtonSize)
                    ) {
                        Icon(
                            imageVector = Icons.Default.SkipPrevious,
                            contentDescription = viewModel.strings.get("previousEpisode", "Previous"),
                            tint = if (canGoPrevious) PlayerTextPrimary else PlayerIconDisabled,
                            modifier = Modifier.size(PlayerBottomIconSize - 2.dp)
                        )
                    }
                    IconButton(
                        onClick = { viewModel.togglePlayPause() },
                        modifier = Modifier.size(PlayerPillButtonSize)
                    ) {
                        Icon(
                            imageVector = if (viewModel.isPlaying) Icons.Default.Pause else Icons.Default.PlayArrow,
                            contentDescription = viewModel.playPauseLabel,
                            tint = PlayerTextPrimary,
                            modifier = Modifier.size(PlayerBottomIconSize + 1.dp)
                        )
                    }
                    IconButton(
                        onClick = { viewModel.playNextEpisode() },
                        enabled = canGoNext,
                        modifier = Modifier.size(PlayerPillButtonSize)
                    ) {
                        Icon(
                            imageVector = Icons.Default.SkipNext,
                            contentDescription = viewModel.strings.get("nextEpisode", "Next"),
                            tint = if (canGoNext) PlayerTextPrimary else PlayerIconDisabled,
                            modifier = Modifier.size(PlayerBottomIconSize - 2.dp)
                        )
                    }
                }

                Spacer(modifier = Modifier.weight(1f))

                BottomTrackActions(viewModel)
            }
        } else {
            Spacer(modifier = Modifier.height(8.dp))

            // Time labels & ends-at
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                // Elapsed
                Text(
                    text = formatTimeSec(position),
                    color = Color.White,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium
                )

                Spacer(modifier = Modifier.weight(1f))

                // Duration & Ends at
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    if (duration > 0 && position < duration) {
                        val endsAt = calculateEndsAt(duration - position)
                        Text(
                            text = viewModel.strings.formatEndsAt(endsAt),
                            color = Color.White.copy(alpha = 0.6f),
                            fontSize = 11.sp
                        )
                    }

                    Text(
                        text = formatTimeSec(duration),
                        color = Color.White.copy(alpha = 0.7f),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium
                    )
                }
            }
        }
    }
}

@Composable
private fun BottomTrackActions(viewModel: PlayerViewModel) {
    val hasChapters = viewModel.chapters.isNotEmpty()
    val hasAudio = viewModel.audioMenu.isNotEmpty()
    val hasSubtitles = viewModel.subtitleMenu.isNotEmpty()
    val hasEpisodesOrQueue = viewModel.episodeList.isNotEmpty() || viewModel.syncPlayActive
    if (!hasChapters && !hasAudio && !hasSubtitles && !hasEpisodesOrQueue) return

    var chaptersExpanded by remember { mutableStateOf(false) }

    Row(
        modifier = Modifier
            .height(PlayerPillHeight)
            .clip(RoundedCornerShape(PlayerPillRadius))
            .background(PlayerPillBackground)
            .border(PlayerPillBorderWidth, PlayerPillBorder, RoundedCornerShape(PlayerPillRadius))
            .padding(horizontal = 3.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        if (hasChapters) {
            Box {
                IconButton(
                    onClick = {
                        chaptersExpanded = true
                        viewModel.menuInteractionStarted()
                    },
                    modifier = Modifier.size(PlayerPillButtonSize)
                ) {
                    Icon(
                        imageVector = Icons.Default.Bookmarks,
                        contentDescription = viewModel.strings.get("chapters", "Chapters"),
                        tint = PlayerTextPrimary,
                        modifier = Modifier.size(PlayerBottomIconSize - 1.dp)
                    )
                }
                HillsDropdownMenu(
                    expanded = chaptersExpanded,
                    placement = PopoverPlacement.TopEnd,
                    title = viewModel.strings.get("chapters", "Chapters"),
                    onDismissRequest = {
                        chaptersExpanded = false
                        viewModel.scheduleAutoHide()
                    }
                ) {
                    val activeIdx = viewModel.chapters.indexOfLast { viewModel.displayPosition >= it.startSec }
                    viewModel.chapters.forEachIndexed { index, chapter ->
                        PopoverActionRow(
                            label = chapter.name ?: "${index + 1}",
                            value = formatTimeSec(chapter.startSec),
                            selected = index == activeIdx,
                            onClick = {
                                viewModel.seekTo(chapter.startSec)
                                chaptersExpanded = false
                            }
                        )
                    }
                }
            }
        }

        if (hasAudio) {
            AudioMenu(viewModel, placement = PopoverPlacement.TopEnd) { open ->
                IconButton(
                    onClick = open,
                    modifier = Modifier.size(PlayerPillButtonSize)
                ) {
                    Icon(
                        imageVector = Icons.Default.MusicNote,
                        contentDescription = viewModel.strings.get("audio", "Audio"),
                        tint = PlayerTextPrimary,
                        modifier = Modifier.size(PlayerBottomIconSize)
                    )
                }
            }
        }

        if (hasSubtitles) {
            val subtitleActive = viewModel.subtitleMenu
                .firstOrNull { it.selected }
                ?.jellyfinIndex
                ?.let { it >= 0 } == true
            SubtitleMenu(viewModel, placement = PopoverPlacement.TopEnd) { open ->
                IconButton(
                    onClick = open,
                    modifier = Modifier.size(PlayerPillButtonSize)
                ) {
                    Icon(
                        imageVector = Icons.Default.ClosedCaption,
                        contentDescription = viewModel.strings.get("subtitles", "Subtitles"),
                        tint = if (subtitleActive) PlayerAccentColor else PlayerTextPrimary,
                        modifier = Modifier.size(PlayerBottomIconSize + 1.dp)
                    )
                }
            }
        }

        if (hasEpisodesOrQueue) {
            IconButton(
                onClick = {
                    if (viewModel.syncPlayActive) {
                        viewModel.openSyncPlayQueue()
                    } else {
                        viewModel.showEpisodeList = true
                        viewModel.scheduleAutoHide()
                    }
                },
                modifier = Modifier.size(PlayerPillButtonSize)
            ) {
                Icon(
                    imageVector = Icons.Default.FormatListBulleted,
                    contentDescription = if (viewModel.syncPlayActive) {
                        viewModel.syncStr("queue", "Queue")
                    } else {
                        viewModel.strings.get("episodes", "Episodes")
                    },
                    tint = if (viewModel.syncPlayActive) PlayerAccentColor else PlayerTextPrimary,
                    modifier = Modifier.size(PlayerBottomIconSize)
                )
            }
        }
    }
}

@Composable
private fun ScrubberBar(
    viewModel: PlayerViewModel,
    progress: Double,
    cacheProgress: Double,
    position: Double,
    duration: Double,
    enabled: Boolean,
    modifier: Modifier = Modifier,
) {
    var previewThumbnail by remember { mutableStateOf<Bitmap?>(null) }
    // Read when the drag ends: the gesture's pointerInput keeps the value it started with.
    val dragSeeks by rememberUpdatedState(enabled)
    val currentTileIndex = if (viewModel.isScrubbing) viewModel.trickplay?.tileIndex(position) else null

    LaunchedEffect(viewModel.isScrubbing, currentTileIndex) {
        if (viewModel.isScrubbing && currentTileIndex != null && viewModel.trickplay != null) {
            previewThumbnail = viewModel.trickplay?.thumbnail(position)
        } else if (!viewModel.isScrubbing) {
            previewThumbnail = null
        }
    }

    val lengthSec = duration.toFloat().coerceAtLeast(0f)
    BoxWithConstraints(
        modifier = modifier
            .fillMaxWidth()
            .height(44.dp)
            // One node for TalkBack: the bar's name, the elapsed time, and a skip step per adjustment.
            .clearAndSetSemantics {
                contentDescription = viewModel.playbackPositionLabel
                stateDescription = formatTimeSec(position)
                progressBarRangeInfo = ProgressBarRangeInfo(viewModel.positionBarValue, 0f..lengthSec)
                if (enabled) setProgress { viewModel.adjustPosition(toward = it) } else disabled()
            },
        contentAlignment = Alignment.CenterStart
    ) {
        val totalWidthPx = constraints.maxWidth.toFloat()

        // Trickplay Preview Bubble (above scrubber)
        if (viewModel.isScrubbing && previewThumbnail != null) {
            val density = LocalDensity.current
            val thumbX = (progress * totalWidthPx).toFloat()

            // Width follows the trickplay thumbnail's own aspect (iOS parity),
            // so 4:3 and 2.39:1 sources aren't cropped into a 16:9 box.
            val bubbleHeight = 84.dp
            val thumbAspect = (viewModel.trickplay?.aspectRatio ?: (16.0 / 9.0))
                .takeIf { it.isFinite() && it > 0.0 }
                ?.coerceIn(1.0, 2.5) ?: (16.0 / 9.0)
            val bubbleWidth = (bubbleHeight.value * thumbAspect).dp
            val bubbleWidthPx = with(density) { bubbleWidth.toPx() }
            val bubbleHeightPx = with(density) { bubbleHeight.toPx() }
            val currentChapterAtScrub = viewModel.chapters.lastOrNull { position >= it.startSec }

            Box(
                modifier = Modifier
                    .align(Alignment.CenterStart)
                    .offset {
                        val offsetXPx = (thumbX - bubbleWidthPx / 2f).coerceIn(0f, (totalWidthPx - bubbleWidthPx).coerceAtLeast(0f))
                        val offsetYPx = -(bubbleHeightPx / 2f + with(density) { 22.dp.toPx() + 8.dp.toPx() })
                        IntOffset(offsetXPx.roundToInt(), offsetYPx.roundToInt())
                    }
                    // requiredSize, not size: the bubble is drawn outside this
                    // 44dp-tall BoxWithConstraints, and size() coerces into the
                    // incoming constraints — which squashed it to 44dp tall.
                    .requiredSize(bubbleWidth, bubbleHeight)
                    .clip(RoundedCornerShape(8.dp))
                    .background(Color(0xFF1E1E1E))
                    .border(1.dp, Color.White.copy(alpha = 0.35f), RoundedCornerShape(8.dp))
            ) {
                previewThumbnail?.let { bmp ->
                    Image(
                        bitmap = bmp.asImageBitmap(),
                        contentDescription = "Scrub Preview",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize()
                    )
                }

                // Bottom gradient scrim for text readability
                Box(
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .fillMaxWidth()
                        .height(36.dp)
                        .background(
                            Brush.verticalGradient(
                                colors = listOf(Color.Transparent, Color.Black.copy(alpha = 0.85f))
                            )
                        )
                )

                // Chapter & Time Overlay in bottom-left
                Column(
                    modifier = Modifier
                        .align(Alignment.BottomStart)
                        .padding(horizontal = 6.dp, vertical = 4.dp)
                ) {
                    currentChapterAtScrub?.name?.let { chName ->
                        Text(
                            text = chName,
                            color = Color.White.copy(alpha = 0.85f),
                            fontSize = 9.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    Text(
                        text = formatTimeSec(position),
                        color = Color.White,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }

        // Full-height touch target so tap and drag gestures trigger reliably around the slim track.
        val trackHeight = if (viewModel.isScrubbing) 6.dp else 4.dp
        Box(
            modifier = Modifier
                .fillMaxSize()
                .pointerInput(duration, totalWidthPx) {
                    detectTapGestures { offset ->
                        if (dragSeeks && duration > 0 && totalWidthPx > 0f) {
                            val fraction = (offset.x / totalWidthPx).coerceIn(0f, 1f)
                            viewModel.seekTo(fraction * duration)
                        }
                    }
                }
                .pointerInput(duration, totalWidthPx) {
                    detectDragGestures(
                        onDragStart = { offset ->
                            viewModel.startScrubbing()
                            if (duration > 0 && totalWidthPx > 0f) {
                                val fraction = (offset.x / totalWidthPx).coerceIn(0f, 1f)
                                viewModel.updateScrub(fraction * duration)
                            }
                        },
                        onDrag = { change, _ ->
                            change.consume()
                            if (duration > 0 && totalWidthPx > 0f) {
                                val fraction = (change.position.x / totalWidthPx).coerceIn(0f, 1f)
                                viewModel.updateScrub(fraction * duration)
                            }
                        },
                        onDragEnd = { viewModel.endScrubDrag(seeks = dragSeeks) },
                        // The inert bar takes the gesture away as it disables: that cancel seeks nothing.
                        onDragCancel = { viewModel.endScrubDrag(seeks = dragSeeks) }
                    )
                },
            contentAlignment = Alignment.CenterStart
        ) {
            // Scrubber Track
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(trackHeight)
                    .clip(RoundedCornerShape(trackHeight / 2))
                    .background(PlayerTrackBackground)
            ) {
            // Buffer bar
            Box(
                modifier = Modifier
                    .fillMaxWidth(cacheProgress.toFloat())
                    .fillMaxHeight()
                    .background(PlayerBufferTrack)
            )

            // Progress bar
            Box(
                modifier = Modifier
                    .fillMaxWidth(progress.toFloat())
                    .fillMaxHeight()
                    .background(PlayerProgressTrack)
            )

            // Chapter ticks
            if (duration > 0) {
                viewModel.chapters.forEach { ch ->
                    val chFraction = (ch.startSec / duration).coerceIn(0.0, 1.0).toFloat()
                    if (chFraction > 0.01f && chFraction < 0.99f) {
                        Box(
                            modifier = Modifier
                                .offset { IntOffset((chFraction * totalWidthPx).roundToInt(), 0) }
                                .width(2.dp)
                                .fillMaxHeight()
                                .background(Color.Black.copy(alpha = 0.6f))
                        )
                    }
                }
            }
            }
        }

        // Thumb indicator
        val thumbRadius = if (viewModel.isScrubbing) 7.5.dp else 6.dp
        val density = LocalDensity.current
        val thumbRadiusPx = with(density) { thumbRadius.toPx() }
        Box(
            modifier = Modifier
                .offset {
                    val thumbXPx = (progress * totalWidthPx).toFloat() - thumbRadiusPx
                    IntOffset(thumbXPx.roundToInt(), 0)
                }
                .size(thumbRadius * 2)
                .clip(CircleShape)
                .background(Color.White)
        )
    }
}

private fun calculateEndsAt(remainingSecs: Double): String {
    val endsAtMillis = System.currentTimeMillis() + (remainingSecs * 1000L).toLong()
    val timeFormat = SimpleDateFormat("h:mm a", Locale.getDefault())
    return timeFormat.format(Date(endsAtMillis))
}
