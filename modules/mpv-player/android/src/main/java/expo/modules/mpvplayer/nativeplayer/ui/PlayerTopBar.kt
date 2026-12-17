package expo.modules.mpvplayer.nativeplayer.ui

import android.graphics.Rect
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.AspectRatio
import androidx.compose.material.icons.filled.Cast
import androidx.compose.material.icons.filled.CastConnected
import androidx.compose.material.icons.filled.FormatListBulleted
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.PictureInPicture
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import expo.modules.mpvplayer.cast.target.TargetPhase
import expo.modules.mpvplayer.nativeplayer.PlayerViewModel
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.roundToInt

@Composable
fun PlayerTopBar(
    viewModel: PlayerViewModel,
    compact: Boolean = false,
    onPipClick: (() -> Unit)? = null,
    modifier: Modifier = Modifier
) {
    var clockText by remember { mutableStateOf(formatWallClock()) }
    LaunchedEffect(Unit) {
        while (true) {
            clockText = formatWallClock()
            delay(15_000L)
        }
    }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 6.dp)
    ) {
        // Left: Back arrow + SyncPlay badge
        Row(
            modifier = Modifier.align(Alignment.CenterStart),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            IconButton(
                onClick = { viewModel.close() },
                modifier = Modifier.size(40.dp)
            ) {
                Icon(
                    imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                    contentDescription = viewModel.strings.get("close", "Close"),
                    tint = Color.White
                )
            }

            viewModel.syncPlay?.let { state ->
                Text(
                    text = "${state.groupName} · ${if (state.connected) state.status else viewModel.syncStr("reconnecting", "Reconnecting")}",
                    color = PlayerAccentColor,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(PlayerPillBackground)
                        .border(1.dp, PlayerPillBorder, RoundedCornerShape(8.dp))
                        .padding(horizontal = 8.dp, vertical = 3.dp)
                )
            }
        }

        // Center: Hills-style live wall clock (hidden on narrow portrait to avoid crowding icons)
        if (!compact) {
            Text(
                text = clockText,
                color = Color.White.copy(alpha = 0.92f),
                fontSize = 14.sp,
                fontWeight = FontWeight.Medium,
                modifier = Modifier.align(Alignment.Center)
            )
        }

        // Right: Compact utility icon row
        Row(
            modifier = Modifier.align(Alignment.CenterEnd),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            // Not in a SyncPlay group, which a later join can bring into a player that showed it.
            if (viewModel.capabilities.cast && !viewModel.syncPlayActive) CastButton(viewModel)

            if (viewModel.syncPlayActive) {
                IconButton(onClick = { viewModel.openSyncPlayQueue() }, modifier = Modifier.size(40.dp)) {
                    Icon(
                        imageVector = Icons.Default.FormatListBulleted,
                        contentDescription = viewModel.syncStr("queue", "Queue"),
                        tint = PlayerAccentColor
                    )
                }
            }

            // Episode list button
            if (viewModel.episodeList.isNotEmpty() && !viewModel.syncPlayActive) {
                IconButton(
                    onClick = {
                        viewModel.showEpisodeList = true
                        viewModel.scheduleAutoHide()
                    },
                    modifier = Modifier.size(40.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.FormatListBulleted,
                        contentDescription = viewModel.strings.get("episodes", "Episodes"),
                        tint = Color.White
                    )
                }
            }

            // PiP Button
            if (onPipClick != null) {
                IconButton(
                    onClick = { onPipClick() },
                    modifier = Modifier.size(40.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.PictureInPicture,
                        contentDescription = viewModel.str("pictureInPicture", "Picture in picture"),
                        tint = Color.White
                    )
                }
            }

            // Zoom to fill button (if not compact)
            if (!compact && viewModel.capabilities.zoom) {
                IconButton(
                    onClick = { viewModel.toggleZoomToFill() },
                    modifier = Modifier.size(40.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.AspectRatio,
                        contentDescription = viewModel.strings.get("zoomToFill", "Zoom to Fill"),
                        tint = if (viewModel.isZoomedToFill) PlayerAccentColor else Color.White
                    )
                }
            }

            // Technical info button
            if (!compact && viewModel.capabilities.technicalInfo) {
                IconButton(
                    onClick = {
                        viewModel.showTechnicalInfo = !viewModel.showTechnicalInfo
                        viewModel.scheduleAutoHide()
                    },
                    modifier = Modifier.size(40.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.Info,
                        contentDescription = viewModel.strings.get("technicalInfo", "Technical Info"),
                        tint = if (viewModel.showTechnicalInfo) PlayerAccentColor else Color.White
                    )
                }
            }

            // More Menu
            MoreMenu(viewModel, compact = compact) { open ->
                IconButton(
                    onClick = open,
                    modifier = Modifier.size(40.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.MoreVert,
                        contentDescription = "More",
                        tint = Color.White
                    )
                }
            }
        }
    }
}

private fun formatWallClock(): String {
    val fmt = SimpleDateFormat("HH:mm", Locale.getDefault())
    return fmt.format(Date())
}

fun formatTimeSec(seconds: Double): String {
    val total = seconds.toInt().coerceAtLeast(0)
    val hrs = total / 3600
    val mins = (total % 3600) / 60
    val secs = total % 60
    return if (hrs > 0) {
        String.format("%d:%02d:%02d", hrs, mins, secs)
    } else {
        String.format("%d:%02d", mins, secs)
    }
}

// Hands the video off to a receiver through the output sheet; the glyph says whether one is connected, and a ring
// turns while one connects or reconnects. The sheet points at the button, from its bounds in the window.
@Composable
private fun CastButton(viewModel: PlayerViewModel) {
    var anchor by remember { mutableStateOf<Rect?>(null) }
    val connected = viewModel.castPhase == TargetPhase.CONNECTED
    Box(contentAlignment = Alignment.Center) {
        IconButton(
            onClick = { anchor?.let(viewModel::openOutputSheet) },
            modifier = Modifier
                .size(40.dp)
                .onGloballyPositioned { coordinates ->
                    val bounds = coordinates.boundsInWindow()
                    anchor = Rect(bounds.left.roundToInt(), bounds.top.roundToInt(), bounds.right.roundToInt(), bounds.bottom.roundToInt())
                },
        ) {
            Icon(
                imageVector = if (connected) Icons.Default.CastConnected else Icons.Default.Cast,
                // Joined as React Native joins the header button's label and value: "Cast button, Connected".
                contentDescription = "${viewModel.castButtonLabel}, ${viewModel.castButtonState}",
                tint = if (connected) PlayerAccentColor else Color.White,
            )
        }
        if (viewModel.castPhase == TargetPhase.CONNECTING) {
            CircularProgressIndicator(modifier = Modifier.size(32.dp), strokeWidth = 2.dp, color = Color.White)
        }
    }
}
