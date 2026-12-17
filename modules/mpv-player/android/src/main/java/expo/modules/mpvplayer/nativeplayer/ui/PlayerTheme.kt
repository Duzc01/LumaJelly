package expo.modules.mpvplayer.nativeplayer.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

// Hills dark-glass visual tokens (matches o03 / g87 palette).
val PlayerDarkScrim = Color(0xAD0B1118)
val PlayerPillBackground = Color(0x991C2128)
val PlayerPillHover = Color(0xB82B3139)
val PlayerPillPressed = Color(0xC7343B43)
val PlayerPillBorder = Color(0x1AFFFFFF)
val PlayerTextPrimary = Color(0xFFF5F7FA)
val PlayerTextSecondary = Color(0xFFBBC1C9)
val PlayerSurfaceDark = Color(0xFF181D25)
val PlayerDangerTint = Color(0xFFEF9298)
// Primary Hills white accent — keep in sync with constants/Colors.ts `primary`.
val PlayerAccentColor = Color(0xFFFFFFFF)
val PlayerTrackBackground = Color(0x38FFFFFF)

/** What is active or chosen takes this color where a screen provides one (the remote screen does): the chosen
 *  track's check in a menu, the current episode in the list. Null keeps the local chrome's look. */
val LocalPlayerActiveColor = staticCompositionLocalOf<Color?> { null }
val PlayerBufferTrack = Color(0x66FFFFFF)
val PlayerProgressTrack = Color(0xFFF5F7FA)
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
