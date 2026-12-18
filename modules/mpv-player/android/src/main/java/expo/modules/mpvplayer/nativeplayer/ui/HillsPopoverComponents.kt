package expo.modules.mpvplayer.nativeplayer.ui

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.calculateEndPadding
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.max
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupPositionProvider
import androidx.compose.ui.window.PopupProperties
import kotlin.math.max as mathMax
import kotlin.math.min
import kotlin.math.roundToInt

private val PopoverRowShape = RoundedCornerShape(8.dp)
private val PopoverShape = RoundedCornerShape(12.dp)
private val SideDrawerShape = RoundedCornerShape(16.dp)
private val DrawerBackdropColor = Color(0x6B04070C) // rgba(4, 7, 12, 0.42) — matches JS PlayerSideDrawer

enum class PopoverPlacement {
    BottomStart,
    BottomEnd,
    TopEnd,
    LeftCenter,
}

@Composable
fun HillsDropdownMenu(
    expanded: Boolean,
    onDismissRequest: () -> Unit,
    modifier: Modifier = Modifier,
    compact: Boolean = false,
    placement: PopoverPlacement = PopoverPlacement.BottomEnd,
    title: String? = null,
    onBack: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    if (!expanded) return

    val configuration = LocalConfiguration.current
    val density = LocalDensity.current.density
    val popoverWidth = min(
        if (compact) 184f else 276f,
        (configuration.screenWidthDp - 24).coerceAtLeast(0).toFloat()
    ).dp
    val maxHeight = min(
        320f,
        mathMax(180f, configuration.screenHeightDp * 0.72f)
    ).dp

    Popup(
        popupPositionProvider = remember(placement, density) {
            HillsPopoverPositionProvider(placement, density)
        },
        onDismissRequest = onDismissRequest,
        properties = PopupProperties(
            focusable = true,
            dismissOnBackPress = true,
            dismissOnClickOutside = true,
            clippingEnabled = false,
        ),
    ) {
        Column(
            modifier = modifier
                .width(popoverWidth)
                .heightIn(max = maxHeight)
                .shadow(16.dp, PopoverShape, clip = false)
                .background(PlayerPopoverSurface, PopoverShape)
                .border(PlayerPillBorderWidth, PlayerPillBorder, PopoverShape)
                .padding(6.dp)
        ) {
            if (!title.isNullOrBlank()) {
                PopoverHeader(title = title, onBack = onBack)
                Spacer(modifier = Modifier.height(4.dp))
                HorizontalDivider(thickness = 0.5.dp, color = PlayerPopoverDivider)
                Spacer(modifier = Modifier.height(4.dp))
            }
            Column(
                modifier = Modifier
                    .weight(1f, fill = false)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                content()
            }
        }
    }
}

internal class HillsPopoverPositionProvider(
    private val placement: PopoverPlacement,
    private val density: Float,
) : PopupPositionProvider {
    override fun calculatePosition(
        anchorBounds: IntRect,
        windowSize: IntSize,
        layoutDirection: LayoutDirection,
        popupContentSize: IntSize,
    ): IntOffset {
        val margin = (12f * density).roundToInt()
        val gap = (8f * density).roundToInt()
        val maxHeight = min(
            320f * density,
            mathMax(180f * density, windowSize.height * 0.72f)
        )
        val clampX = { raw: Int ->
            mathMax(margin, min(raw, windowSize.width - popupContentSize.width - margin))
        }
        val clampTop = { raw: Int ->
            mathMax(
                margin,
                min(
                    raw,
                    windowSize.height - min(maxHeight, 160f * density).roundToInt() - margin
                )
            )
        }

        return when (placement) {
            PopoverPlacement.LeftCenter -> {
                val rawLeft = anchorBounds.left - popupContentSize.width - gap
                val centerY = anchorBounds.top + anchorBounds.height / 2
                val rawTop = centerY - min(maxHeight, 220f * density).roundToInt() / 2
                IntOffset(clampX(rawLeft), clampTop(rawTop))
            }
            PopoverPlacement.TopEnd -> {
                val rawLeft = anchorBounds.right - popupContentSize.width
                val rawBottom = windowSize.height - anchorBounds.top + gap
                val bottom = mathMax(
                    margin,
                    min(rawBottom, windowSize.height - margin - (80f * density).roundToInt())
                )
                IntOffset(clampX(rawLeft), windowSize.height - bottom - popupContentSize.height)
            }
            PopoverPlacement.BottomEnd -> {
                val rawLeft = anchorBounds.right - popupContentSize.width
                val rawTop = anchorBounds.bottom + gap
                IntOffset(clampX(rawLeft), clampTop(rawTop))
            }
            PopoverPlacement.BottomStart -> {
                val rawLeft = anchorBounds.left
                val rawTop = anchorBounds.bottom + gap
                IntOffset(clampX(rawLeft), clampTop(rawTop))
            }
        }
    }
}

@Composable
private fun PopoverHeader(
    title: String,
    onBack: (() -> Unit)?,
) {
    if (onBack != null) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 34.dp)
                .clip(PopoverRowShape)
                .clickable(onClick = onBack)
                .padding(horizontal = 6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                imageVector = Icons.AutoMirrored.Filled.KeyboardArrowLeft,
                contentDescription = null,
                tint = PlayerTextPrimary,
                modifier = Modifier.size(16.dp)
            )
            Spacer(modifier = Modifier.width(6.dp))
            Text(
                text = title,
                color = PlayerTextPrimary,
                fontWeight = FontWeight.SemiBold,
                fontSize = 13.sp,
                lineHeight = 18.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    } else {
        Text(
            text = title,
            fontWeight = FontWeight.SemiBold,
            fontSize = 12.sp,
            lineHeight = 16.sp,
            color = PlayerTextSecondary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 10.dp, vertical = 5.dp)
        )
    }
}

/**
 * Floating Hills dark-glass drawer mirroring JS `PlayerSideDrawer`:
 * right-aligned floating panel in landscape (44% width, 280..368dp),
 * bottom floating rounded card in portrait (68% height, 14dp horizontal margins).
 */
@Composable
fun HillsSideDrawer(
    title: String,
    closeContentDescription: String,
    onDismiss: () -> Unit,
    fillHeight: Boolean = false,
    headerLeft: (@Composable () -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val layoutDirection = LocalLayoutDirection.current
    val safeInsets = WindowInsets.safeDrawing.asPaddingValues()
    val edgeRight = max(safeInsets.calculateEndPadding(layoutDirection), PlayerEdgeHorizontalMin)
    val edgeTop = max(safeInsets.calculateTopPadding(), 12.dp)
    val edgeBottom = max(safeInsets.calculateBottomPadding(), 10.dp)

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(DrawerBackdropColor)
                .pointerInput(Unit) { detectTapGestures { onDismiss() } }
        )

        val isLandscape = maxWidth > maxHeight
        val panelModifier = if (isLandscape) {
            val panelWidth = (maxWidth * 0.44f).coerceIn(280.dp, 368.dp)
            Modifier
                .align(Alignment.CenterEnd)
                .padding(top = edgeTop, bottom = edgeBottom, end = edgeRight)
                .width(panelWidth)
                .fillMaxHeight()
        } else {
            val panelHeight = maxHeight * 0.68f
            Modifier
                .align(Alignment.BottomCenter)
                .padding(start = PlayerEdgeHorizontalMin, end = PlayerEdgeHorizontalMin, bottom = edgeBottom)
                .fillMaxWidth()
                .then(
                    if (fillHeight) Modifier.height(panelHeight) else Modifier.heightIn(max = panelHeight)
                )
        }

        Column(
            modifier = panelModifier
                .pointerInput(Unit) {}
                .shadow(16.dp, SideDrawerShape, clip = false)
                .clip(SideDrawerShape)
                .background(PlayerPopoverSurface)
                .border(PlayerPillBorderWidth, PlayerPillBorder, SideDrawerShape)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .padding(end = 8.dp),
                    contentAlignment = Alignment.CenterStart
                ) {
                    if (headerLeft != null) {
                        headerLeft()
                    } else {
                        Text(
                            text = title,
                            color = PlayerTextPrimary,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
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
                        contentDescription = closeContentDescription,
                        tint = PlayerTextPrimary,
                        modifier = Modifier.size(15.dp)
                    )
                }
            }
            HorizontalDivider(thickness = 0.5.dp, color = PlayerPopoverDivider)
            content()
        }
    }
}

@Composable
fun PopoverSectionHeader(title: String) {
    Text(
        text = title,
        fontWeight = FontWeight.SemiBold,
        fontSize = 11.sp,
        lineHeight = 15.sp,
        color = PlayerTextSecondary,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
        modifier = Modifier.padding(start = 10.dp, end = 10.dp, top = 6.dp, bottom = 3.dp)
    )
}

@Composable
fun PopoverDivider() {
    HorizontalDivider(
        thickness = 0.5.dp,
        color = PlayerPopoverDivider,
        modifier = Modifier.padding(horizontal = 6.dp, vertical = 4.dp)
    )
}

@Composable
fun PopoverActionRow(
    label: String,
    onClick: () -> Unit,
    subtitle: String? = null,
    icon: ImageVector? = null,
    value: String? = null,
    selected: Boolean = false,
    enabled: Boolean = true,
    labelColor: Color = PlayerTextPrimary,
) {
    val contentAlpha = if (enabled || selected) 1f else 0.4f
    val interactionSource = remember { MutableInteractionSource() }
    val pressed by interactionSource.collectIsPressedAsState()
    val background = when {
        pressed && enabled -> PlayerPopoverPressed
        selected -> PlayerPopoverSelected
        else -> Color.Transparent
    }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 40.dp)
            .clip(PopoverRowShape)
            .background(background)
            .clickable(
                interactionSource = interactionSource,
                indication = null,
                enabled = enabled,
                onClick = onClick
            )
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        if (icon != null) {
            Box(
                modifier = Modifier.size(20.dp),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = labelColor.copy(alpha = contentAlpha),
                    modifier = Modifier.size(16.dp)
                )
            }
        }
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = label,
                color = labelColor.copy(alpha = contentAlpha),
                fontSize = 13.5.sp,
                lineHeight = 18.sp,
                fontWeight = FontWeight.Medium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            if (!subtitle.isNullOrBlank()) {
                Text(
                    text = subtitle,
                    color = PlayerTextSecondary.copy(alpha = contentAlpha),
                    fontSize = 11.5.sp,
                    lineHeight = 15.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(top = 2.dp)
                )
            }
        }
        if (!value.isNullOrBlank() || selected) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                if (!value.isNullOrBlank()) {
                    Text(
                        text = value,
                        color = PlayerTextSecondary.copy(alpha = contentAlpha),
                        fontSize = 12.sp,
                        lineHeight = 16.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.widthIn(max = 96.dp)
                    )
                }
                if (selected) {
                    Box(
                        modifier = Modifier.size(18.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Default.Check,
                            contentDescription = null,
                            modifier = Modifier.size(15.dp),
                            tint = LocalPlayerActiveColor.current ?: PlayerAccentColor
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun PopoverSubmenuTrigger(
    label: String,
    value: String? = null,
    icon: ImageVector? = null,
    onClick: () -> Unit,
) {
    val interactionSource = remember { MutableInteractionSource() }
    val pressed by interactionSource.collectIsPressedAsState()
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 40.dp)
            .clip(PopoverRowShape)
            .background(if (pressed) PlayerPopoverPressed else Color.Transparent)
            .clickable(
                interactionSource = interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        if (icon != null) {
            Box(
                modifier = Modifier.size(20.dp),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = PlayerTextPrimary,
                    modifier = Modifier.size(16.dp)
                )
            }
        }
        Text(
            text = label,
            color = PlayerTextPrimary,
            fontSize = 13.5.sp,
            lineHeight = 18.sp,
            fontWeight = FontWeight.Medium,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f)
        )
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            if (!value.isNullOrBlank()) {
                Text(
                    text = value,
                    color = PlayerTextSecondary,
                    fontSize = 12.sp,
                    lineHeight = 16.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.widthIn(max = 96.dp)
                )
            }
            Box(
                modifier = Modifier.size(18.dp),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                    contentDescription = null,
                    tint = PlayerTextSecondary,
                    modifier = Modifier.size(15.dp)
                )
            }
        }
    }
}

/**
 * Compact capsule switch matching JS React Native `Switch` proportions inside dark-glass player drawers,
 * avoiding Material 3's oversized 52x32dp switch and 48dp minimum touch inflation.
 */
@Composable
fun HillsCompactSwitch(
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier,
) {
    val thumbOffset by animateDpAsState(targetValue = if (checked) 20.dp else 0.dp, label = "hillsSwitchThumb")
    val interactionSource = remember { MutableInteractionSource() }
    Box(
        modifier = modifier
            .width(44.dp)
            .height(24.dp)
            .clip(CircleShape)
            .background(if (checked) Color.White.copy(alpha = 0.85f) else Color.White.copy(alpha = 0.20f))
            .toggleable(
                value = checked,
                interactionSource = interactionSource,
                indication = null,
                role = Role.Switch,
                onValueChange = onCheckedChange
            )
            .padding(3.dp),
        contentAlignment = Alignment.CenterStart
    ) {
        Box(
            modifier = Modifier
                .offset(x = thumbOffset)
                .size(18.dp)
                .clip(CircleShape)
                .background(if (checked) Color(0xFF101114) else Color(0xFFE5E7EB))
        )
    }
}

/**
 * Slim rounded-track slider with circular white thumb mirroring JS `react-native-awesome-slider`,
 * avoiding Material 3 1.5's tall 16dp track and 44dp vertical bar thumb.
 */
@Composable
fun HillsSlimSlider(
    value: Float,
    onValueChange: (Float) -> Unit,
    modifier: Modifier = Modifier,
    valueRange: ClosedFloatingPointRange<Float> = 0f..1f,
    enabled: Boolean = true,
    trackHeight: Dp = 4.dp,
    thumbSize: Dp = 16.dp,
    activeTrackColor: Color = Color.White,
    inactiveTrackColor: Color = Color.White.copy(alpha = 0.22f),
    thumbColor: Color = Color.White,
    onValueChangeFinished: (() -> Unit)? = null,
) {
    val span = (valueRange.endInclusive - valueRange.start).takeIf { it > 0f } ?: 1f
    val clamped = value.coerceIn(valueRange.start, valueRange.endInclusive)
    val fraction = ((clamped - valueRange.start) / span).coerceIn(0f, 1f)
    val currentEnabled by rememberUpdatedState(enabled)
    val currentOnValueChange by rememberUpdatedState(onValueChange)
    val currentOnValueChangeFinished by rememberUpdatedState(onValueChangeFinished)

    BoxWithConstraints(
        modifier = modifier
            .heightIn(min = max(24.dp, thumbSize))
            .semantics {
                progressBarRangeInfo = ProgressBarRangeInfo(clamped, valueRange)
                if (enabled) {
                    setProgress { target ->
                        currentOnValueChange(target.coerceIn(valueRange.start, valueRange.endInclusive))
                        currentOnValueChangeFinished?.invoke()
                        true
                    }
                } else {
                    disabled()
                }
            },
        contentAlignment = Alignment.Center
    ) {
        val widthPx = constraints.maxWidth.toFloat()
        val thumbRadiusPx = with(LocalDensity.current) { (thumbSize / 2f).toPx() }
        val usableWidthPx = (widthPx - thumbRadiusPx * 2f).coerceAtLeast(1f)

        fun valueForX(x: Float): Float {
            val nextFraction = ((x - thumbRadiusPx) / usableWidthPx).coerceIn(0f, 1f)
            return valueRange.start + nextFraction * span
        }

        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(max(24.dp, thumbSize))
                .pointerInput(valueRange, widthPx, thumbRadiusPx) {
                    detectTapGestures { offset ->
                        if (!currentEnabled) return@detectTapGestures
                        currentOnValueChange(valueForX(offset.x))
                        currentOnValueChangeFinished?.invoke()
                    }
                }
                .pointerInput(valueRange, widthPx, thumbRadiusPx) {
                    detectHorizontalDragGestures(
                        onDragStart = { offset ->
                            if (!currentEnabled) return@detectHorizontalDragGestures
                            currentOnValueChange(valueForX(offset.x))
                        },
                        onHorizontalDrag = { change, _ ->
                            if (!currentEnabled) return@detectHorizontalDragGestures
                            change.consume()
                            currentOnValueChange(valueForX(change.position.x))
                        },
                        onDragEnd = {
                            if (currentEnabled) currentOnValueChangeFinished?.invoke()
                        },
                        onDragCancel = {
                            if (currentEnabled) currentOnValueChangeFinished?.invoke()
                        }
                    )
                }
        ) {
            val centerY = size.height / 2f
            val trackHeightPx = trackHeight.toPx()
            val trackRadius = trackHeightPx / 2f
            val thumbCenterX = thumbRadiusPx + fraction * usableWidthPx

            drawRoundRect(
                color = inactiveTrackColor,
                topLeft = Offset(thumbRadiusPx, centerY - trackRadius),
                size = Size(usableWidthPx, trackHeightPx),
                cornerRadius = CornerRadius(trackRadius, trackRadius)
            )

            val activeWidth = (thumbCenterX - thumbRadiusPx).coerceAtLeast(0f)
            if (activeWidth > 0f) {
                drawRoundRect(
                    color = activeTrackColor,
                    topLeft = Offset(thumbRadiusPx, centerY - trackRadius),
                    size = Size(activeWidth, trackHeightPx),
                    cornerRadius = CornerRadius(trackRadius, trackRadius)
                )
            }

            drawCircle(
                color = thumbColor,
                radius = thumbRadiusPx,
                center = Offset(thumbCenterX, centerY)
            )
        }
    }
}
