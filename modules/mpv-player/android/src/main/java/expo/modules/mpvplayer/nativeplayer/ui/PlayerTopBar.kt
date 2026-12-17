package expo.modules.mpvplayer.nativeplayer.ui

import android.graphics.Rect
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.AspectRatio
import androidx.compose.material.icons.filled.BatteryAlert
import androidx.compose.material.icons.filled.BatteryChargingFull
import androidx.compose.material.icons.filled.BatteryFull
import androidx.compose.material.icons.filled.BatteryStd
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
import androidx.compose.ui.platform.LocalContext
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
    val context = LocalContext.current
    var clockText by remember { mutableStateOf(formatWallClock()) }
    var batteryState by remember { mutableStateOf<BatteryStatus?>(null) }
    var throughputText by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        while (true) {
            clockText = formatWallClock()
            batteryState = readBatteryStatus(context)
            delay(15_000L)
        }
    }

    LaunchedEffect(viewModel, compact) {
        if (compact) return@LaunchedEffect
        while (true) {
            throughputText = formatLiveThroughput(viewModel.technicalInfo())
            delay(2_000L)
        }
    }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 6.dp)
    ) {
        // Left: Back arrow + HW+/TC badge + SyncPlay badge
        Row(
            modifier = Modifier.align(Alignment.CenterStart),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            IconButton(
                onClick = { viewModel.close() },
                modifier = Modifier
                    .size(42.dp)
                    .clip(CircleShape)
                    .background(PlayerPillBackground)
                    .border(0.5.dp, PlayerPillBorder, CircleShape)
            ) {
                Icon(
                    imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                    contentDescription = viewModel.strings.get("close", "Close"),
                    tint = PlayerTextPrimary
                )
            }

            viewModel.playMethod?.let { method ->
                val badge = if (method == "Transcode") "TC" else "HW+"
                Text(
                    text = badge,
                    color = PlayerTextPrimary,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(PlayerPillBackground)
                        .border(0.5.dp, PlayerPillBorder, RoundedCornerShape(6.dp))
                        .padding(horizontal = 6.dp, vertical = 2.dp)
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

        // Center: Hills-style live wall clock, throughput/bitrate, and system battery (hidden on narrow portrait)
        if (!compact) {
            Row(
                modifier = Modifier.align(Alignment.Center),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = clockText,
                    color = Color.White.copy(alpha = 0.92f),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold
                )
                throughputText?.let { rate ->
                    Text(
                        text = rate,
                        color = Color.White.copy(alpha = 0.78f),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium
                    )
                }
                batteryState?.let { battery ->
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        val icon = when {
                            battery.isCharging -> Icons.Default.BatteryChargingFull
                            battery.percent <= 20 -> Icons.Default.BatteryAlert
                            battery.percent >= 85 -> Icons.Default.BatteryFull
                            else -> Icons.Default.BatteryStd
                        }
                        val tint = when {
                            battery.isCharging -> Color(0xFF86EFAC)
                            battery.percent <= 20 -> Color(0xFFFCA5A5)
                            else -> Color.White.copy(alpha = 0.85f)
                        }
                        Icon(
                            imageVector = icon,
                            contentDescription = null,
                            tint = tint,
                            modifier = Modifier.size(15.dp)
                        )
                        Text(
                            text = "${battery.percent}%",
                            color = Color.White.copy(alpha = 0.85f),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Medium
                        )
                    }
                }
            }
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

private data class BatteryStatus(val percent: Int, val isCharging: Boolean)

private fun readBatteryStatus(context: android.content.Context): BatteryStatus? {
    return try {
        val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
            ?: return null
        val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
        val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, -1)
        if (level < 0 || scale <= 0) return null
        val percent = ((level * 100f) / scale).roundToInt().coerceIn(0, 100)
        val status = intent.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
        val charging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
            status == BatteryManager.BATTERY_STATUS_FULL
        BatteryStatus(percent = percent, isCharging = charging)
    } catch (_: Throwable) {
        null
    }
}

private fun formatLiveThroughput(info: Map<String, Any>): String? {
    val cacheSpeed = (info["cacheSpeed"] as? Number)?.toDouble() ?: 0.0
    if (cacheSpeed > 0.0) {
        val mbps = cacheSpeed / (1024.0 * 1024.0)
        return if (mbps >= 1.0) {
            String.format(Locale.US, "%.1f MB/s", mbps)
        } else {
            String.format(Locale.US, "%.0f KB/s", cacheSpeed / 1024.0)
        }
    }
    val bitrate = (info["videoBitrate"] as? Number)?.toDouble() ?: 0.0
    if (bitrate > 0.0) {
        return if (bitrate >= 1_000_000.0) {
            String.format(Locale.US, "%.1f Mbps", bitrate / 1_000_000.0)
        } else {
            String.format(Locale.US, "%.0f kbps", bitrate / 1_000.0)
        }
    }
    return null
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
