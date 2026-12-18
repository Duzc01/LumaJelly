package expo.modules.mpvplayer.nativeplayer.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.outlined.Download
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import expo.modules.mpvplayer.nativeplayer.PlayerViewModel
import expo.modules.mpvplayer.nativeplayer.SubtitleSearchResultRecord

private val SearchCardShape = RoundedCornerShape(18.dp)

/**
 * Centered floating modal card mirroring JS `SubtitleSearchPanel.tsx`:
 * dim backdrop, rounded Hills dark-glass card (max 460dp x 82%), horizontal language pill chips,
 * and clean downloadable result rows.
 */
@Composable
fun SubtitleSearchSheet(
    viewModel: PlayerViewModel,
    onDismiss: () -> Unit
) {
    val languages = viewModel.uiOptions.subtitleSearchLanguages
    val enabled = viewModel.downloadingResultId == null

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val screenMaxHeight = maxHeight
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color(0x8F000000)) // rgba(0, 0, 0, 0.56)
                .pointerInput(Unit) { detectTapGestures { onDismiss() } }
        )
        Box(
            modifier = Modifier
                .fillMaxSize()
                .windowInsetsPadding(WindowInsets.safeDrawing)
                .padding(20.dp),
            contentAlignment = Alignment.Center
        ) {
            val cardMaxHeight = (screenMaxHeight * 0.82f).coerceAtLeast(220.dp)
            Column(
                modifier = Modifier
                    .widthIn(max = 460.dp)
                    .fillMaxWidth()
                    .pointerInput(Unit) {}
                    .heightIn(max = cardMaxHeight)
                    .clip(SearchCardShape)
                    .background(Color(0xF5121318)) // rgba(18, 19, 24, 0.96)
                    .border(0.5.dp, PlayerPillBorder, SearchCardShape)
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                // Header: Title + Circular Close Button
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = viewModel.strings.get("searchSubtitles", "Search Subtitles"),
                        color = PlayerTextPrimary,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f).padding(end = 8.dp)
                    )
                    Box(
                        modifier = Modifier
                            .size(32.dp)
                            .clip(CircleShape)
                            .background(Color.White.copy(alpha = 0.08f))
                            .clickable(onClick = onDismiss),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Default.Close,
                            contentDescription = viewModel.str("close", "Close"),
                            tint = PlayerTextPrimary,
                            modifier = Modifier.size(16.dp)
                        )
                    }
                }

                // Horizontal language pill row (matches JS SubtitleSearchPanel.tsx)
                if (languages.isNotEmpty()) {
                    LazyRow(
                        modifier = Modifier.fillMaxWidth(),
                        contentPadding = PaddingValues(vertical = 2.dp),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        items(languages, key = { it.code }) { lang ->
                            val active = lang.code == viewModel.subtitleSearchLanguage
                            Box(
                                modifier = Modifier
                                    .clip(CircleShape)
                                    .background(if (active) Color.White else Color.White.copy(alpha = 0.08f))
                                    .clickable(enabled = enabled) {
                                        viewModel.searchSubtitles(lang.code)
                                    }
                                    .padding(horizontal = 11.dp, vertical = 5.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = lang.name,
                                    color = if (active) Color(0xFF101114) else PlayerTextSecondary,
                                    fontSize = 12.sp,
                                    fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                                    maxLines = 1
                                )
                            }
                        }
                    }
                }

                // Body based on state
                when (viewModel.subtitleSearchStatus) {
                    "searching" -> {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 140.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            CircularProgressIndicator(
                                color = PlayerTextPrimary,
                                modifier = Modifier.size(24.dp),
                                strokeWidth = 2.25.dp
                            )
                        }
                    }
                    "error" -> {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 140.dp)
                                .padding(horizontal = 12.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = viewModel.subtitleSearchError ?: viewModel.strings.get("searchFailed", "Search failed"),
                                color = PlayerTextSecondary,
                                fontSize = 13.sp,
                                textAlign = TextAlign.Center
                            )
                        }
                    }
                    else -> {
                        viewModel.subtitleSearchError?.let { message ->
                            Text(
                                text = message,
                                color = PlayerDangerTint,
                                fontSize = 12.sp
                            )
                        }
                        if (viewModel.subtitleSearchResults.isEmpty()) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 140.dp)
                                    .padding(horizontal = 12.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = viewModel.strings.get("noSubtitlesFound", "No subtitles found"),
                                    color = PlayerTextSecondary,
                                    fontSize = 13.sp,
                                    textAlign = TextAlign.Center
                                )
                            }
                        } else {
                            LazyColumn(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(max = 280.dp),
                                verticalArrangement = Arrangement.spacedBy(2.dp)
                            ) {
                                items(viewModel.subtitleSearchResults) { result ->
                                    SubtitleResultRow(
                                        result = result,
                                        enabled = enabled,
                                        isDownloading = (viewModel.downloadingResultId == result.id),
                                        onDownload = { viewModel.downloadSubtitle(result.id) }
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SubtitleResultRow(
    result: SubtitleSearchResultRecord,
    enabled: Boolean,
    isDownloading: Boolean,
    onDownload: () -> Unit
) {
    val meta = listOfNotNull(
        result.format?.takeIf { it.isNotBlank() }?.uppercase(),
        result.providerName.takeIf { it.isNotBlank() },
        if (result.isHashMatch) "Hash" else null,
    ).joinToString(" · ")
    val interactionSource = remember { MutableInteractionSource() }
    val pressed by interactionSource.collectIsPressedAsState()

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(if (pressed && enabled) Color.White.copy(alpha = 0.10f) else Color.Transparent)
            .clickable(
                interactionSource = interactionSource,
                indication = null,
                enabled = enabled,
                onClick = onDownload
            )
            .alpha(if (enabled || isDownloading) 1f else 0.5f)
            .padding(horizontal = 10.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(
                text = result.name,
                color = PlayerTextPrimary,
                fontSize = 13.sp,
                fontWeight = FontWeight.Medium,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            if (meta.isNotEmpty()) {
                Text(
                    text = meta,
                    color = PlayerTextSecondary,
                    fontSize = 11.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }

        if (isDownloading) {
            CircularProgressIndicator(
                color = PlayerTextPrimary,
                modifier = Modifier.size(18.dp),
                strokeWidth = 2.dp
            )
        } else {
            Icon(
                imageVector = Icons.Outlined.Download,
                contentDescription = "Download Subtitle",
                tint = PlayerTextPrimary,
                modifier = Modifier.size(17.dp)
            )
        }
    }
}
