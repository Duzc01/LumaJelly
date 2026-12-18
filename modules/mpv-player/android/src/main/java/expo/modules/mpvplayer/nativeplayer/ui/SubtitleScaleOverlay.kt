package expo.modules.mpvplayer.nativeplayer.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Cancel
import androidx.compose.material3.Icon
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import expo.modules.mpvplayer.nativeplayer.PlayerViewModel
import java.util.Locale
import kotlinx.coroutines.delay
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Compact 2-row floating card mirroring JS `AndroidSubtitleScaleOverlay` (`DropdownView.tsx`):
 * header with title + live scale + conditional 1.0× reset chip + circular close,
 * followed by a single `A — Slider — A` row.
 */
@Composable
fun SubtitleScaleOverlay(viewModel: PlayerViewModel) {
    LaunchedEffect(viewModel.subtitleScaleOverlayActivity) {
        delay(5_000)
        viewModel.showSubtitleScaleOverlay = false
        viewModel.scheduleAutoHide()
    }

    val dismiss = {
        viewModel.showSubtitleScaleOverlay = false
        viewModel.scheduleAutoHide()
    }
    val locked = viewModel.subtitleScaleLocked
    val scaleLabel = String.format(Locale.US, "%.1f×", viewModel.subtitleScale)

    val screenWidth = LocalConfiguration.current.screenWidthDp.dp
    val availableWidth = (screenWidth - 28.dp).coerceAtLeast(0.dp)
    val maxCardWidth = minOf(460.dp, availableWidth)
    val minCardWidth = minOf(320.dp, maxCardWidth)
    val cardWidth = (screenWidth * 0.56f).coerceIn(minCardWidth, maxCardWidth)
    val shape = RoundedCornerShape(16.dp)

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color(0x5C04070C)) // rgba(4, 7, 12, 0.36)
                .pointerInput(Unit) { detectTapGestures { dismiss() } }
        )
        Box(
            modifier = Modifier
                .fillMaxSize()
                .windowInsetsPadding(WindowInsets.safeDrawing)
                .padding(horizontal = 14.dp, vertical = 0.dp)
                .padding(top = 56.dp, bottom = 20.dp),
            contentAlignment = Alignment.TopCenter
        ) {
            Column(
                modifier = Modifier
                    .width(cardWidth)
                    .pointerInput(Unit) {}
                    .shadow(14.dp, shape, clip = false)
                    .clip(shape)
                    .background(PlayerPopoverSurface)
                    .border(PlayerPillBorderWidth, PlayerPillBorder, shape)
                    .padding(start = 24.dp, end = 24.dp, top = 16.dp, bottom = 24.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = viewModel.str("subtitleSize", "Subtitle Size"),
                        color = PlayerTextPrimary,
                        fontSize = 20.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f).padding(end = 8.dp)
                    )
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Text(
                            text = scaleLabel,
                            color = Color(0xFFD4D4D8),
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Medium
                        )
                        if (!locked && abs(viewModel.subtitleScale - 1.0) > 0.05) {
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(Color.White.copy(alpha = 0.12f))
                                    .clickable {
                                        viewModel.setSubtitleScale(1.0)
                                        viewModel.subtitleScaleOverlayActivity++
                                    }
                                    .padding(horizontal = 8.dp, vertical = 3.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = "1.0×",
                                    color = PlayerTextPrimary,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                        }
                        Box(
                            modifier = Modifier
                                .size(32.dp)
                                .clickable(onClick = dismiss),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Default.Cancel,
                                contentDescription = viewModel.str("close", "Close"),
                                tint = Color(0xFFD4D4D8),
                                modifier = Modifier.size(24.dp)
                            )
                        }
                    }
                }

                Box(modifier = Modifier.size(24.dp))

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .alpha(if (locked) 0.5f else 1f),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "A",
                        color = PlayerTextPrimary,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Medium
                    )
                    Slider(
                        value = viewModel.subtitleScale.toFloat(),
                        enabled = !locked,
                        onValueChange = { value ->
                            viewModel.setSubtitleScale((value * 10).roundToInt() / 10.0)
                            viewModel.subtitleScaleOverlayActivity++
                        },
                        valueRange = 0.1f..3.0f,
                        steps = 28,
                        colors = SliderDefaults.colors(
                            thumbColor = Color.White,
                            activeTrackColor = Color.White,
                            inactiveTrackColor = Color.White.copy(alpha = 0.22f)
                        ),
                        modifier = Modifier.weight(1f).padding(horizontal = 16.dp)
                    )
                    Text(
                        text = "A",
                        color = PlayerTextPrimary,
                        fontSize = 20.sp,
                        fontWeight = FontWeight.Medium
                    )
                }
            }
        }
    }
}
