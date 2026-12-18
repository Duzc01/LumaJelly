package expo.modules.mpvplayer.nativeplayer.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import expo.modules.mpvplayer.nativeplayer.PlayerViewModel
import expo.modules.mpvplayer.nativeplayer.SkipIntroOutroRecord
import java.util.Locale
import kotlin.math.roundToInt

private const val MAX_INTRO_SEC = 600
private const val MAX_OUTRO_SEC = 300

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SkipIntroOutroSheet(
    viewModel: PlayerViewModel,
    onDismiss: () -> Unit
) {
    val isLandscape = LocalConfiguration.current.let { it.screenWidthDp > it.screenHeightDp }
    val title = viewModel.str("skipIntroOutro", "Skip Intro/Outro")

    if (isLandscape) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color(0x6B04070C))
                .pointerInput(Unit) { detectTapGestures { onDismiss() } }
                .windowInsetsPadding(WindowInsets.displayCutout)
                .padding(12.dp)
        ) {
            Column(
                modifier = Modifier
                    .align(Alignment.CenterEnd)
                    .width(348.dp)
                    .fillMaxHeight()
                    .clip(RoundedCornerShape(16.dp))
                    .background(PlayerPopoverSurface)
                    .border(PlayerPillBorderWidth, PlayerPillBorder, RoundedCornerShape(16.dp))
                    .pointerInput(Unit) { detectTapGestures { } }
                    .padding(horizontal = 14.dp, vertical = 12.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(title, color = PlayerTextPrimary, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                    IconButton(onClick = onDismiss, modifier = Modifier.size(32.dp)) {
                        Icon(Icons.Default.Close, contentDescription = null, tint = PlayerTextSecondary, modifier = Modifier.size(18.dp))
                    }
                }
                SkipIntroOutroContent(viewModel = viewModel, modifier = Modifier.weight(1f))
            }
        }
        return
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = PlayerPopoverSurface,
        contentColor = PlayerTextPrimary
    ) {
        Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
            Text(
                text = title,
                color = PlayerTextPrimary,
                fontSize = 18.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.padding(bottom = 12.dp)
            )
            SkipIntroOutroContent(viewModel = viewModel, modifier = Modifier.fillMaxWidth())
            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}

@Composable
private fun SkipIntroOutroContent(viewModel: PlayerViewModel, modifier: Modifier = Modifier) {
    val cfg = viewModel.skipIntroOutro
    val currentSec = viewModel.displayPosition.takeIf { it.isFinite() && it >= 0.0 }?.roundToInt() ?: 0
    val remainingSec = if (viewModel.duration.isFinite() && viewModel.duration > 0.0) {
        (viewModel.duration - viewModel.displayPosition).coerceAtLeast(0.0).roundToInt()
    } else null

    fun patch(block: SkipIntroOutroRecord.() -> Unit) {
        viewModel.updateSkipIntroOutro(
            SkipIntroOutroRecord().apply {
                skipIntro = cfg.skipIntro
                introStartSec = cfg.introStartSec
                introEndSec = cfg.introEndSec
                skipOutro = cfg.skipOutro
                outroDurationSec = cfg.outroDurationSec
                skipMode = cfg.skipMode
                block()
            }
        )
    }

    Column(
        modifier = modifier.verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        SkipToggleRow(
            label = viewModel.str("skipIntro", "Skip Intro"),
            checked = cfg.skipIntro,
            onCheckedChange = { patch { skipIntro = it } }
        )
        if (cfg.skipIntro) {
            SkipTimeCard(
                label = viewModel.str("introStartTime", "Intro start time"),
                valueSec = cfg.introStartSec,
                maxSec = MAX_INTRO_SEC,
                setFromLabel = viewModel.str("setCurrentPosition", "Set to current position"),
                canSetFrom = viewModel.duration > 0.0,
                onSetFrom = { patch { introStartSec = currentSec.coerceIn(0, MAX_INTRO_SEC) } },
                onChange = { next -> patch { introStartSec = next } }
            )
            SkipTimeCard(
                label = viewModel.str("introEndTime", "Intro end time"),
                valueSec = cfg.introEndSec,
                maxSec = MAX_INTRO_SEC,
                setFromLabel = viewModel.str("setCurrentPosition", "Set to current position"),
                canSetFrom = viewModel.duration > 0.0,
                onSetFrom = { patch { introEndSec = currentSec.coerceIn(0, MAX_INTRO_SEC) } },
                onChange = { next -> patch { introEndSec = next } }
            )
            if (cfg.introStartSec >= cfg.introEndSec) {
                Text(
                    text = viewModel.str("introInvalidRange", "Intro end time must be after start time"),
                    color = PlayerDangerTint,
                    fontSize = 12.sp,
                    modifier = Modifier.padding(horizontal = 4.dp)
                )
            }
        }

        SkipToggleRow(
            label = viewModel.str("skipOutro", "Skip Outro"),
            checked = cfg.skipOutro,
            onCheckedChange = { patch { skipOutro = it } }
        )
        if (cfg.skipOutro) {
            SkipTimeCard(
                label = viewModel.str("outroDuration", "Outro duration"),
                valueSec = cfg.outroDurationSec,
                maxSec = MAX_OUTRO_SEC,
                setFromLabel = viewModel.str("setRemainingTime", "Set to remaining time"),
                canSetFrom = remainingSec != null,
                onSetFrom = { remainingSec?.let { rem -> patch { outroDurationSec = rem.coerceIn(0, MAX_OUTRO_SEC) } } },
                onChange = { next -> patch { outroDurationSec = next } }
            )
        }

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(viewModel.str("skipMode", "Skip mode"), color = PlayerTextSecondary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SkipModeOption(
                    label = viewModel.str("skipModeButton", "Show skip button"),
                    selected = cfg.skipMode != "auto",
                    onClick = { patch { skipMode = "ask" } },
                    modifier = Modifier.weight(1f)
                )
                SkipModeOption(
                    label = viewModel.str("skipModeAuto", "Auto skip"),
                    selected = cfg.skipMode == "auto",
                    onClick = { patch { skipMode = "auto" } },
                    modifier = Modifier.weight(1f)
                )
            }
        }

        Box(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .background(PlayerPillBackground)
                .border(PlayerPillBorderWidth, PlayerPillBorder, RoundedCornerShape(10.dp))
                .clickable { viewModel.updateSkipIntroOutro(SkipIntroOutroRecord()) }
                .padding(vertical = 10.dp),
            contentAlignment = Alignment.Center
        ) {
            Text(viewModel.str("reset", "Reset"), color = PlayerTextSecondary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
        }
    }
}

@Composable
private fun SkipToggleRow(label: String, checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(PlayerPillBackground)
            .border(PlayerPillBorderWidth, PlayerPillBorder, RoundedCornerShape(12.dp))
            .padding(horizontal = 12.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(label, color = PlayerTextPrimary, fontSize = 14.sp, fontWeight = FontWeight.Medium)
        Switch(
            checked = checked,
            onCheckedChange = onCheckedChange,
            colors = SwitchDefaults.colors(
                checkedThumbColor = Color(0xFF10151B),
                checkedTrackColor = PlayerAccentColor,
                uncheckedThumbColor = PlayerTextSecondary,
                uncheckedTrackColor = PlayerTrackBackground
            )
        )
    }
}

@Composable
private fun SkipTimeCard(
    label: String,
    valueSec: Int,
    maxSec: Int,
    setFromLabel: String,
    canSetFrom: Boolean,
    onSetFrom: () -> Unit,
    onChange: (Int) -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(PlayerPillBackground)
            .border(PlayerPillBorderWidth, PlayerPillBorder, RoundedCornerShape(12.dp))
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text(label, color = PlayerTextSecondary, fontSize = 13.sp)
            Text(formatSkipClock(valueSec), color = PlayerTextPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
        }
        Slider(
            value = valueSec.toFloat(),
            onValueChange = { onChange(it.roundToInt().coerceIn(0, maxSec)) },
            valueRange = 0f..maxSec.toFloat(),
            colors = SliderDefaults.colors(
                thumbColor = PlayerAccentColor,
                activeTrackColor = PlayerAccentColor,
                inactiveTrackColor = PlayerTrackBackground
            )
        )
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf(-5, -1, 1, 5).forEach { delta ->
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(8.dp))
                        .background(PlayerPopoverSelected)
                        .clickable { onChange((valueSec + delta).coerceIn(0, maxSec)) }
                        .padding(vertical = 6.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(if (delta > 0) "+$delta" else "$delta", color = PlayerTextPrimary, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                }
            }
        }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(8.dp))
                .background(if (canSetFrom) PlayerPopoverSelected else Color.Transparent)
                .border(PlayerPillBorderWidth, PlayerPillBorder, RoundedCornerShape(8.dp))
                .clickable(enabled = canSetFrom, onClick = onSetFrom)
                .padding(horizontal = 10.dp, vertical = 7.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center
        ) {
            Icon(Icons.Default.Schedule, contentDescription = null, tint = if (canSetFrom) PlayerTextPrimary else PlayerIconDisabled, modifier = Modifier.size(14.dp))
            Spacer(modifier = Modifier.width(6.dp))
            Text(setFromLabel, color = if (canSetFrom) PlayerTextPrimary else PlayerIconDisabled, fontSize = 12.sp, fontWeight = FontWeight.Medium)
        }
    }
}

@Composable
private fun SkipModeOption(label: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .background(if (selected) PlayerAccentColor else PlayerPillBackground)
            .border(PlayerPillBorderWidth, if (selected) PlayerAccentColor else PlayerPillBorder, RoundedCornerShape(10.dp))
            .clickable(onClick = onClick)
            .padding(vertical = 9.dp, horizontal = 8.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = label,
            color = if (selected) Color(0xFF10151B) else PlayerTextPrimary,
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1
        )
    }
}

private fun formatSkipClock(totalSeconds: Int): String {
    val clamped = totalSeconds.coerceAtLeast(0)
    return String.format(Locale.US, "%02d:%02d", clamped / 60, clamped % 60)
}
