package expo.modules.herocarousel

import android.graphics.Bitmap
import android.graphics.Color as AndroidColor
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.requiredWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.PagerDefaults
import androidx.compose.foundation.pager.PagerSnapDistance
import androidx.compose.foundation.pager.PagerState
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.FilterList
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.util.lerp
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch
import java.util.Locale

/**
 * Jetpack Compose twin of `HeroCarouselView.swift`. Same payload, same
 * geometry, same card design; the paging mechanics differ where the platform
 * offers something better (see [HeroPager]).
 */

private object HeroLayout {
  /** Extra artwork width on each side, consumed by the parallax pan. */
  val Parallax = 24.dp
  /** Vertical space reserved under the poster for the page dots. */
  val DotsArea = 24.dp
  val DotSize = 6.dp
  val DotGap = 7.dp
  val DotHorizontalPadding = 12.dp
  /** Horizontal inset of the centered metadata and overview block. */
  val ContentHorizontalPadding = 20.dp
  /** Maximum readable line width for centered text on wide tablets. */
  val MaxTextWidth = 520.dp
  val LogoHeight = 60.dp
  /** The filter button, on the hero's top-right corner. */
  val FilterButtonSize = 32.dp
  val FilterTopPadding = 12.dp
  val FilterEndPadding = 16.dp
}

private val RatingBadgeShape = RoundedCornerShape(4.dp)
private val DotSpringSpec = spring<Float>(dampingRatio = 0.8f, stiffness = 350f)
private const val DOT_INACTIVE_ALPHA = 0.32f
private const val DOT_ACTIVE_ALPHA = 0.95f
private val RatingStarColor = Color(0xFFEE534F)

private val PlaceholderBrush = Brush.linearGradient(
  listOf(Color(0xFF292929), Color(0xFF1A1A1A))
)

private val DefaultHeroFadeColor = Color(0xFF101114)

private fun parseHexColorOrDefault(hex: String?): Color {
  if (hex.isNullOrBlank()) return DefaultHeroFadeColor
  return try {
    Color(AndroidColor.parseColor(hex.trim()))
  } catch (_: IllegalArgumentException) {
    DefaultHeroFadeColor
  }
}

/**
 * Smooth bottom fade into the home screen's ambient tone plus a light top
 * vignette so the header icons and filter button stay legible.
 */
private fun cardScrimBrush(fadeColor: Color): Brush = Brush.verticalGradient(
  0f to Color.Black.copy(alpha = 0.42f),
  0.22f to Color.Transparent,
  0.40f to Color.Transparent,
  0.62f to fadeColor.copy(alpha = 0.46f),
  0.80f to fadeColor.copy(alpha = 0.84f),
  0.93f to fadeColor.copy(alpha = 0.97f),
  1f to fadeColor
)

private fun skeletonBrush(fadeColor: Color): Brush = Brush.verticalGradient(
  0f to Color.White.copy(alpha = 0.08f),
  0.65f to Color.White.copy(alpha = 0.04f),
  1f to fadeColor
)

/** iOS `.destructive` red, so both platforms flag the same row the same way. */
private val DestructiveColor = Color(0xFFFF453A)

private val TextPrimary = Color.White
private val TextSecondary = Color.White.copy(alpha = 0.92f)
private val TextTertiary = Color.White.copy(alpha = 0.82f)
private val HairlineColor = Color.White.copy(alpha = 0.15f)
private val RatingBadgeBorderColor = Color.White.copy(alpha = 0.75f)
private val TitleShadow = Shadow(
  color = Color.Black.copy(alpha = 0.5f),
  offset = Offset(0f, 4f),
  blurRadius = 12f
)

private const val PREFETCH_RADIUS = 2

/**
 * Fraction of a page width a drag must cover to advance on release. Compose
 * defaults to `0.5f`, which snaps relaxed thumb drags back to the current card.
 */
private const val HERO_SNAP_POSITIONAL_THRESHOLD = 0.28f

// MARK: - Root

@Composable
internal fun HeroCarouselRoot(
  payload: HeroPayload,
  onItemPress: (String) -> Unit,
  onFilterToggle: (String) -> Unit,
  onActiveItemChange: (String, Int) -> Unit
) {
  val targetFadeColor = remember(payload.backgroundColor) {
    parseHexColorOrDefault(payload.backgroundColor)
  }
  val animatedFadeColor by animateColorAsState(
    targetValue = targetFadeColor,
    animationSpec = tween(durationMillis = 420),
    label = "heroFadeColor"
  )

  // The app is dark themed; force a dark scheme so the filter menu renders
  // dark regardless of the system setting (iOS forces `colorScheme` too).
  MaterialTheme(colorScheme = HeroColorScheme) {
    Box(Modifier.fillMaxSize()) {
      if (payload.items.isEmpty()) {
        // Loading / no-data placeholder: a faint card skeleton where the
        // hero will appear.
        HeroSkeleton(fadeColor = animatedFadeColor)
      } else {
        // The cards follow the payload's font scale cap; the filter menu,
        // outside, keeps the system's size. They also drop MaterialTheme's
        // 24sp bodyLarge line height: on the cards' 10 to 12sp text it made
        // each chip about half again as tall as on iOS, and grew with the font.
        val density = LocalDensity.current
        CompositionLocalProvider(
          LocalDensity provides Density(
            density.density,
            cardFontScale(density.fontScale, payload.maxFontScale)
          ),
          LocalTextStyle provides LocalTextStyle.current.copy(lineHeight = TextUnit.Unspecified)
        ) {
          HeroPager(
            items = payload.items,
            headers = payload.imageHeaders,
            fadeColor = animatedFadeColor,
            onItemPress = onItemPress,
            onActiveItemChange = onActiveItemChange
          )
        }
      }

      // Overlaid here rather than inside a card for two reasons: neighbour
      // cards peek in at the edges, so a per-card button would show a second
      // half-clipped copy in the slivers; and filtering down to zero items
      // must not strand the user without a way to undo it, so the button has
      // to outlive the carousel and sit over the empty-state skeleton too.
      if (payload.filterSections.isNotEmpty()) {
        HeroFilterMenu(
          sections = payload.filterSections,
          label = payload.filterLabel,
          onToggle = onFilterToggle,
          modifier = Modifier
            .align(Alignment.TopEnd)
            .padding(
              top = payload.topInset.dp + HeroLayout.FilterTopPadding,
              end = HeroLayout.FilterEndPadding
            )
        )
      }
    }
  }
}

private val HeroColorScheme = darkColorScheme(
  surface = Color(0xFF1C1C1E),
  surfaceContainer = Color(0xFF1C1C1E),
  onSurface = Color.White,
  onSurfaceVariant = Color.White.copy(alpha = 0.7f)
)

// MARK: - Pager

/**
 * Wrap-around paging without the sentinel-clone dance the SwiftUI side needs:
 * a pager over `Int.MAX_VALUE` pages that indexes items modulo their count
 * starts in the middle and can be swiped either way forever, so there is no
 * teleport to hide and no scroll-idle phase to wait for.
 */
@Composable
private fun HeroPager(
  items: List<HeroItem>,
  headers: Map<String, String>,
  fadeColor: Color,
  onItemPress: (String) -> Unit,
  onActiveItemChange: (String, Int) -> Unit
) {
  val latestOnActiveItemChange by rememberUpdatedState(onActiveItemChange)
  val count = items.size
  val pagerState = rememberPagerState(initialPage = infiniteStartPage(count)) {
    if (count > 1) Int.MAX_VALUE else count
  }
  // Data changed under us (e.g. pull-to-refresh dropped a slide): the page
  // index means a different item now, so go back to the start. Same count is
  // left alone — a refresh that returns the same slides keeps the position.
  LaunchedEffect(count) { pagerState.scrollToPage(infiniteStartPage(count)) }

  val scope = rememberCoroutineScope()
  var scrollJob by remember { mutableStateOf<Job?>(null) }

  BoxWithConstraints(Modifier.fillMaxSize()) {
    val cardWidth = maxWidth.coerceAtLeast(1.dp)
    val dotsHeight = if (count > 1) HeroLayout.DotsArea else 0.dp
    val cardHeight = (maxHeight - dotsHeight).coerceAtLeast(1.dp)
    val density = LocalDensity.current
    val backdropTarget = quantizedHeroImageTarget(
      widthPx = with(density) { (cardWidth + HeroLayout.Parallax * 2).roundToPx() },
      heightPx = with(density) { cardHeight.roundToPx() }
    )

    // HeroCarouselRoot renders HeroSkeleton while payload.items is empty, so
    // count is always positive here and Math.floorMod cannot divide by zero.
    LaunchedEffect(pagerState, count, items, headers, backdropTarget) {
      snapshotFlow { Math.floorMod(pagerState.currentPage, count) }
        .distinctUntilChanged()
        .collect { activeIndex ->
          latestOnActiveItemChange(items[activeIndex].id, activeIndex)
          for (offset in -PREFETCH_RADIUS..PREFETCH_RADIUS) {
            val prefetchItem = items[Math.floorMod(activeIndex + offset, count)]
            HeroImageLoader.prefetchBackdrop(
              artworkUrlFor(prefetchItem, cardWidth, cardHeight),
              headers,
              target = backdropTarget
            )
            HeroImageLoader.prefetch(prefetchItem.logoUrl, headers)
          }
        }
    }

    Column(Modifier.fillMaxSize()) {
      HorizontalPager(
        state = pagerState,
        modifier = Modifier
          .fillMaxWidth()
          .weight(1f),
        beyondViewportPageCount = 1,
        // Cap each flick to one card to match iOS `limitBehavior: .always`,
        // with a lower positional threshold so relaxed drags advance cleanly.
        flingBehavior = PagerDefaults.flingBehavior(
          state = pagerState,
          pagerSnapDistance = PagerSnapDistance.atMost(1),
          snapPositionalThreshold = HERO_SNAP_POSITIONAL_THRESHOLD
        ),
        key = { page -> page }
      ) { page ->
        val item = items[Math.floorMod(page, count)]
        HeroCard(
          item = item,
          headers = headers,
          cardWidth = cardWidth,
          cardHeight = cardHeight,
          backdropTarget = backdropTarget,
          fadeColor = fadeColor,
          // A lambda, not a value: read inside the draw phase so a swipe
          // re-runs the layer instead of recomposing three cards per frame.
          pageOffset = { pagerState.offsetForPage(page) },
          onPress = { onItemPress(item.id) }
        )
      }

      if (count > 1) {
        HeroPageDots(
          count = count,
          activeIndexProvider = { Math.floorMod(pagerState.currentPage, count) },
          modifier = Modifier
            .fillMaxWidth()
            .height(HeroLayout.DotsArea)
        ) { index ->
          // Scrubbing fires selections faster than a page animation settles;
          // the previous fly-through is dropped rather than queued.
          scrollJob?.cancel()
          scrollJob = scope.launch {
            pagerState.animateScrollToPage(nearestPage(pagerState.currentPage, index, count))
          }
        }
      }
    }
  }
}

private fun infiniteStartPage(count: Int): Int =
  if (count > 1) (Int.MAX_VALUE / 2) - (Int.MAX_VALUE / 2) % count else 0

/** The page carrying [index] that is fewest swipes away in either direction. */
private fun nearestPage(currentPage: Int, index: Int, count: Int): Int {
  val forward = Math.floorMod(index - Math.floorMod(currentPage, count), count)
  val delta = if (forward > count / 2) forward - count else forward
  return currentPage + delta
}

/**
 * How far [page] sits from the settled position, in pages: 0 when snapped,
 * +1 one page to the right, -1 one page to the left. Matches the sign of
 * SwiftUI's `ScrollTransitionPhase.value` so both platforms pan the backdrop
 * the same way.
 */
private fun PagerState.offsetForPage(page: Int): Float =
  ((currentPage - page) + currentPageOffsetFraction) * -1f

// MARK: - Card

private fun artworkUrlFor(item: HeroItem, cardWidth: Dp, cardHeight: Dp): String? {
  val poster = item.posterUrl?.takeIf { it.isNotEmpty() }
  val backdrop = item.backdropUrl?.takeIf { it.isNotEmpty() }
  return if (cardHeight >= cardWidth) poster ?: backdrop else backdrop ?: poster
}

private fun HeroItem.hasStructuredMetadata(): Boolean =
  communityRating != null ||
    !year.isNullOrEmpty() ||
    !genres.isNullOrEmpty() ||
    !officialRating.isNullOrEmpty()

@Composable
private fun HeroCard(
  item: HeroItem,
  headers: Map<String, String>,
  cardWidth: Dp,
  cardHeight: Dp,
  backdropTarget: HeroImageTarget,
  fadeColor: Color,
  pageOffset: () -> Float,
  onPress: () -> Unit
) {
  val interactionSource = remember { MutableInteractionSource() }
  val pressed by interactionSource.collectIsPressedAsState()
  val pressAlpha = animateFloatAsState(
    targetValue = if (pressed) 0.92f else 1f,
    animationSpec = tween(durationMillis = 150),
    label = "heroCardPress"
  )
  val parallaxPx = with(LocalDensity.current) { HeroLayout.Parallax.toPx() }
  val backdrop = rememberHeroBackdrop(
    itemId = item.id,
    url = artworkUrlFor(item, cardWidth, cardHeight),
    headers = headers,
    target = backdropTarget
  )
  val sharpBackdrop = rememberImageBitmap(backdrop?.sharp)
  val backdropFade = animateFloatAsState(
    targetValue = if (backdrop != null) 1f else 0f,
    animationSpec = tween(durationMillis = 250),
    label = "heroBackdropFade"
  )

  Box(
    Modifier
      .fillMaxSize()
      .clipToBounds()
      .graphicsLayer {
        alpha = pressAlpha.value
      }
      .clickable(
        interactionSource = interactionSource,
        indication = null,
        onClick = onPress
      )
  ) {
    HeroBackdrop(
      image = sharpBackdrop,
      cardWidth = cardWidth,
      cardHeight = cardHeight,
      parallaxPx = parallaxPx,
      pageOffset = pageOffset,
      fade = backdropFade
    )
    Box(Modifier.matchParentSize().background(cardScrimBrush(fadeColor)))

    Column(
      modifier = Modifier
        .fillMaxSize()
        .padding(
          start = HeroLayout.ContentHorizontalPadding,
          end = HeroLayout.ContentHorizontalPadding,
          bottom = 10.dp
        ),
      horizontalAlignment = Alignment.CenterHorizontally,
      verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
      Spacer(Modifier.weight(1f))

      Box(
        modifier = Modifier.widthIn(max = 320.dp),
        contentAlignment = Alignment.Center
      ) {
        HeroLogo(item.id, item.logoUrl, headers, item.title)
      }

      val subtitle = item.subtitle
      if (!subtitle.isNullOrEmpty()) {
        Text(
          text = subtitle,
          color = Color.White.copy(alpha = 0.88f),
          fontSize = 12.sp,
          fontWeight = FontWeight.SemiBold,
          textAlign = TextAlign.Center,
          maxLines = 1,
          overflow = TextOverflow.Ellipsis
        )
      }

      HeroMetadataRow(item)

      if (item.overview.isNotEmpty()) {
        Text(
          text = item.overview,
          color = TextTertiary,
          fontSize = 13.sp,
          lineHeight = 18.sp,
          maxLines = 2,
          overflow = TextOverflow.Ellipsis,
          modifier = Modifier
            .fillMaxWidth()
            .widthIn(max = HeroLayout.MaxTextWidth)
        )
      }

      val progress = item.progress
      if (progress != null && progress > 0.01f) {
        HeroProgressBar(
          progress = progress,
          modifier = Modifier
            .padding(top = 2.dp)
            .width(160.dp)
        )
      }
    }
  }
}

/**
 * The card art, drawn wider than the card so the parallax pan never exposes
 * an edge. Also used — offset and blurred — as the material behind the info
 * panel, which is why it takes the card's geometry rather than filling its
 * parent.
 */
@Composable
private fun HeroBackdrop(
  image: ImageBitmap?,
  cardWidth: Dp,
  cardHeight: Dp,
  parallaxPx: Float,
  pageOffset: () -> Float,
  fade: State<Float>,
  modifier: Modifier = Modifier
) {
  Box(
    modifier
      .requiredSize(cardWidth, cardHeight)
      .clipToBounds()
      .background(PlaceholderBrush),
    contentAlignment = Alignment.Center
  ) {
    if (image != null) {
      Image(
        bitmap = image,
        contentDescription = null,
        contentScale = ContentScale.Crop,
        modifier = Modifier
          // `requiredWidth`, not `width`: the overflow is the point, and a
          // plain width would be coerced back to the card's bounds.
          .requiredWidth(cardWidth + HeroLayout.Parallax * 2)
          .fillMaxHeight()
          .graphicsLayer {
            translationX = pageOffset().coerceIn(-1f, 1f) * parallaxPx
            alpha = fade.value
          }
      )
    }
  }
}

/**
 * Shows the title immediately and swaps in the logo artwork once loaded, so
 * items without a logo image still get a readable heading.
 */
@Composable
private fun HeroLogo(itemId: String, url: String?, headers: Map<String, String>, title: String) {
  val logo = rememberHeroImage(itemId, url, headers)
  if (logo != null) {
    Image(
      bitmap = logo,
      contentDescription = title,
      contentScale = ContentScale.Fit,
      alignment = Alignment.Center,
      modifier = Modifier
        .fillMaxWidth()
        .height(HeroLayout.LogoHeight)
    )
  } else {
    Text(
      text = title,
      color = TextPrimary,
      fontSize = 26.sp,
      fontWeight = FontWeight.Bold,
      textAlign = TextAlign.Center,
      style = TextStyle(shadow = TitleShadow),
      maxLines = 2,
      overflow = TextOverflow.Ellipsis
    )
  }
}

@Composable
private fun HeroMetadataRow(item: HeroItem) {
  val structured = item.hasStructuredMetadata()
  if (!structured && item.badges.isEmpty()) return
  Row(
    modifier = Modifier.widthIn(max = HeroLayout.MaxTextWidth),
    verticalAlignment = Alignment.CenterVertically,
    horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally)
  ) {
    item.communityRating?.let { rating ->
      Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(3.dp)
      ) {
        Icon(
          imageVector = Icons.Filled.Star,
          contentDescription = null,
          tint = RatingStarColor,
          modifier = Modifier.size(13.dp)
        )
        Text(
          text = String.format(Locale.getDefault(), "%.1f", rating),
          color = Color.White.copy(alpha = 0.95f),
          fontSize = 13.sp,
          fontWeight = FontWeight.SemiBold,
          maxLines = 1,
          softWrap = false
        )
      }
    }

    val year = item.year
    if (!year.isNullOrEmpty()) {
      Text(
        text = year,
        color = TextSecondary,
        fontSize = 13.sp,
        fontWeight = FontWeight.Medium,
        maxLines = 1,
        softWrap = false
      )
    }

    val genres = item.genres
    if (!genres.isNullOrEmpty()) {
      Text(
        text = genres,
        color = Color.White.copy(alpha = 0.88f),
        fontSize = 13.sp,
        fontWeight = FontWeight.Medium,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
        modifier = Modifier.weight(1f, fill = false)
      )
    } else if (!structured) {
      for (badge in item.badges) {
        Text(
          text = badge,
          color = Color.White.copy(alpha = 0.88f),
          fontSize = 13.sp,
          fontWeight = FontWeight.Medium,
          maxLines = 1,
          softWrap = false
        )
      }
    }

    val officialRating = item.officialRating
    if (!officialRating.isNullOrEmpty()) {
      Box(
        modifier = Modifier
          .border(1.dp, RatingBadgeBorderColor, RatingBadgeShape)
          .padding(horizontal = 5.dp, vertical = 1.5.dp)
      ) {
        Text(
          text = officialRating,
          color = TextSecondary,
          fontSize = 11.sp,
          fontWeight = FontWeight.SemiBold,
          maxLines = 1,
          softWrap = false
        )
      }
    }
  }
}

@Composable
private fun HeroProgressBar(progress: Float, modifier: Modifier = Modifier) {
  Box(
    modifier
      .height(2.5.dp)
      .clip(CircleShape)
      .background(Color.White.copy(alpha = 0.22f))
  ) {
    Box(
      Modifier
        .fillMaxWidth(progress.coerceIn(0f, 1f))
        .widthIn(min = 4.dp)
        .fillMaxHeight()
        .clip(CircleShape)
        .background(Color.White.copy(alpha = 0.9f))
    )
  }
}

// MARK: - Page dots

/**
 * Tappable and scrubbable: touching down jumps to the nearest dot's page,
 * dragging across the strip flies through the carousel.
 */
@Composable
private fun HeroPageDots(
  count: Int,
  activeIndexProvider: () -> Int,
  modifier: Modifier = Modifier,
  onSelect: (Int) -> Unit
) {
  val haptics = LocalHapticFeedback.current
  val activeIndex by remember(activeIndexProvider) { derivedStateOf(activeIndexProvider) }
  // Read through holders rather than capturing: keying the gesture detector
  // on the active index would tear down a scrub in progress every time the
  // page it selects lands.
  val currentActiveIndex = rememberUpdatedState(activeIndex)
  val currentOnSelect = rememberUpdatedState(onSelect)

  // Keep the State handles rather than delegating with `by`: reading `.value`
  // inside the Canvas draw lambda avoids recomposition and layout passes on
  // every frame of the spring animation.
  val dotProgress = List(count) { index ->
    animateFloatAsState(
      targetValue = if (index == activeIndex) 1f else 0f,
      animationSpec = DotSpringSpec,
      label = "heroDotProgress"
    )
  }

  val stripWidth = HeroLayout.DotSize * count + HeroLayout.DotGap * (count - 1)
  val canvasWidth = stripWidth + HeroLayout.DotHorizontalPadding * 2

  Box(modifier, contentAlignment = Alignment.Center) {
    Canvas(
      modifier = Modifier
        .width(canvasWidth)
        .fillMaxHeight()
        .pointerInput(count) {
          val padPx = HeroLayout.DotHorizontalPadding.toPx()
          awaitEachGesture {
            var lastIndex = currentActiveIndex.value
            val step = (size.width - padPx * 2f) / count.toFloat()

            fun selectAt(x: Float) {
              if (step <= 0f) return
              val index = ((x - padPx) / step).toInt().coerceIn(0, count - 1)
              if (index != lastIndex) {
                lastIndex = index
                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                currentOnSelect.value(index)
              }
            }

            // Not consumed: the RN scroll view wrapping the hero still wins
            // vertical pans that start on the dots.
            val down = awaitFirstDown(requireUnconsumed = false)
            selectAt(down.position.x)
            do {
              val event = awaitPointerEvent()
              for (change in event.changes) {
                if (change.pressed) {
                  selectAt(change.position.x)
                }
              }
            } while (event.changes.any { it.pressed })
          }
        }
    ) {
      val dotSizePx = HeroLayout.DotSize.toPx()
      val radiusPx = dotSizePx / 2f
      val gapPx = HeroLayout.DotGap.toPx()
      val totalWidth = dotSizePx * count + gapPx * (count - 1)
      var x = (size.width - totalWidth) / 2f
      val centerY = size.height / 2f

      for (i in 0 until count) {
        val progress = dotProgress[i].value
        val alpha = lerp(DOT_INACTIVE_ALPHA, DOT_ACTIVE_ALPHA, progress).coerceIn(0f, 1f)
        drawCircle(
          color = Color.White,
          radius = radiusPx,
          center = Offset(x + radiusPx, centerY),
          alpha = alpha
        )
        x += dotSizePx + gapPx
      }
    }
  }
}

// MARK: - Filter menu

/**
 * Glass button in the card's top-right corner, mirroring the label chip on
 * the left. Opens a dropdown whose rows carry a checkmark when enabled, which
 * is how the SwiftUI `Toggle` rows read on iOS.
 */
@Composable
private fun HeroFilterMenu(
  sections: List<HeroFilterSection>,
  label: String,
  onToggle: (String) -> Unit,
  modifier: Modifier = Modifier
) {
  var expanded by remember { mutableStateOf(false) }

  Box(modifier) {
    Box(
      modifier = Modifier
        .size(HeroLayout.FilterButtonSize)
        .clip(CircleShape)
        .background(Color.Black.copy(alpha = 0.45f))
        .border(0.5.dp, HairlineColor, CircleShape)
        .clickable { expanded = true },
      contentAlignment = Alignment.Center
    ) {
      Icon(
        imageVector = Icons.Filled.FilterList,
        contentDescription = label.takeIf { it.isNotEmpty() },
        tint = Color.White.copy(alpha = 0.95f),
        modifier = Modifier.size(17.dp)
      )
    }

    DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
      sections.forEachIndexed { sectionIndex, section ->
        if (sectionIndex > 0) {
          HorizontalDivider(color = Color.White.copy(alpha = 0.12f))
        }
        val title = section.title
        if (!title.isNullOrEmpty()) {
          Text(
            text = title,
            color = Color.White.copy(alpha = 0.6f),
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
          )
        }
        for (option in section.options) {
          DropdownMenuItem(
            text = {
              Text(
                text = option.label,
                color = if (option.destructive) DestructiveColor else Color.White
              )
            },
            trailingIcon = {
              // A destructive row is a one-way action, not a filter: it is
              // only ever reachable while the thing it turns off is on, so a
              // checkmark would say nothing.
              if (!option.destructive && option.enabled) {
                Icon(
                  imageVector = Icons.Filled.Check,
                  contentDescription = null,
                  tint = Color.White
                )
              }
            },
            onClick = {
              expanded = false
              // The caller owns the state; this only reports the intent.
              onToggle(option.key)
            }
          )
        }
      }
    }
  }
}

// MARK: - Skeleton

@Composable
private fun HeroSkeleton(fadeColor: Color) {
  Column(Modifier.fillMaxSize()) {
    Box(
      Modifier
        .fillMaxWidth()
        .weight(1f)
        .background(skeletonBrush(fadeColor))
    )
    Spacer(Modifier.height(HeroLayout.DotsArea))
  }
}

// MARK: - Images

/**
 * Resolves [url] to a sharp/blurred backdrop pair for [target], serving the
 * cache synchronously and retaining the previous bitmap for [itemId] while a
 * new crop target decodes so unfolding or resizing never flashes the
 * placeholder or resets the fade animation.
 */
@Composable
private fun rememberHeroBackdrop(
  itemId: String,
  url: String?,
  headers: Map<String, String>,
  target: HeroImageTarget
): HeroBackdropPair? {
  val normalizedUrl = url?.takeIf { it.isNotEmpty() }
  val cached = normalizedUrl?.let { HeroImageLoader.cachedBackdrop(it, target) }
  var retained by remember(itemId) { mutableStateOf(cached) }
  val source = normalizedUrl to headers
  var retainedSource by remember(itemId) { mutableStateOf(source) }
  LaunchedEffect(itemId, normalizedUrl, headers, target) {
    if (normalizedUrl == null) {
      retained = null
    } else {
      val loaded = cached ?: HeroImageLoader.loadBackdrop(normalizedUrl, headers, target)
      if (loaded != null) {
        retained = loaded
        retainedSource = source
      } else if (retainedSource != source) {
        // Superseded artwork must not outlive a failed replacement.
        retained = null
      }
    }
  }
  return if (normalizedUrl == null) null else cached ?: retained
}

/**
 * Resolves [url] to a bitmap, serving the cache synchronously so a card that
 * pages back into view doesn't fade in again, and retaining the previous bitmap
 * for [itemId] while a replacement URL loads.
 */
@Composable
private fun rememberHeroImage(
  itemId: String,
  url: String?,
  headers: Map<String, String>
): ImageBitmap? {
  val normalizedUrl = url?.takeIf { it.isNotEmpty() }
  val cached = normalizedUrl?.let(HeroImageLoader::cached)
  var retained by remember(itemId) { mutableStateOf(cached) }
  val source = normalizedUrl to headers
  var retainedSource by remember(itemId) { mutableStateOf(source) }
  LaunchedEffect(itemId, normalizedUrl, headers) {
    if (normalizedUrl == null) {
      retained = null
    } else {
      val loaded = cached ?: HeroImageLoader.load(normalizedUrl, headers)
      if (loaded != null) {
        retained = loaded
        retainedSource = source
      } else if (retainedSource != source) {
        retained = null
      }
    }
  }
  val bitmap = if (normalizedUrl == null) null else cached ?: retained
  return rememberImageBitmap(bitmap)
}

@Composable
private fun rememberImageBitmap(bitmap: Bitmap?): ImageBitmap? =
  remember(bitmap) { bitmap?.asImageBitmap() }
