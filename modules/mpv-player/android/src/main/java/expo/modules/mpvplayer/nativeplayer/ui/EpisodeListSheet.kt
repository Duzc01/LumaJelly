package expo.modules.mpvplayer.nativeplayer.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.outlined.Movie
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import expo.modules.mpvplayer.nativeplayer.EpisodeListItemRecord
import expo.modules.mpvplayer.nativeplayer.EpisodeSeasonRecord
import expo.modules.mpvplayer.nativeplayer.PlayerViewModel

private val EpisodeRowShape = RoundedCornerShape(12.dp)
private val EpisodeThumbShape = RoundedCornerShape(10.dp)
private val SeasonPillBackground = Color.White.copy(alpha = 0.08f)
private val SeasonPillPressedBackground = Color.White.copy(alpha = 0.14f)
private val SeasonPillBorder = Color.White.copy(alpha = 0.10f)
private val SeasonPillTextColor = Color(0xFFF4F4F6)
private val SeasonPillChevronColor = Color(0xFFA1A1AA)

@Composable
fun EpisodeListSheet(
    viewModel: PlayerViewModel,
    onDismiss: () -> Unit
) {
    val listState = rememberLazyListState()
    val episodes = viewModel.displayedEpisodeList
    val seasons = viewModel.episodeSeasons
    val selectedSeason = remember(seasons, viewModel.selectedEpisodeSeasonId) {
        seasons.firstOrNull { it.seasonId == viewModel.selectedEpisodeSeasonId }
            ?: seasons.firstOrNull { it.isCurrent }
            ?: seasons.firstOrNull()
    }
    val currentIndex = episodes.indexOfFirst { it.isCurrent }

    LaunchedEffect(Unit) {
        viewModel.resetEpisodeSeasonSelection()
    }

    LaunchedEffect(viewModel.selectedEpisodeSeasonId, currentIndex, viewModel.isLoadingSeasonEpisodes) {
        if (!viewModel.isLoadingSeasonEpisodes) {
            if (currentIndex > 0) {
                listState.scrollToItem((currentIndex - 1).coerceAtLeast(0))
            } else if (episodes.isNotEmpty()) {
                listState.scrollToItem(0)
            }
        }
    }

    HillsSideDrawer(
        title = viewModel.strings.get("episodes", "Episodes"),
        closeContentDescription = viewModel.str("close", "Close"),
        onDismiss = onDismiss,
        fillHeight = true,
        headerLeft = if (selectedSeason != null) {
            {
                SeasonDropdownPill(
                    seasons = seasons,
                    selectedSeason = selectedSeason,
                    menuTitle = viewModel.str("seasons", "Seasons"),
                    onSelectSeason = { seasonId -> viewModel.selectEpisodeSeason(seasonId) }
                )
            }
        } else {
            null
        }
    ) {
        if (viewModel.isLoadingSeasonEpisodes) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f),
                contentAlignment = Alignment.Center
            ) {
                CircularProgressIndicator(
                    modifier = Modifier.size(26.dp),
                    color = PlayerTextPrimary,
                    strokeWidth = 2.5.dp
                )
            }
        } else {
            LazyColumn(
                state = listState,
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f),
                contentPadding = PaddingValues(10.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                items(episodes, key = { it.itemId }) { episode ->
                    EpisodeRow(
                        episode = episode,
                        imageHeaders = viewModel.imageHeaders,
                        onClick = { viewModel.selectEpisode(episode.itemId) }
                    )
                }
            }
        }
    }
}

@Composable
private fun SeasonDropdownPill(
    seasons: List<EpisodeSeasonRecord>,
    selectedSeason: EpisodeSeasonRecord,
    menuTitle: String,
    onSelectSeason: (String) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    val interactionSource = remember { MutableInteractionSource() }
    val pressed by interactionSource.collectIsPressedAsState()

    Box {
        Row(
            modifier = Modifier
                .clip(CircleShape)
                .background(if (pressed) SeasonPillPressedBackground else SeasonPillBackground)
                .border(1.dp, SeasonPillBorder, CircleShape)
                .clickable(
                    interactionSource = interactionSource,
                    indication = null,
                    onClick = { expanded = true }
                )
                .padding(horizontal = 14.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Text(
                text = selectedSeason.label,
                color = SeasonPillTextColor,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f, fill = false)
            )
            if (seasons.size > 1) {
                Icon(
                    imageVector = Icons.Default.KeyboardArrowDown,
                    contentDescription = null,
                    tint = SeasonPillChevronColor,
                    modifier = Modifier.size(16.dp)
                )
            }
        }

        HillsDropdownMenu(
            expanded = expanded,
            onDismissRequest = { expanded = false },
            placement = PopoverPlacement.BottomStart,
            title = menuTitle
        ) {
            seasons.forEach { season ->
                PopoverActionRow(
                    label = season.label,
                    selected = season.seasonId == selectedSeason.seasonId,
                    onClick = {
                        expanded = false
                        onSelectSeason(season.seasonId)
                    }
                )
            }
        }
    }
}

@Composable
private fun EpisodeRow(
    episode: EpisodeListItemRecord,
    imageHeaders: Map<String, String>?,
    onClick: () -> Unit
) {
    val isCurrent = episode.isCurrent
    val activeAccent = LocalPlayerActiveColor.current ?: PlayerAccentColor
    val activeIconTint = if (LocalPlayerActiveColor.current == null) Color(0xFF101114) else Color.White
    val interactionSource = remember { MutableInteractionSource() }
    val pressed by interactionSource.collectIsPressedAsState()
    val rowBackground = when {
        pressed -> PlayerPopoverPressed
        isCurrent -> PlayerPopoverSelected
        else -> Color.Transparent
    }
    val rowModifier = Modifier
        .fillMaxWidth()
        .clip(EpisodeRowShape)
        .background(rowBackground)
        .then(
            if (isCurrent) {
                Modifier.border(0.5.dp, PlayerPillBorder, EpisodeRowShape)
            } else {
                Modifier
            }
        )
        .clickable(
            interactionSource = interactionSource,
            indication = null,
            onClick = onClick
        )
        .padding(8.dp)

    Row(
        modifier = rowModifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        // 16:9 episode thumbnail (96x54), matching JS EpisodeList.tsx
        Box(
            modifier = Modifier
                .width(96.dp)
                .height(54.dp)
                .clip(EpisodeThumbShape)
                .background(Color.White.copy(alpha = 0.06f))
        ) {
            if (!episode.imageUrl.isNullOrBlank()) {
                RemoteImage(
                    url = episode.imageUrl,
                    headers = imageHeaders,
                    modifier = Modifier.fillMaxSize()
                )
            } else {
                Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Movie,
                        contentDescription = null,
                        tint = PlayerTextSecondary,
                        modifier = Modifier.size(18.dp)
                    )
                }
            }

            if (isCurrent) {
                Box(
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(4.dp)
                        .size(18.dp)
                        .clip(CircleShape)
                        .background(activeAccent),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Default.PlayArrow,
                        contentDescription = null,
                        tint = activeIconTint,
                        modifier = Modifier.size(11.dp)
                    )
                }
            } else if (episode.played) {
                Box(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(4.dp)
                        .size(18.dp)
                        .clip(CircleShape)
                        .background(Color(0xCC12161D)),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Default.Check,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(10.dp)
                    )
                }
            }

            if (episode.progressPercent > 0.0 && episode.progressPercent < 98.0) {
                Box(
                    modifier = Modifier
                        .align(Alignment.BottomStart)
                        .fillMaxWidth()
                        .height(3.dp)
                        .background(Color.White.copy(alpha = 0.22f))
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth((episode.progressPercent / 100.0).toFloat().coerceIn(0f, 1f))
                            .height(3.dp)
                            .background(activeAccent)
                    )
                }
            }
        }

        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                episode.indexNumber?.let { idx ->
                    Text(
                        text = "E$idx",
                        color = if (isCurrent) activeAccent else PlayerTextSecondary,
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1
                    )
                }
                Text(
                    text = episode.title,
                    color = PlayerTextPrimary,
                    fontSize = 13.5.sp,
                    fontWeight = if (isCurrent) FontWeight.Bold else FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
            }

            episode.runtime?.takeIf { it.isNotBlank() }?.let { detail ->
                Text(
                    text = detail,
                    color = PlayerTextSecondary,
                    fontSize = 11.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            episode.overview?.takeIf { it.isNotBlank() }?.let { synopsis ->
                Text(
                    text = synopsis,
                    color = PlayerTextSecondary.copy(alpha = 0.72f),
                    fontSize = 11.sp,
                    lineHeight = 15.sp,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}
