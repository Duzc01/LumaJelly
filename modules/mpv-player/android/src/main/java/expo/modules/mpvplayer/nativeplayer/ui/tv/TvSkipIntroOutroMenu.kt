package expo.modules.mpvplayer.nativeplayer.ui.tv

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.tv.material3.Border
import androidx.tv.material3.Button
import androidx.tv.material3.ButtonDefaults
import androidx.tv.material3.Text
import expo.modules.mpvplayer.nativeplayer.PlayerViewModel
import expo.modules.mpvplayer.nativeplayer.SkipIntroOutroRecord
import java.util.Locale

private const val TV_MAX_INTRO_SEC = 600
private const val TV_MAX_OUTRO_SEC = 300

@Composable
internal fun TvSkipIntroOutroMenu(viewModel: PlayerViewModel) {
    val config = viewModel.skipIntroOutro
    val firstFocus = remember { FocusRequester() }
    val currentSec = viewModel.displayPosition.takeIf { it.isFinite() && it >= 0.0 }?.toInt() ?: 0
    val durationSec = viewModel.duration.takeIf { it.isFinite() && it > 0.0 }?.toInt() ?: 0
    val remainingSec = (durationSec - currentSec).coerceAtLeast(0)
    val hasCustomConfig =
        config.skipIntro || config.skipOutro || config.skipMode == "auto" ||
            config.introStartSec != 0 || config.introEndSec != 90 || config.outroDurationSec != 90

    LaunchedEffect(viewModel.tvControlsFocusRestoreTick) {
        withFrameNanos { }
        if (!runCatching { firstFocus.requestFocus() }.getOrDefault(false)) {
            withFrameNanos { }
            runCatching { firstFocus.requestFocus() }
        }
    }

    fun patch(update: SkipIntroOutroRecord.() -> Unit) {
        viewModel.updateSkipIntroOutro(
            SkipIntroOutroRecord().apply {
                skipIntro = config.skipIntro
                introStartSec = config.introStartSec
                introEndSec = config.introEndSec
                skipOutro = config.skipOutro
                outroDurationSec = config.outroDurationSec
                skipMode = config.skipMode
                update()
            }
        )
    }

    LazyColumn(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        contentPadding = PaddingValues(bottom = 20.dp)
    ) {
        item {
            TvMenuRow(
                label = viewModel.str("skipIntro", "Skip Intro"),
                selected = config.skipIntro,
                onClick = { patch { skipIntro = !config.skipIntro } },
                modifier = Modifier.focusRequester(firstFocus)
            )
        }

        if (config.skipIntro) {
            item {
                TvSkipTimeCard(
                    label = viewModel.str("introStartTime", "Intro start time"),
                    valueSec = config.introStartSec,
                    maxSec = TV_MAX_INTRO_SEC,
                    setFromLabel = viewModel.str("setCurrentPosition", "Set to current position"),
                    canSetFrom = true,
                    onSetFrom = { patch { introStartSec = currentSec.coerceIn(0, TV_MAX_INTRO_SEC) } },
                    onChange = { nextSec -> patch { introStartSec = nextSec } }
                )
            }
            item {
                TvSkipTimeCard(
                    label = viewModel.str("introEndTime", "Intro end time"),
                    valueSec = config.introEndSec,
                    maxSec = TV_MAX_INTRO_SEC,
                    setFromLabel = viewModel.str("setIntroEnd", viewModel.str("setCurrentPosition", "Set to intro end")),
                    canSetFrom = true,
                    onSetFrom = { patch { introEndSec = currentSec.coerceIn(0, TV_MAX_INTRO_SEC) } },
                    onChange = { nextSec -> patch { introEndSec = nextSec } }
                )
            }
            if (config.introStartSec >= config.introEndSec) {
                item {
                    Text(
                        text = viewModel.str("introInvalidRange", "Intro end time must be after start time"),
                        color = Color(0xFFF87171),
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Medium,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                    )
                }
            }
        }

        item {
            HorizontalDivider(
                thickness = 0.75.dp,
                color = TvPalette.Divider,
                modifier = Modifier.padding(vertical = 4.dp)
            )
        }

        item {
            TvMenuRow(
                label = viewModel.str("skipOutro", "Skip Outro"),
                selected = config.skipOutro,
                onClick = { patch { skipOutro = !config.skipOutro } }
            )
        }

        if (config.skipOutro) {
            item {
                TvSkipTimeCard(
                    label = viewModel.str("outroDuration", "Outro duration"),
                    valueSec = config.outroDurationSec,
                    maxSec = TV_MAX_OUTRO_SEC,
                    setFromLabel = viewModel.str("setRemainingTime", "Set to remaining time"),
                    canSetFrom = durationSec > 0,
                    onSetFrom = { patch { outroDurationSec = remainingSec.coerceIn(0, TV_MAX_OUTRO_SEC) } },
                    onChange = { nextSec -> patch { outroDurationSec = nextSec } }
                )
            }
        }

        item {
            HorizontalDivider(
                thickness = 0.75.dp,
                color = TvPalette.Divider,
                modifier = Modifier.padding(vertical = 4.dp)
            )
        }

        item {
            Text(
                text = viewModel.str("skipMode", "Skip mode"),
                color = TvPalette.OnSurfaceDim,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.padding(start = 8.dp, top = 2.dp, bottom = 2.dp)
            )
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                TvSkipChipButton(
                    label = viewModel.str("skipModeButton", "Show skip button"),
                    selected = config.skipMode != "auto",
                    onClick = { patch { skipMode = "ask" } },
                    modifier = Modifier.weight(1f)
                )
                TvSkipChipButton(
                    label = viewModel.str("skipModeAuto", "Auto skip"),
                    selected = config.skipMode == "auto",
                    onClick = { patch { skipMode = "auto" } },
                    modifier = Modifier.weight(1f)
                )
            }
        }

        if (hasCustomConfig) {
            item {
                TvMenuRow(
                    label = viewModel.str("reset", "Reset"),
                    selected = false,
                    onClick = { viewModel.updateSkipIntroOutro(SkipIntroOutroRecord()) }
                )
            }
        }
    }
}

@Composable
private fun TvSkipTimeCard(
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
            .clip(RoundedCornerShape(14.dp))
            .background(TvPalette.RowFill)
            .border(1.dp, TvPalette.Divider, RoundedCornerShape(14.dp))
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = label,
                color = TvPalette.OnSurfaceDim,
                fontSize = 15.sp,
                fontWeight = FontWeight.Medium
            )
            Text(
                text = formatSkipClock(valueSec),
                color = TvPalette.OnSurface,
                fontSize = 17.sp,
                fontWeight = FontWeight.Bold
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            listOf(-5 to "-5s", -1 to "-1s", 1 to "+1s", 5 to "+5s").forEach { (delta, stepLabel) ->
                TvSkipChipButton(
                    label = stepLabel,
                    onClick = { onChange((valueSec + delta).coerceIn(0, maxSec)) },
                    modifier = Modifier.weight(1f)
                )
            }
        }

        if (canSetFrom) {
            TvSkipChipButton(
                label = setFromLabel,
                onClick = onSetFrom,
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}

@Composable
private fun TvSkipChipButton(
    label: String,
    onClick: () -> Unit,
    selected: Boolean = false,
    modifier: Modifier = Modifier
) {
    Button(
        onClick = onClick,
        modifier = modifier,
        shape = ButtonDefaults.shape(shape = RoundedCornerShape(10.dp)),
        colors = ButtonDefaults.colors(
            containerColor = if (selected) TvPalette.RowSelected else Color.White.copy(alpha = 0.06f),
            contentColor = TvPalette.OnSurface,
            focusedContainerColor = TvPalette.FocusFill,
            focusedContentColor = TvPalette.OnFocus
        ),
        border = ButtonDefaults.border(
            border = Border(
                border = BorderStroke(
                    1.dp,
                    if (selected) Color.White.copy(alpha = 0.45f) else TvPalette.Hairline
                ),
                shape = RoundedCornerShape(10.dp)
            ),
            focusedBorder = Border(
                border = BorderStroke(2.dp, Color.White),
                shape = RoundedCornerShape(10.dp)
            )
        ),
        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp)
    ) {
        Text(
            text = label,
            fontSize = 14.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1
        )
    }
}

private fun formatSkipClock(seconds: Int): String {
    val safeSeconds = seconds.coerceAtLeast(0)
    val minutes = safeSeconds / 60
    val remainder = safeSeconds % 60
    return String.format(Locale.US, "%d:%02d", minutes, remainder)
}
