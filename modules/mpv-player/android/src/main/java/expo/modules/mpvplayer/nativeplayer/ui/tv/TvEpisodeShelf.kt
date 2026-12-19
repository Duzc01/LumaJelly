package expo.modules.mpvplayer.nativeplayer.ui.tv

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.tv.material3.Border
import androidx.tv.material3.Button
import androidx.tv.material3.ButtonDefaults
import androidx.tv.material3.Card
import androidx.tv.material3.CardDefaults
import androidx.tv.material3.Text
import expo.modules.mpvplayer.nativeplayer.EpisodeSeasonRecord
import expo.modules.mpvplayer.nativeplayer.EpisodeListItemRecord
import expo.modules.mpvplayer.nativeplayer.PlayerViewModel
import expo.modules.mpvplayer.nativeplayer.ui.RemoteImage

@Composable
fun TvEpisodeShelf(
    viewModel: PlayerViewModel,
    modifier: Modifier = Modifier
) {
    val episodes = viewModel.displayedEpisodeList
    val seasons = viewModel.episodeSeasons
    val currentSeasonId = seasons.firstOrNull { it.isCurrent }?.seasonId ?: seasons.firstOrNull()?.seasonId
    val browsedSeasonId = viewModel.selectedEpisodeSeasonId?.takeUnless { it == currentSeasonId }
    val initialIndex = episodes.indexOfFirst { it.isCurrent }.coerceAtLeast(0)
    var focusEpisodeOnOpen by remember { mutableStateOf(true) }
    val rowPadding = 16.dp
    val rowHeight = TvMetrics.POSTER_HEIGHT + rowPadding * 2f

    Box(
        modifier = modifier
            .fillMaxWidth()
            .padding(
                start = TvMetrics.INSET_H,
                end = TvMetrics.INSET_H,
                bottom = TvMetrics.INSET_V
            ),
        contentAlignment = Alignment.BottomStart
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .tvGlass(RoundedCornerShape(TvMetrics.RADIUS_PANEL), strong = true)
                .padding(vertical = 20.dp)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 24.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(20.dp)
            ) {
                Text(
                    text = viewModel.str("episodes", "Episodes"),
                    color = TvPalette.OnSurface,
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Bold
                )

                if (seasons.size > 1) {
                    LazyRow(
                        modifier = Modifier.weight(1f).clipToBounds(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        contentPadding = PaddingValues(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        itemsIndexed(seasons, key = { _, season -> season.seasonId }) { _, season ->
                            TvSeasonChip(
                                season = season,
                                selected = season.seasonId == viewModel.selectedEpisodeSeasonId,
                                onClick = {
                                    if (season.seasonId != viewModel.selectedEpisodeSeasonId) {
                                        focusEpisodeOnOpen = false
                                        viewModel.selectEpisodeSeason(season.seasonId)
                                    }
                                }
                            )
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(18.dp))

            if (viewModel.isLoadingSeasonEpisodes || episodes.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(rowHeight),
                    contentAlignment = Alignment.Center
                ) {
                    if (viewModel.isLoadingSeasonEpisodes) {
                        CircularProgressIndicator(
                            color = Color.White,
                            strokeWidth = 2.5.dp,
                            modifier = Modifier.size(32.dp)
                        )
                    }
                }
            } else {
                key(browsedSeasonId) {
                    val listState = rememberLazyListState(initialFirstVisibleItemIndex = initialIndex)
                    val initialFocus = remember { FocusRequester() }
                    LaunchedEffect(focusEpisodeOnOpen, episodes[initialIndex].itemId) {
                        if (!focusEpisodeOnOpen) return@LaunchedEffect
                        withFrameNanos { }
                        if (!runCatching { initialFocus.requestFocus() }.getOrDefault(false)) {
                            withFrameNanos { }
                            runCatching { initialFocus.requestFocus() }
                        }
                        focusEpisodeOnOpen = false
                    }
                    LazyRow(
                        modifier = Modifier.fillMaxWidth().height(rowHeight).clipToBounds(),
                        state = listState,
                        horizontalArrangement = Arrangement.spacedBy(24.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        contentPadding = PaddingValues(horizontal = 24.dp, vertical = rowPadding)
                    ) {
                        itemsIndexed(episodes, key = { _, item -> item.itemId }) { index, episode ->
                            TvEpisodeCard(
                                episode = episode,
                                nowPlayingText = viewModel.str("nowPlaying", "Now Playing"),
                                onClick = { viewModel.selectEpisode(episode.itemId) },
                                modifier = if (index == initialIndex) Modifier.focusRequester(initialFocus) else Modifier
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun TvSeasonChip(
    season: EpisodeSeasonRecord,
    selected: Boolean,
    onClick: () -> Unit
) {
    Button(
        onClick = onClick,
        shape = ButtonDefaults.shape(shape = RoundedCornerShape(999.dp)),
        colors = ButtonDefaults.colors(
            containerColor = if (selected) Color.White.copy(alpha = 0.22f) else TvPalette.RowFill,
            contentColor = TvPalette.OnSurface,
            focusedContainerColor = TvPalette.FocusFill,
            focusedContentColor = TvPalette.OnFocus
        ),
        border = ButtonDefaults.border(
            border = Border(
                border = androidx.compose.foundation.BorderStroke(
                    1.dp,
                    if (selected) Color.White.copy(alpha = 0.45f) else TvPalette.Hairline
                ),
                shape = RoundedCornerShape(999.dp)
            ),
            focusedBorder = Border(
                border = androidx.compose.foundation.BorderStroke(2.dp, Color.White),
                shape = RoundedCornerShape(999.dp)
            )
        ),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp)
    ) {
        Text(
            text = season.label,
            fontSize = 15.sp,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium
        )
    }
}

@Composable
private fun TvEpisodeCard(
    episode: EpisodeListItemRecord,
    nowPlayingText: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Card(
        onClick = onClick,
        modifier = modifier.size(TvMetrics.POSTER_WIDTH, TvMetrics.POSTER_HEIGHT),
        shape = CardDefaults.shape(shape = RoundedCornerShape(TvMetrics.POSTER_CORNER)),
        border = CardDefaults.border(
            focusedBorder = Border(
                border = androidx.compose.foundation.BorderStroke(3.dp, Color.White),
                shape = RoundedCornerShape(TvMetrics.POSTER_CORNER)
            )
        )
    ) {
        Box(
            modifier = Modifier.fillMaxSize(),
            contentAlignment = Alignment.BottomStart
        ) {
            RemoteImage(
                url = episode.imageUrl,
                modifier = Modifier.fillMaxSize()
            )

            TvPosterScrim(modifier = Modifier.align(Alignment.BottomCenter))

            // Now Playing Badge (top-left)
            if (episode.isCurrent) {
                Box(
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(10.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(Color.White)
                        .padding(horizontal = 8.dp, vertical = 4.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.PlayArrow,
                            contentDescription = null,
                            tint = Color.Black,
                            modifier = Modifier.size(12.dp)
                        )
                        Text(
                            text = nowPlayingText,
                            color = Color.Black,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }

            // Episode Title and Watch Progress (bottom)
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(
                        horizontal = TvMetrics.TEXT_INSET_H,
                        vertical = TvMetrics.TEXT_INSET_V
                    )
            ) {
                val titleText = if (episode.indexNumber != null) {
                    "${episode.indexNumber}. ${episode.title}"
                } else {
                    episode.title
                }

                Text(
                    text = titleText,
                    color = Color.White,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )

                if (episode.progressPercent > 0) {
                    Spacer(modifier = Modifier.height(6.dp))
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(4.dp)
                            .clip(CircleShape)
                            .background(Color.White.copy(alpha = 0.3f))
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth((episode.progressPercent / 100.0).toFloat().coerceIn(0f, 1f))
                                .height(4.dp)
                                .clip(CircleShape)
                                .background(Color.White)
                        )
                    }
                }
            }
        }
    }
}
