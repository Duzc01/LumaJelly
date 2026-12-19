package expo.modules.mpvplayer.nativeplayer.ui.tv

import android.view.KeyEvent
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bedtime
import androidx.compose.material.icons.filled.FastRewind
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.tv.material3.Border
import androidx.tv.material3.ClickableSurfaceDefaults
import androidx.tv.material3.Surface
import androidx.tv.material3.SurfaceDefaults
import androidx.tv.material3.Text
import expo.modules.mpvplayer.nativeplayer.PlayerViewModel
import expo.modules.mpvplayer.nativeplayer.ui.LiveBadge
import expo.modules.mpvplayer.nativeplayer.ui.formatPlayerTimeSec
import expo.modules.mpvplayer.nativeplayer.ui.formatTimeSec
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

@Composable
fun TvTransportBar(
    viewModel: PlayerViewModel,
    focusRequester: FocusRequester,
    upTarget: FocusRequester,
    downTarget: FocusRequester,
    focusEnabled: Boolean,
    modifier: Modifier = Modifier
) {
    // A live stream has no timeline: nothing to scrub and no time to count
    // down. The badge stands where a film has its bar.
    if (viewModel.isLive) {
        LiveBadge(
            text = viewModel.strings.get("live"),
            fontSize = 18.sp,
            padding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
            modifier = modifier
        )
        return
    }

    val isScrubbing = viewModel.isScrubbing
    val position = if (isScrubbing) viewModel.scrubPosition else viewModel.displayPosition
    val duration = viewModel.duration
    val remaining = max(0.0, duration - position)
    var isBarFocused by remember { mutableStateOf(false) }

    val trackHeight by animateDpAsState(
        targetValue = if (isScrubbing || isBarFocused) 10.dp else 6.dp,
        label = "trackHeight"
    )

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        val meta = viewModel.metadata
        val chapterName = viewModel.chapterName(position)
        val titleParts = listOfNotNull(
            meta?.title?.takeIf { it.isNotBlank() },
            meta?.subtitle?.takeIf { it.isNotBlank() },
            chapterName?.takeIf { it.isNotBlank() }
        )
        val sleepRemainingMin = viewModel.sleepTimerEndDate?.let { deadline ->
            val diffMs = deadline - System.currentTimeMillis()
            if (diffMs > 0L) ((diffMs + 59_999L) / 60_000L).toInt() else null
        } ?: viewModel.sleepTimerMinutes

        if (titleParts.isNotEmpty() || duration > 0 || sleepRemainingMin != null) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = titleParts.joinToString(" · "),
                    color = TvPalette.OnSurface,
                    fontSize = 18.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )

                Row(
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    sleepRemainingMin?.let { minutes ->
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Bedtime,
                                contentDescription = null,
                                tint = TvPalette.OnSurfaceDim,
                                modifier = Modifier.size(14.dp)
                            )
                            Text(
                                text = "${minutes}m",
                                color = TvPalette.OnSurfaceDim,
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Medium
                            )
                        }
                    }

                    if (duration > 0) {
                        Text(
                            text = endsAtLabel(viewModel, remaining),
                            color = TvPalette.OnSurfaceDim,
                            fontSize = 14.sp,
                            fontFamily = FontFamily.Monospace
                        )
                    }
                }
            }
        }

        // 1. Focusable Progress Bar Row. The tv-material3 Surface clips its
        // children to the focus shape (graphicsLayer clip + Offscreen
        // compositing), so the floating trickplay card renders as a sibling
        // of the Surface in this wrapper instead of inside it.
        BoxWithConstraints(modifier = Modifier.fillMaxWidth()) {
            val barWidthPx = constraints.maxWidth.toFloat()

            Surface(
                onClick = {
                    if (viewModel.controlsVisible && !isScrubbing) {
                        viewModel.togglePlayPause()
                    }
                },
                enabled = focusEnabled,
                shape = ClickableSurfaceDefaults.shape(shape = RoundedCornerShape(8.dp)),
                // No focus zoom: the default focusedScale of 1.1 makes the
                // whole bar rescale when scrubbing starts (focus is evicted
                // as the Surface disables). Focus is shown by border + track
                // thickness instead.
                scale = ClickableSurfaceDefaults.scale(
                    scale = 1f,
                    focusedScale = 1f,
                    pressedScale = 1f
                ),
                colors = ClickableSurfaceDefaults.colors(
                    containerColor = Color.Transparent,
                    focusedContainerColor = Color.Transparent
                ),
                border = ClickableSurfaceDefaults.border(
                    focusedBorder = Border(
                        border = androidx.compose.foundation.BorderStroke(2.dp, Color.White.copy(alpha = 0.4f)),
                        shape = RoundedCornerShape(8.dp)
                    )
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .focusProperties {
                        up = upTarget
                        down = downTarget
                    }
                    .focusRequester(focusRequester)
                    .onFocusChanged {
                        isBarFocused = it.isFocused
                        if (it.isFocused) {
                            viewModel.scheduleAutoHide()
                        }
                    }
                    .onPreviewKeyEvent { keyEvent ->
                        if (keyEvent.nativeKeyEvent.action == KeyEvent.ACTION_DOWN) {
                            when (keyEvent.nativeKeyEvent.keyCode) {
                                KeyEvent.KEYCODE_DPAD_LEFT -> {
                                    if (viewModel.controlsVisible && !isScrubbing) {
                                        if (viewModel.isReadyToSeek && duration > 0 && viewModel.errorMessage == null) {
                                            viewModel.beginScrub()
                                            viewModel.nudgeScrub(-viewModel.uiOptions.seekBackwardSec)
                                            return@onPreviewKeyEvent true
                                        }
                                    }
                                }
                                KeyEvent.KEYCODE_DPAD_RIGHT -> {
                                    if (viewModel.controlsVisible && !isScrubbing) {
                                        if (viewModel.isReadyToSeek && duration > 0 && viewModel.errorMessage == null) {
                                            viewModel.beginScrub()
                                            viewModel.nudgeScrub(viewModel.uiOptions.seekForwardSec)
                                            return@onPreviewKeyEvent true
                                        }
                                    }
                                }
                            }
                        }
                        false
                    }
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 6.dp, horizontal = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    Text(
                        text = formatPlayerTimeSec(position),
                        color = TvPalette.OnSurface,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Medium,
                        fontFamily = FontFamily.Monospace,
                        modifier = Modifier.widthIn(min = 64.dp)
                    )

                    // Track and Chapter Ticks
                    BoxWithConstraints(
                        modifier = Modifier
                            .weight(1f)
                            .height(trackHeight)
                    ) {
                        val trackWidthPx = constraints.maxWidth.toFloat()
                        val playedFraction = if (duration > 0) (position / duration).coerceIn(0.0, 1.0).toFloat() else 0f
                        val bufferedFraction = if (duration > 0) {
                            ((viewModel.displayPosition + viewModel.cacheSeconds) / duration).coerceIn(0.0, 1.0).toFloat()
                        } else 0f

                        // Background track
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(trackHeight)
                                .clip(CircleShape)
                                .background(Color.White.copy(alpha = 0.25f))
                        ) {
                            // Buffered track
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth(bufferedFraction)
                                    .height(trackHeight)
                                    .clip(CircleShape)
                                    .background(Color.White.copy(alpha = 0.45f))
                            )

                            // Played track
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth(playedFraction)
                                    .height(trackHeight)
                                    .clip(CircleShape)
                                    .background(Color.White)
                            )

                            // Chapter tick marks
                            if (duration > 0) {
                                viewModel.chapters.forEach { chapter ->
                                    if (chapter.startSec > 0) {
                                        val tickFraction = (chapter.startSec / duration).coerceIn(0.0, 1.0).toFloat()
                                        val tickOffsetPx = (trackWidthPx * tickFraction) - 1.5f
                                        Box(
                                            modifier = Modifier
                                                .offset { IntOffset(tickOffsetPx.roundToInt(), 0) }
                                                .width(3.dp)
                                                .height(trackHeight)
                                                .background(Color.Black.copy(alpha = 0.6f))
                                        )
                                    }
                                }
                            }
                        }

                    }

                    Text(
                        text = formatPlayerTimeSec(duration),
                        color = TvPalette.OnSurfaceDim,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Medium,
                        fontFamily = FontFamily.Monospace,
                        modifier = Modifier.widthIn(min = 64.dp)
                    )
                }
            }

            // Floating trickplay card above the scrub position. Also shown
            // during the seek-feedback flash (hidden-chrome left/right skips),
            // where `position` is the freshly sought displayPosition.
            if (
                (isScrubbing || viewModel.seekFeedbackVisible) &&
                viewModel.trickplay?.isAvailable == true
            ) {
                val density = LocalDensity.current
                val trackStartPx = with(density) { 82.dp.toPx() }
                val trackEndPx = barWidthPx - with(density) { 82.dp.toPx() }
                val trackSpanPx = max(0f, trackEndPx - trackStartPx)
                val cardWidthPx = with(density) { TvMetrics.POSTER_WIDTH.toPx() }
                val playedFraction =
                    if (duration > 0) (position / duration).coerceIn(0.0, 1.0).toFloat() else 0f
                val thumbCenterPx = trackStartPx + trackSpanPx * playedFraction
                val cardLeftPx = (thumbCenterPx - cardWidthPx / 2f)
                    .coerceIn(trackStartPx, max(trackStartPx, trackEndPx - cardWidthPx))

                Box(
                    modifier = Modifier.layout { measurable, _ ->
                        val placeable = measurable.measure(Constraints())
                        val cardTopPx = -(TvMetrics.POSTER_HEIGHT + 32.dp).roundToPx()
                        layout(0, 0) {
                            placeable.place(cardLeftPx.roundToInt(), cardTopPx)
                        }
                    }
                ) {
                    TvTrickplayCard(
                        provider = viewModel.trickplay!!,
                        positionSec = position
                    )
                }
            }
        }
    }
}

private fun endsAtLabel(viewModel: PlayerViewModel, remainingSec: Double): String {
    val endsAtMillis = System.currentTimeMillis() + (remainingSec * 1000).toLong()
    val sdf = SimpleDateFormat("HH:mm", Locale.getDefault())
    val timeFormatted = sdf.format(Date(endsAtMillis))
    return viewModel.strings.formatEndsAt(timeFormatted)
}
