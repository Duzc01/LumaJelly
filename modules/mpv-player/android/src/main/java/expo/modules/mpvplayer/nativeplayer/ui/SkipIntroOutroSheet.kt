package expo.modules.mpvplayer.nativeplayer.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.MyLocation
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import expo.modules.mpvplayer.nativeplayer.PlayerViewModel
import expo.modules.mpvplayer.nativeplayer.SkipIntroOutroRecord
import java.util.Locale
import kotlin.math.roundToInt

private const val MAX_INTRO_SEC = 600
private const val MAX_OUTRO_SEC = 300

@Composable
fun SkipIntroOutroSheet(
    viewModel: PlayerViewModel,
    onDismiss: () -> Unit
) {
    HillsSideDrawer(
        title = viewModel.str("skipIntroOutro", "Skip Intro/Outro"),
        closeContentDescription = viewModel.str("close", "Close"),
        onDismiss = onDismiss
    ) {
        SkipIntroOutroContent(
            viewModel = viewModel,
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
        )
    }
}

@Composable
private fun SkipIntroOutroContent(viewModel: PlayerViewModel, modifier: Modifier = Modifier) {
    val cfg = viewModel.skipIntroOutro
    val currentSec = viewModel.displayPosition.takeIf { it.isFinite() && it >= 0.0 }?.toInt() ?: 0
    val durationSec = viewModel.duration.takeIf { it.isFinite() && it > 0.0 }?.toInt() ?: 0
    val remainingSec = (durationSec - currentSec).coerceAtLeast(0)
    val hasCustomConfig =
        cfg.skipIntro || cfg.skipOutro || cfg.skipMode == "auto" ||
            cfg.introStartSec != 0 || cfg.introEndSec != 90 || cfg.outroDurationSec != 90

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
        modifier = modifier
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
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
                canSetFrom = true,
                onSetFrom = { patch { introStartSec = currentSec.coerceIn(0, MAX_INTRO_SEC) } },
                onChange = { next -> patch { introStartSec = next } }
            )
            SkipTimeCard(
                label = viewModel.str("introEndTime", "Intro end time"),
                valueSec = cfg.introEndSec,
                maxSec = MAX_INTRO_SEC,
                setFromLabel = viewModel.str("setIntroEnd", viewModel.str("setCurrentPosition", "Set to intro end")),
                canSetFrom = true,
                onSetFrom = { patch { introEndSec = currentSec.coerceIn(0, MAX_INTRO_SEC) } },
                onChange = { next -> patch { introEndSec = next } }
            )
            if (cfg.introStartSec >= cfg.introEndSec) {
                Text(
                    text = viewModel.str("introInvalidRange", "Intro end time must be after start time"),
                    color = Color(0xFFF87171),
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                    modifier = Modifier.padding(horizontal = 4.dp)
                )
            }
        }

        HorizontalDivider(thickness = 0.5.dp, color = PlayerPopoverDivider)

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
                canSetFrom = durationSec > 0,
                onSetFrom = { patch { outroDurationSec = remainingSec.coerceIn(0, MAX_OUTRO_SEC) } },
                onChange = { next -> patch { outroDurationSec = next } }
            )
        }

        HorizontalDivider(thickness = 0.5.dp, color = PlayerPopoverDivider)

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                text = viewModel.str("skipMode", "Skip mode"),
                color = PlayerTextPrimary,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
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

        if (hasCustomConfig) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 2.dp)
                    .height(34.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(Color.White.copy(alpha = 0.07f))
                    .clickable { viewModel.updateSkipIntroOutro(SkipIntroOutroRecord()) },
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = viewModel.str("reset", "Reset"),
                    color = PlayerTextSecondary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold
                )
            }
        }
    }
}

@Composable
private fun SkipToggleRow(label: String, checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 40.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(
            text = label,
            color = PlayerTextPrimary,
            fontSize = 14.sp,
            fontWeight = FontWeight.SemiBold
        )
        Switch(
            checked = checked,
            onCheckedChange = onCheckedChange,
            colors = SwitchDefaults.colors(
                checkedThumbColor = Color(0xFF101114),
                checkedTrackColor = Color.White.copy(alpha = 0.85f),
                uncheckedThumbColor = Color(0xFFE5E7EB),
                uncheckedTrackColor = Color.White.copy(alpha = 0.20f),
                uncheckedBorderColor = Color.Transparent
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
            .background(Color.White.copy(alpha = 0.05f))
            .border(0.5.dp, PlayerPillBorder, RoundedCornerShape(12.dp))
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = label,
                color = PlayerTextSecondary,
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium
            )
            Text(
                text = formatSkipClock(valueSec),
                color = PlayerTextPrimary,
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold
            )
        }

        // Single-row compact stepper + slider, matching JS SkipIntroOutroPanel.tsx
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            SkipStepButton("-5") { onChange((valueSec - 5).coerceIn(0, maxSec)) }
            SkipStepButton("-1") { onChange((valueSec - 1).coerceIn(0, maxSec)) }
            Slider(
                value = valueSec.toFloat(),
                onValueChange = { onChange(it.roundToInt().coerceIn(0, maxSec)) },
                valueRange = 0f..maxSec.toFloat(),
                colors = SliderDefaults.colors(
                    thumbColor = Color.White,
                    activeTrackColor = Color.White,
                    inactiveTrackColor = Color.White.copy(alpha = 0.22f)
                ),
                modifier = Modifier
                    .weight(1f)
                    .height(24.dp)
            )
            SkipStepButton("+1") { onChange((valueSec + 1).coerceIn(0, maxSec)) }
            SkipStepButton("+5") { onChange((valueSec + 5).coerceIn(0, maxSec)) }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(30.dp)
                .clip(RoundedCornerShape(9.dp))
                .background(Color.White.copy(alpha = 0.10f))
                .alpha(if (canSetFrom) 1f else 0.4f)
                .clickable(enabled = canSetFrom, onClick = onSetFrom)
                .padding(horizontal = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center
        ) {
            Icon(
                imageVector = Icons.Default.MyLocation,
                contentDescription = null,
                tint = PlayerTextPrimary,
                modifier = Modifier.size(14.dp)
            )
            Spacer(modifier = Modifier.width(6.dp))
            Text(
                text = setFromLabel,
                color = PlayerTextPrimary,
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun SkipStepButton(text: String, onClick: () -> Unit) {
    Box(
        modifier = Modifier
            .widthIn(min = 30.dp)
            .height(26.dp)
            .clip(RoundedCornerShape(8.dp))
            .background(Color.White.copy(alpha = 0.10f))
            .clickable(onClick = onClick)
            .padding(horizontal = 4.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = text,
            color = PlayerTextPrimary,
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1
        )
    }
}

@Composable
private fun SkipModeOption(label: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Box(
        modifier = modifier
            .heightIn(min = 36.dp)
            .clip(RoundedCornerShape(10.dp))
            .background(if (selected) Color.White else Color.White.copy(alpha = 0.08f))
            .border(
                PlayerPillBorderWidth,
                if (selected) Color.White else Color.Transparent,
                RoundedCornerShape(10.dp)
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 8.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = label,
            color = if (selected) Color(0xFF101114) else PlayerTextPrimary,
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

private fun formatSkipClock(totalSeconds: Int): String {
    val clamped = totalSeconds.coerceAtLeast(0)
    return String.format(Locale.US, "%02d:%02d", clamped / 60, clamped % 60)
}
