package expo.modules.mpvplayer.nativeplayer.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

// Hills minimalist dark-glass visual tokens.
val PlayerDarkScrim = Color(0x9E080C12)
val PlayerPillBackground = Color(0xA81C2128)
val PlayerPillHover = Color(0xB82B3139)
val PlayerPillPressed = Color(0xC7343B43)
val PlayerPillBorder = Color(0x1FFFFFFF)
val PlayerTextPrimary = Color(0xFFF5F7FA)
val PlayerTextSecondary = Color(0xFFBBC1C9)
val PlayerIconDisabled = Color(0x57F5F7FA)
val PlayerSurfaceDark = Color(0xFF181D25)
val PlayerPopoverSurface = Color(0xF2161B23)
val PlayerPopoverDivider = Color(0x18FFFFFF)
val PlayerPopoverSelected = Color(0x1CFFFFFF)
val PlayerPopoverPressed = Color(0x29FFFFFF)
val PlayerDangerTint = Color(0xFFEF9298)
val PlayerPillHeight = 42.dp
val PlayerPillRadius = 21.dp
val PlayerPillButtonSize = 36.dp
val PlayerPillBorderWidth = 0.75.dp
val PlayerEdgeHorizontalMin = 14.dp
val PlayerHeaderIconSize = 21.dp
val PlayerBottomIconSize = 21.dp
val PlayerFeedbackIconSize = 16.dp
// Primary Hills white accent — keep in sync with constants/Colors.ts `primary`.
val PlayerAccentColor = Color(0xFFFFFFFF)
val PlayerTrackBackground = Color(0x3DFFFFFF)

/** What is active or chosen takes this color where a screen provides one (the remote screen does): the chosen
 *  track's check in a menu, the current episode in the list. Null keeps the local chrome's look. */
val LocalPlayerActiveColor = staticCompositionLocalOf<Color?> { null }
val PlayerBufferTrack = Color(0x6BFFFFFF)
val PlayerProgressTrack = Color(0xFFFFFFFF)
// The LIVE badge red, keep in sync with constants/Colors.ts `live`.
val PlayerLiveBadgeColor = Color(0xFFEF4444)

private val DarkColorScheme = darkColorScheme(
    primary = PlayerTextPrimary,
    secondary = PlayerAccentColor,
    background = Color(0xFF0B1118),
    surface = PlayerSurfaceDark,
    onPrimary = Color(0xFF10151B),
    onSecondary = PlayerTextPrimary,
    onBackground = PlayerTextPrimary,
    onSurface = PlayerTextPrimary,
)

@Composable
fun PlayerTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = DarkColorScheme,
        content = content
    )
}
