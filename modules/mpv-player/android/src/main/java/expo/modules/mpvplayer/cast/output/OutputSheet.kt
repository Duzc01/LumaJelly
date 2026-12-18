package expo.modules.mpvplayer.cast.output

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.filled.VolumeOff
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Tv
import androidx.compose.material.icons.outlined.PhoneAndroid
import androidx.compose.material.icons.outlined.SettingsRemote
import androidx.compose.material.icons.outlined.Speaker
import androidx.compose.material.icons.outlined.StopCircle
import androidx.compose.material.icons.outlined.TabletAndroid
import androidx.compose.material.icons.outlined.Tv
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupPositionProvider
import androidx.compose.ui.window.PopupProperties
import expo.modules.mpvplayer.cast.target.RemoteTargetConstants
import expo.modules.mpvplayer.nativeplayer.ui.HillsSlimSlider
import expo.modules.mpvplayer.nativeplayer.ui.PlayerAccentColor
import expo.modules.mpvplayer.nativeplayer.ui.PlayerPillBorder
import expo.modules.mpvplayer.nativeplayer.ui.PlayerPillBorderWidth
import expo.modules.mpvplayer.nativeplayer.ui.PlayerPopoverDivider
import expo.modules.mpvplayer.nativeplayer.ui.PlayerPopoverSurface
import expo.modules.mpvplayer.nativeplayer.ui.PlayerTextPrimary
import expo.modules.mpvplayer.nativeplayer.ui.PlayerTextSecondary
import kotlin.math.roundToInt

// The output sheet's drawing: it follows the controller's state and hands every tap back to it.

private val SheetColor = Color(0xFF141519)
private val RowColor = Color.White.copy(alpha = 0.05f)
private val SelectedRowColor = Color.White.copy(alpha = 0.13f)
private val SelectedRowBorder = Color.White.copy(alpha = 0.28f)
private val CaptionColor = Color.White.copy(alpha = 0.58f)
private val FailureColor = Color(0xFFFF6961)
private val ModalBackdropColor = Color(0x9E04060A) // rgba(4, 6, 10, 0.62) — matches JS DlnaCastSheet

/**
 * Centered floating Hills card when opened without a button anchor (player More menu, both portrait and landscape),
 * matching JS `DlnaCastSheet` and `SubtitleSearchPanel`. Anchored calls keep popover on wide windows (>= 600dp)
 * and bottom sheet on compact windows.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun OutputSheetHost(
    controller: OutputSheetController,
    strings: OutputPickerStrings,
    anchor: IntRect?,
    onDismiss: () -> Unit,
) {
    var state by remember { mutableStateOf(controller.state) }
    DisposableEffect(controller) {
        controller.onState = { state = it }
        state = controller.state
        onDispose { controller.onState = null }
    }
    val widthDp = LocalConfiguration.current.screenWidthDp
    val heightDp = LocalConfiguration.current.screenHeightDp
    val density = LocalDensity.current.density

    if (anchor == null) {
        Dialog(
            onDismissRequest = onDismiss,
            properties = DialogProperties(
                dismissOnBackPress = true,
                dismissOnClickOutside = true,
                usePlatformDefaultWidth = false,
                decorFitsSystemWindows = false,
            ),
        ) {
            Box(modifier = Modifier.fillMaxSize()) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(ModalBackdropColor)
                        .pointerInput(Unit) { detectTapGestures { onDismiss() } }
                )
                BoxWithConstraints(
                    modifier = Modifier
                        .fillMaxSize()
                        .windowInsetsPadding(WindowInsets.safeDrawing)
                        .padding(20.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    val cardShape = RoundedCornerShape(18.dp)
                    val maxCardHeight = (maxHeight * 0.86f).coerceAtLeast(220.dp)
                    Column(
                        modifier = Modifier
                            .widthIn(max = 420.dp)
                            .fillMaxWidth()
                            .pointerInput(Unit) {}
                            .heightIn(max = maxCardHeight)
                            .clip(cardShape)
                            .background(SheetColor)
                            .border(0.5.dp, Color.White.copy(alpha = 0.14f), cardShape)
                    ) {
                        OutputSheetContent(
                            state = state,
                            strings = strings,
                            controller = controller,
                            onDismiss = onDismiss,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            }
        }
        return
    }

    when (outputLayout(widthDp)) {
        OutputLayout.SHEET ->
            ModalBottomSheet(
                onDismissRequest = onDismiss,
                sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
                containerColor = SheetColor,
                contentColor = PlayerTextPrimary,
            ) {
                OutputSheetContent(
                    state = state,
                    strings = strings,
                    controller = controller,
                    onDismiss = onDismiss,
                    modifier = Modifier.navigationBarsPadding(),
                )
            }
        OutputLayout.POPOVER ->
            Popup(
                popupPositionProvider = remember(anchor, density) { AnchorPosition(anchor, density) },
                onDismissRequest = onDismiss,
                properties = PopupProperties(focusable = true, dismissOnBackPress = true, dismissOnClickOutside = true),
            ) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = SheetColor,
                    contentColor = PlayerTextPrimary,
                    border = BorderStroke(PlayerPillBorderWidth, PlayerPillBorder),
                    shadowElevation = 14.dp,
                    modifier = Modifier
                        .widthIn(max = RemoteTargetConstants.POPOVER_MAX_WIDTH_DP.dp)
                        .heightIn(max = popoverMaxHeightDp(heightDp).dp),
                ) {
                    OutputSheetContent(
                        state = state,
                        strings = strings,
                        controller = controller,
                        onDismiss = onDismiss,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
    }
}

/**
 * Below the button, its right edges aligned, kept inside the window; above it without the room below, its bottom edge
 * inside the window first. Centred with no button to point at.
 */
internal class AnchorPosition(private val anchor: IntRect?, private val density: Float) : PopupPositionProvider {
    override fun calculatePosition(
        anchorBounds: IntRect,
        windowSize: IntSize,
        layoutDirection: LayoutDirection,
        popupContentSize: IntSize,
    ): IntOffset {
        val margin = (RemoteTargetConstants.POPOVER_MARGIN_DP * density).roundToInt()
        val button = anchor
            ?: return IntOffset((windowSize.width - popupContentSize.width) / 2, (windowSize.height - popupContentSize.height) / 2)
        val maxX = (windowSize.width - popupContentSize.width - margin).coerceAtLeast(margin)
        val x = (button.right - popupContentSize.width).coerceIn(margin, maxX)
        val below = button.bottom + margin / 2
        val y =
            if (below + popupContentSize.height <= windowSize.height - margin) below
            else
                (button.top - margin / 2 - popupContentSize.height)
                    .coerceAtLeast(margin)
                    .coerceAtMost(windowSize.height - margin - popupContentSize.height)
                    // Taller than the window, it keeps its top: the cap reads the screen, which can be taller.
                    .coerceAtLeast(0)
        return IntOffset(x, y)
    }
}

@Composable
private fun OutputSheetContent(
    state: OutputSheetState,
    strings: OutputPickerStrings,
    controller: OutputSheetController,
    onDismiss: () -> Unit,
    modifier: Modifier,
) {
    Column(modifier = modifier.fillMaxWidth()) {
        when (state) {
            is OutputSheetState.List -> {
                OutputSheetHeader(
                    title = strings.get("title"),
                    closeLabel = strings.get("close"),
                    onDismiss = onDismiss,
                )
                HorizontalDivider(thickness = 0.5.dp, color = PlayerPopoverDivider)
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 300.dp)
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    OutputList(state.rows, strings, controller)
                }
            }
            is OutputSheetState.Connected -> {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 560.dp)
                        .verticalScroll(rememberScrollState())
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    ConnectedPanelContent(state, strings, controller, onDismiss)
                }
            }
        }
    }
}

@Composable
private fun OutputSheetHeader(
    title: String,
    closeLabel: String,
    onDismiss: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 13.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Row(
            modifier = Modifier.weight(1f).padding(end = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Icon(
                imageVector = Icons.Outlined.Tv,
                contentDescription = null,
                tint = PlayerTextPrimary,
                modifier = Modifier.size(18.dp),
            )
            Text(
                text = title,
                color = PlayerTextPrimary,
                fontSize = 15.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        Box(
            modifier = Modifier
                .size(32.dp)
                .clip(CircleShape)
                .background(Color.White.copy(alpha = 0.08f))
                .clickable(onClick = onDismiss),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = Icons.Filled.Close,
                contentDescription = closeLabel,
                tint = PlayerTextPrimary,
                modifier = Modifier.size(16.dp),
            )
        }
    }
}

@Composable
private fun OutputList(rows: List<OutputRow>, strings: OutputPickerStrings, controller: OutputSheetController) {
    // Keyed: a press stays with its receiver when discovery sorts another one before it.
    rows.forEach { row ->
        // Keyed by what the row is: a receiver found above the pressed row would otherwise take its place, and the tap.
        key(row.key) {
            when (row) {
                is OutputRow.ThisDevice ->
                    SheetRow(
                        icon = if (row.kind == ThisDeviceKind.TABLET) Icons.Outlined.TabletAndroid else Icons.Outlined.PhoneAndroid,
                        title = strings.get(if (row.kind == ThisDeviceKind.TABLET) "thisTablet" else "thisPhone"),
                        caption = if (row.continueHere) strings.get("continueHere") else row.playing?.let { strings.get("playing") },
                        onClick = { controller.tap(row) },
                    )
                is OutputRow.Device -> DeviceRow(row, strings, controller)
                is OutputRow.AirPlay ->
                    SheetRow(
                        icon = Icons.Outlined.Tv,
                        title = strings.get("airPlay"),
                        caption = row.activeRoute ?: strings.get("airPlayCaption"),
                        onClick = { controller.tap(row) },
                    )
                is OutputRow.DlnaHeader ->
                    Text(
                        text = strings.get("dlna"),
                        color = CaptionColor,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(start = 4.dp, top = 6.dp, bottom = 2.dp),
                    )
                is OutputRow.Dlna ->
                    SheetRow(
                        icon = if (row.connected) Icons.Filled.Tv else Icons.Outlined.Tv,
                        title = row.name,
                        caption = if (row.connected) strings.get("dlnaConnected") else null,
                        selected = row.connected,
                        onClick = { controller.tap(row) },
                        trailing = {
                            when {
                                row.connected -> Icon(Icons.Filled.CheckCircle, contentDescription = null, tint = PlayerAccentColor, modifier = Modifier.size(19.dp))
                                else -> Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = Color.White.copy(alpha = 0.40f), modifier = Modifier.size(16.dp))
                            }
                        },
                    )
                is OutputRow.Status -> StatusRow(row, strings, controller)
            }
        }
    }
}

@Composable
private fun DeviceRow(row: OutputRow.Device, strings: OutputPickerStrings, controller: OutputSheetController) {
    val status = row.status
    SheetRow(
        icon = when {
            row.videoOut && status == DeviceStatus.Connected -> Icons.Filled.Tv
            row.videoOut -> Icons.Outlined.Tv
            else -> Icons.Outlined.Speaker
        },
        title = row.name,
        caption = when (status) {
            DeviceStatus.Idle -> strings.get("castCaption")
            DeviceStatus.Connecting -> strings.get("connecting")
            DeviceStatus.Connected -> strings.get("connected")
            is DeviceStatus.Failed -> strings.cause(status.cause)
        },
        captionColor = if (status is DeviceStatus.Failed) FailureColor else CaptionColor,
        selected = status == DeviceStatus.Connected,
        onClick = { controller.tap(row) },
        trailing = {
            when (status) {
                DeviceStatus.Connecting -> {
                    CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp, color = Color.White)
                    TextButton(onClick = { controller.cancel() }) { Text(strings.get("cancel"), color = PlayerAccentColor) }
                }
                DeviceStatus.Connected -> Icon(Icons.Filled.CheckCircle, contentDescription = null, tint = PlayerAccentColor, modifier = Modifier.size(19.dp))
                else -> Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = Color.White.copy(alpha = 0.40f), modifier = Modifier.size(16.dp))
            }
        },
    )
}

@Composable
private fun StatusRow(row: OutputRow.Status, strings: OutputPickerStrings, controller: OutputSheetController) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 4.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (row.status == SheetStatus.SEARCHING) {
            CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = CaptionColor)
        }
        Text(
            text = strings.get(
                when (row.status) {
                    SheetStatus.SEARCHING -> "searching"
                    SheetStatus.NO_DEVICES -> "noDevices"
                    SheetStatus.PLAY_SERVICES_MISSING -> "playServicesMissing"
                    SheetStatus.PLAY_SERVICES_UPDATE -> "playServicesUpdate"
                },
            ),
            color = CaptionColor,
            fontSize = 13.sp,
            modifier = Modifier.weight(1f),
        )
        if (row.status == SheetStatus.PLAY_SERVICES_MISSING || row.status == SheetStatus.PLAY_SERVICES_UPDATE) {
            TextButton(onClick = { controller.tap(row) }) { Text(strings.get("playServicesAction"), color = PlayerAccentColor) }
        }
    }
}

@Composable
private fun ConnectedPanelContent(
    panel: OutputSheetState.Connected,
    strings: OutputPickerStrings,
    controller: OutputSheetController,
    onDismiss: () -> Unit,
) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Box(
            modifier = Modifier
                .size(36.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(Color.White.copy(alpha = 0.08f)),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                if (panel.videoOut) Icons.Filled.Tv else Icons.Outlined.Speaker,
                contentDescription = null,
                tint = PlayerAccentColor,
                modifier = Modifier.size(18.dp),
            )
        }
        Column(modifier = Modifier.weight(1f)) {
            Text(
                panel.target.name,
                color = PlayerTextPrimary,
                fontSize = 15.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                strings.get(if (panel.reconnecting) "reconnecting" else "connected"),
                color = CaptionColor,
                fontSize = 12.sp,
            )
        }
        Box(
            modifier = Modifier
                .clip(CircleShape)
                .background(Color.White.copy(alpha = 0.10f))
                .clickable(enabled = panel.canChange) { controller.change() }
                .padding(horizontal = 10.dp, vertical = 5.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                strings.get("change"),
                color = if (panel.canChange) PlayerTextPrimary else CaptionColor,
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
            )
        }
        Box(
            modifier = Modifier
                .size(32.dp)
                .clip(CircleShape)
                .background(Color.White.copy(alpha = 0.08f))
                .clickable(onClick = onDismiss),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = Icons.Filled.Close,
                contentDescription = strings.get("close"),
                tint = PlayerTextPrimary,
                modifier = Modifier.size(16.dp),
            )
        }
    }
    HorizontalDivider(thickness = 0.5.dp, color = PlayerPopoverDivider)
    if (panel.showsVolume) VolumeRow(panel, strings, controller)
    if (panel.canHandOff) {
        SheetRow(
            icon = if (panel.videoOut) Icons.Outlined.Tv else Icons.Outlined.Speaker,
            title = strings.playOn(panel.target.name),
            caption = null,
            onClick = { controller.handOff() },
        )
    }
    if (panel.canStop) {
        SheetRow(
            icon = Icons.Outlined.SettingsRemote,
            title = strings.get("remote"),
            caption = panel.receiverTitle,
            onClick = { controller.remote() },
        )
    }
    SheetRow(
        icon = if (panel.canStop) Icons.Outlined.StopCircle else Icons.Filled.Close,
        title = strings.get(if (panel.canStop) "stopPlayback" else "disconnect"),
        caption = null,
        onClick = { controller.stop() },
    )
}

@Composable
private fun VolumeRow(panel: OutputSheetState.Connected, strings: OutputPickerStrings, controller: OutputSheetController) {
    var dragged by remember { mutableStateOf<Float?>(null) }
    val level = (panel.volume ?: 0.0).toFloat()
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(RowColor)
            .padding(horizontal = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        // The button's own content color, so a disabled one dims.
        IconButton(
            onClick = { controller.toggleMute() },
            enabled = panel.canMute,
            modifier = Modifier.size(36.dp),
        ) {
            Icon(
                if (panel.muted) Icons.AutoMirrored.Filled.VolumeOff else Icons.AutoMirrored.Filled.VolumeUp,
                contentDescription = strings.get(if (panel.muted) "unmute" else "mute"),
                modifier = Modifier.size(18.dp),
            )
        }
        val volumeLabel = strings.get("volume")
        HillsSlimSlider(
            value = level,
            onValueChange = {
                dragged = it
                controller.dragVolume(it.toDouble())
            },
            onValueChangeFinished = {
                dragged?.let { controller.releaseVolume(it.toDouble()) }
                dragged = null
            },
            enabled = panel.canSetVolume,
            trackHeight = 4.dp,
            thumbSize = 16.dp,
            activeTrackColor = PlayerAccentColor,
            modifier = Modifier
                .weight(1f)
                .padding(horizontal = 4.dp)
                .semantics { contentDescription = volumeLabel },
        )
        Text(
            text = (level * 100).roundToInt().toString(),
            color = PlayerTextPrimary,
            fontSize = 13.sp,
            modifier = Modifier
                // Wide enough for "100" at the default size, so the slider holds still while it moves; a large font widens it.
                .widthIn(min = 40.dp)
                .padding(start = 8.dp),
        )
    }
}

@Composable
private fun SheetRow(
    icon: ImageVector,
    title: String,
    caption: String?,
    onClick: () -> Unit,
    captionColor: Color = CaptionColor,
    selected: Boolean = false,
    trailing: @Composable () -> Unit = {},
) {
    val rowShape = RoundedCornerShape(12.dp)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(rowShape)
            .background(if (selected) SelectedRowColor else RowColor)
            .then(
                if (selected) Modifier.border(0.5.dp, SelectedRowBorder, rowShape) else Modifier
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 11.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(36.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(Color.White.copy(alpha = 0.08f)),
            contentAlignment = Alignment.Center,
        ) {
            Icon(icon, contentDescription = null, tint = PlayerTextPrimary, modifier = Modifier.size(18.dp))
        }
        Spacer(Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                title,
                color = PlayerTextPrimary,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            // A failure says why in full, however large the text: the row grows instead.
            caption?.let { Text(it, color = captionColor, fontSize = 12.sp) }
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) { trailing() }
    }
}
