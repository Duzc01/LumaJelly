package expo.modules.mpvplayer.nativeplayer.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.calculateStartPadding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.max
import androidx.compose.ui.unit.sp
import expo.modules.mpvplayer.nativeplayer.PlayerConstants
import expo.modules.mpvplayer.nativeplayer.PlayerViewModel
import java.util.Locale
import kotlinx.coroutines.delay

private val TechInfoSurface = Color(0xE0161B23) // rgba(22, 27, 35, 0.88) — matches JS TechnicalInfoOverlay

/**
 * The panel where the local touch player draws it: top-left under the top bar, mirroring JS `TechnicalInfoOverlay`
 * so the center video stays unobstructed. The remote screen draws its compact card over the artwork instead.
 */
@Composable
fun TechnicalInfoLayer(viewModel: PlayerViewModel) {
    if (!viewModel.showTechnicalInfo || !viewModel.capabilities.technicalInfo) return
    val layoutDirection = LocalLayoutDirection.current
    val safe = WindowInsets.safeDrawing.asPaddingValues()
    val startPad = max(safe.calculateStartPadding(layoutDirection), PlayerEdgeHorizontalMin)
    val topPad = max(safe.calculateTopPadding(), 8.dp) + 72.dp

    Box(
        modifier = Modifier
            .fillMaxSize()
            .padding(start = startPad, top = topPad, end = 16.dp, bottom = 16.dp),
        contentAlignment = Alignment.TopStart
    ) {
        LocalTechnicalInfoBox(viewModel = viewModel)
    }
}

@Composable
private fun LocalTechnicalInfoBox(viewModel: PlayerViewModel) {
    var techInfo by remember { mutableStateOf<Map<String, Any>>(emptyMap()) }
    val fromJs = viewModel.capabilities.technicalInfoFromJs

    DisposableEffect(Unit) {
        viewModel.technicalInfoShown(true)
        onDispose { viewModel.technicalInfoShown(false) }
    }
    LaunchedEffect(fromJs) {
        while (!fromJs) {
            techInfo = viewModel.technicalInfo()
            delay(2000L)
        }
    }

    val shape = RoundedCornerShape(12.dp)
    Column(
        modifier = Modifier
            .widthIn(min = 150.dp, max = 320.dp)
            .clip(shape)
            .background(TechInfoSurface)
            .border(PlayerPillBorderWidth, PlayerPillBorder, shape)
            .padding(horizontal = 12.dp, vertical = 9.dp)
    ) {
        if (fromJs) {
            viewModel.technicalLines.forEach { (label, value) ->
                CompactMonoLine("$label: $value")
            }
        } else {
            viewModel.playMethod?.let { method ->
                CompactMonoLine(
                    text = playMethodLabel(method),
                    color = playMethodColor(method)
                )
            }
            if (viewModel.transcodeReasons.isNotEmpty()) {
                CompactMonoLine(
                    text = viewModel.transcodeReasons.joinToString(", "),
                    color = Color(0xFFFBBF24),
                    fontSize = 10.sp
                )
            }
            val w = techInfo["videoWidth"]
            val h = techInfo["videoHeight"]
            if (w != null && h != null) {
                val hdr = techInfo["hdrFormat"]?.toString()?.takeIf { it.isNotBlank() && it != "SDR" }
                CompactMonoLine("${w}x${h}${if (hdr != null) " $hdr" else ""}")
            }
            techInfo["videoCodec"]?.let { codec ->
                val fps = (techInfo["fps"] as? Number)?.toDouble()
                val fpsSuffix = if (fps != null && fps > 0) " @ ${formatFps(fps)} fps" else ""
                CompactMonoLine("Video: ${codec.toString().uppercase(Locale.US)}$fpsSuffix")
            }
            techInfo["audioCodec"]?.let { codec ->
                CompactMonoLine("Audio: ${codec.toString().uppercase(Locale.US)}")
            }
            val videoBr = (techInfo["videoBitrate"] as? Number)?.toDouble()
            val audioBr = (techInfo["audioBitrate"] as? Number)?.toDouble()
            val br = videoBr?.takeIf { it > 0 } ?: audioBr?.takeIf { it > 0 }
            if (br != null) {
                CompactMonoLine("Bitrate: ${formatBitrate(br)}")
            }
            (techInfo["cacheSeconds"] as? Number)?.toDouble()?.let { secs ->
                CompactMonoLine(String.format(Locale.US, "Buffer: %.1f s", secs))
            }
            val vo = techInfo["voDriver"]?.toString()
            val hwdec = techInfo["hwdec"]?.toString()
            if (vo != null) {
                CompactMonoLine("VO: $vo${if (!hwdec.isNullOrBlank()) " / $hwdec" else ""}")
            } else {
                techInfo["decoderName"]?.let { dec ->
                    val type = techInfo["decoderType"]?.toString()
                    CompactMonoLine("Decoder: $dec${if (!type.isNullOrBlank()) " ($type)" else ""}")
                }
            }
            (techInfo["estimatedVfFps"] as? Number)?.toDouble()?.let { vfFps ->
                CompactMonoLine(String.format(Locale.US, "Output FPS: %.2f", vfFps))
            }
            val dropped = (techInfo["droppedFrames"] as? Number)?.toInt() ?: 0
            if (dropped > 0) {
                CompactMonoLine("Dropped: $dropped", color = Color(0xFFFF9800))
            }
        }
    }
}

@Composable
private fun CompactMonoLine(
    text: String,
    color: Color = Color.White,
    fontSize: TextUnit = 12.sp
) {
    Text(
        text = text,
        color = color,
        fontSize = fontSize,
        lineHeight = 18.sp,
        fontFamily = FontFamily.Monospace
    )
}

private fun playMethodLabel(method: String): String = when (method) {
    "DirectPlay" -> "Direct Play"
    "DirectStream" -> "Direct Stream"
    "Transcode" -> "Transcode"
    else -> method
}

private fun playMethodColor(method: String): Color = when (method) {
    "DirectPlay" -> Color(0xFF4ADE80)
    "DirectStream" -> Color(0xFF60A5FA)
    "Transcode" -> Color(0xFFFBBF24)
    else -> Color.White
}

private fun formatFps(fps: Double): String = when {
    kotlin.math.abs(fps - 23.976) < 0.01 -> "23.976"
    kotlin.math.abs(fps - 29.97) < 0.01 -> "29.97"
    kotlin.math.abs(fps - 59.94) < 0.01 -> "59.94"
    fps % 1.0 == 0.0 -> fps.toInt().toString()
    else -> String.format(Locale.US, "%.2f", fps)
}

private fun formatBitrate(bps: Double): String = when {
    bps >= 1_000_000 -> String.format(Locale.US, "%.1f Mbps", bps / 1_000_000.0)
    else -> String.format(Locale.US, "%.0f kbps", bps / 1_000.0)
}

@Composable
fun TechnicalInfoOverlay(
    viewModel: PlayerViewModel,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    // The remote screen's, over the artwork: tighter, and its lines scroll when the artwork is shorter than they are.
    compact: Boolean = false,
    // False when the caller says the panel opened and closed itself: one that moves between slots remounts.
    reportsShown: Boolean = true,
) {
    var techInfo by remember { mutableStateOf<Map<String, Any>>(emptyMap()) }
    val fromJs = viewModel.capabilities.technicalInfoFromJs

    // A remote panel asks JS for its lines while it is shown; a local one reads its engine.
    DisposableEffect(Unit) {
        if (reportsShown) viewModel.technicalInfoShown(true)
        onDispose { if (reportsShown) viewModel.technicalInfoShown(false) }
    }
    LaunchedEffect(fromJs) {
        while (!fromJs) {
            techInfo = viewModel.technicalInfo()
            delay(1000L)
        }
    }

    Box(
        modifier = modifier
            .clip(RoundedCornerShape(16.dp))
            .background(Color.Black.copy(alpha = 0.85f))
            .padding(if (compact) 10.dp else 16.dp)
            .width(PlayerConstants.TECHNICAL_INFO_WIDTH_DP.dp)
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = viewModel.strings.get("technicalInfo", "Technical Info"),
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                    fontSize = if (compact) 13.sp else 15.sp,
                    // Measured after the close button: on a small card the title wraps, the button keeps its size.
                    modifier = Modifier.weight(1f, fill = false)
                )
                IconButton(
                    onClick = onDismiss,
                    modifier = Modifier.size(if (compact) 24.dp else 28.dp)
                ) {
                    Icon(Icons.Default.Close, contentDescription = viewModel.strings.get("close", "Close"), tint = Color.White, modifier = Modifier.size(if (compact) 14.dp else 16.dp))
                }
            }

            HorizontalDivider(modifier = Modifier.padding(vertical = if (compact) 4.dp else 8.dp), color = Color.White.copy(alpha = 0.2f))

            if (fromJs) {
                Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState())) {
                    viewModel.technicalLines.forEach { (label, value) -> TechInfoRow(label, value, compact) }
                }
            } else {
                TechInfoRow("Video Codec", techInfo["videoCodec"]?.toString() ?: "N/A")
                val w = techInfo["videoWidth"]
                val h = techInfo["videoHeight"]
                if (w != null && h != null) {
                    TechInfoRow("Resolution", "${w}x${h}")
                }
                techInfo["fps"]?.let { TechInfoRow("FPS", String.format("%.2f", it)) }
                techInfo["estimatedVfFps"]?.let { TechInfoRow("Render FPS", String.format("%.2f", it)) }
                techInfo["videoBitrate"]?.let { TechInfoRow("Video Bitrate", "${(it as Number).toInt() / 1000} kbps") }
                techInfo["audioCodec"]?.let { TechInfoRow("Audio Codec", it.toString()) }
                techInfo["audioBitrate"]?.let { TechInfoRow("Audio Bitrate", "${(it as Number).toInt() / 1000} kbps") }
                techInfo["hwdec"]?.let { TechInfoRow("Decoder", it.toString()) }
                techInfo["decoderName"]?.let { TechInfoRow("Decoder", it.toString()) }
                techInfo["decoderType"]?.let { TechInfoRow("Decode", it.toString()) }
                techInfo["hdrFormat"]?.let { TechInfoRow("HDR", it.toString()) }
                techInfo["voDriver"]?.let { TechInfoRow("VO Driver", it.toString()) }
                techInfo["cacheSeconds"]?.let { TechInfoRow("Buffer", String.format("%.1f s", it)) }
                techInfo["droppedFrames"]?.let { TechInfoRow("Dropped Frames", it.toString()) }
                techInfo["primaries"]?.let { TechInfoRow("Primaries", it.toString()) }
                techInfo["gamma"]?.let { TechInfoRow("Gamma", it.toString()) }
            }
        }
    }
}

/**
 * How a line shares the panel's width, label then value. Compact, over a narrow artwork, by weight: a long label
 * wraps rather than leave its value a word per line. Otherwise null: the local player's panel and the TV's keep the
 * line they always had.
 */
internal fun techInfoRowWeights(compact: Boolean): Pair<Float, Float>? =
    if (compact) PlayerConstants.REMOTE_TECHNICAL_INFO_LABEL_SHARE.let { it.toFloat() to (1 - it).toFloat() } else null

@Composable
private fun TechInfoRow(label: String, value: String, compact: Boolean = false) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = if (compact) 1.dp else 3.dp),
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        val lineHeight = if (compact) 15.sp else TextUnit.Unspecified
        val weights = techInfoRowWeights(compact)
        Text(
            text = label,
            color = Color.White.copy(alpha = 0.6f),
            fontSize = 12.sp,
            lineHeight = lineHeight,
            modifier = weights?.let { Modifier.weight(it.first, fill = false) } ?: Modifier,
        )
        Text(
            text = value,
            color = Color.White,
            fontSize = 12.sp,
            lineHeight = lineHeight,
            fontFamily = FontFamily.Monospace,
            fontWeight = FontWeight.Medium,
            textAlign = if (weights != null) TextAlign.End else null,
            modifier = weights?.let { Modifier.weight(it.second).padding(start = 8.dp) } ?: Modifier,
        )
    }
}
