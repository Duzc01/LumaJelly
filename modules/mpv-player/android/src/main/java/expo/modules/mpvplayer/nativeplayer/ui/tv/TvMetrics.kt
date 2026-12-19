package expo.modules.mpvplayer.nativeplayer.ui.tv

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.dp

/**
 * The chrome's shared palette. Every floating surface uses the same glass
 * recipe (translucent fill + hairline + sheen, see Modifier.tvGlass) and
 * every piece of content the same white ramp — per-component grays are what
 * made the chrome read as flat, mismatched stickers.
 */
object TvPalette {
    val DarkScrim = Color(0x9E080C12)
    val SurfaceGlass = Color(0xA81C2128)
    val SurfaceGlassStrong = Color(0xF2161B23)
    val Hairline = Color(0x22FFFFFF)
    val Divider = Color(0x18FFFFFF)
    val SheenTop = Color.White.copy(alpha = 0.05f)

    val OnSurface = Color(0xFFF5F7FA)
    val OnSurfaceDim = Color(0xFFBBC1C9)
    val OnSurfaceFaint = Color(0x88F5F7FA)

    val FocusFill = Color.White
    val OnFocus = Color(0xFF10151B)

    val RowFill = Color(0x0DFFFFFF)
    val RowSelected = Color(0x1CFFFFFF)
}

/**
 * The one surface treatment for everything floating over video: translucent
 * fill, faint top sheen, hairline edge. Apply through this modifier only, so
 * the look cannot drift per component.
 */
fun Modifier.tvGlass(
    shape: Shape,
    strong: Boolean = false,
    sheen: Boolean = true
): Modifier {
    val base = this
        .clip(shape)
        .background(if (strong) TvPalette.SurfaceGlassStrong else TvPalette.SurfaceGlass)
    val lit = if (sheen) {
        base.background(
            Brush.verticalGradient(
                0f to TvPalette.SheenTop,
                0.45f to Color.Transparent
            )
        )
    } else {
        base
    }
    return lit.border(1.dp, TvPalette.Hairline, shape)
}

object TvMetrics {
    val INSET_H = 48.dp
    val INSET_V = 27.dp
    val FLOATING_BOTTOM_INSET = 47.dp

    val POSTER_WIDTH = 300.dp
    val POSTER_HEIGHT = 168.dp
    val POSTER_CORNER = 12.dp

    val CONTROL_SIZE = 46.dp
    val PILL_BUTTON_SIZE = 42.dp
    val ICON_SIZE = 22.dp
    val RADIUS_PANEL = 20.dp
    val PANEL_EDGE_PADDING = 24.dp

    val SCRIM_HEIGHT = 110.dp
    val TEXT_INSET_H = 14.dp
    val TEXT_INSET_V = 12.dp
}

@Composable
fun TvPosterScrim(modifier: Modifier = Modifier) {
    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(TvMetrics.SCRIM_HEIGHT)
            .background(
                Brush.verticalGradient(
                    colors = listOf(
                        Color.Black.copy(alpha = 0f),
                        Color.Black.copy(alpha = 0.55f),
                        Color.Black.copy(alpha = 0.85f)
                    )
                )
            )
    )
}
