package expo.modules.mpvplayer.nativeplayer.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.BrightnessHigh
import androidx.compose.material.icons.filled.BrightnessLow
import androidx.compose.material.icons.filled.VolumeMute
import androidx.compose.material.icons.filled.VolumeOff
import androidx.compose.material.icons.filled.VolumeUp
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import expo.modules.mpvplayer.nativeplayer.BrightnessController
import expo.modules.mpvplayer.nativeplayer.PlayerViewModel
import expo.modules.mpvplayer.nativeplayer.SystemVolumeController
import kotlin.math.roundToInt

@Composable
fun BrightnessSliderView(viewModel: PlayerViewModel, controller: BrightnessController?) {
    val level = (controller?.brightness ?: 0.5f).coerceIn(0f, 1f)
    val percent = (level * 100f).roundToInt()

    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Text(
            text = "$percent%",
            color = PlayerTextPrimary,
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold
        )
        Box(
            modifier = Modifier
                .width(36.dp)
                .height(176.dp)
                .clip(RoundedCornerShape(18.dp))
                .background(PlayerPillBackground)
                .border(0.5.dp, PlayerPillBorder, RoundedCornerShape(18.dp)),
            contentAlignment = Alignment.BottomCenter
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .fillMaxHeight(level)
                    .clip(RoundedCornerShape(18.dp))
                    .background(PlayerTextPrimary.copy(alpha = 0.34f))
            )
            Column(
                modifier = Modifier.padding(bottom = 10.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Icon(
                    imageVector = if (level > 0.5f) Icons.Default.BrightnessHigh else Icons.Default.BrightnessLow,
                    contentDescription = "Brightness",
                    tint = PlayerTextPrimary,
                    modifier = Modifier.size(PlayerFeedbackIconSize)
                )
            }
        }
    }
}

@Composable
fun VolumeSliderView(viewModel: PlayerViewModel, controller: SystemVolumeController?) {
    val sysVol = (controller?.volume ?: 0.5f).coerceIn(0f, 1f)
    val isBoosted = viewModel.capabilities.decoderSettings && sysVol >= 0.99f && viewModel.volumeBoostPercent > 100
    val displayPercent = if (isBoosted) viewModel.volumeBoostPercent else (sysVol * 100f).roundToInt()
    val fillFraction = if (isBoosted) {
        ((viewModel.volumeBoostPercent - 100) / 100f).coerceIn(0.15f, 1f)
    } else {
        sysVol
    }
    val fillColor = if (isBoosted) {
        PlayerAccentColor.copy(alpha = 0.55f)
    } else {
        PlayerTextPrimary.copy(alpha = 0.34f)
    }

    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Text(
            text = "$displayPercent%",
            color = if (isBoosted) PlayerAccentColor else PlayerTextPrimary,
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold
        )
        Box(
            modifier = Modifier
                .width(36.dp)
                .height(176.dp)
                .clip(RoundedCornerShape(18.dp))
                .background(PlayerPillBackground)
                .border(0.5.dp, PlayerPillBorder, RoundedCornerShape(18.dp)),
            contentAlignment = Alignment.BottomCenter
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .fillMaxHeight(fillFraction)
                    .clip(RoundedCornerShape(18.dp))
                    .background(fillColor)
            )
            Column(
                modifier = Modifier.padding(bottom = 10.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                val icon = when {
                    sysVol <= 0.001f -> Icons.Default.VolumeOff
                    sysVol < 0.4f -> Icons.Default.VolumeMute
                    else -> Icons.Default.VolumeUp
                }
                Icon(
                    imageVector = icon,
                    contentDescription = "Volume",
                    tint = PlayerTextPrimary,
                    modifier = Modifier.size(PlayerFeedbackIconSize)
                )
            }
        }
    }
}
