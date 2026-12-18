# Subtitle fallback fonts (iOS / tvOS & Android)

These faces exist for **libass inside the MPV player**, not for the React Native UI.
All four faces are bundled on iOS/tvOS (wired into mpv by
`MPVLayerRenderer.setupSubtitleFonts()`), and `NotoSans-Regular.ttf` is also bundled
on Android (copied to `<mpvDir>/fonts/` and prioritized in `<mpvDir>/fonts.conf` by
`MpvFontConfig`) so fontconfig resolves `sans-serif` and ASCII spaces deterministically
instead of picking OEM/clock fonts from `/system/fonts/`.

Android still uses system CJK/RTL faces (`/system/fonts/` and `/product/fonts/`) via
fontconfig aliases so the APK does not need the 16 MB CJK font.

## Why they are needed

MPVKit builds libass with the **CoreText** font provider. CoreText answers a
fallback query with a font *name*, which libass then has to open as a *file*.
Since iOS 18 the system CJK face moved to
`/System/Library/PrivateFrameworks/FontServices.framework/CorePrivate/PingFangUI.ttc`,
which a sandboxed app cannot read — and it uses a nonstandard `hvgl` table that
FreeType cannot parse anyway. Apple's guidance is to ship your own font rather
than read system font files.

See https://github.com/streamyfin/streamyfin/issues/1789.

## Files

| File | Covers | Slot in libass' lookup |
| --- | --- | --- |
| `NotoSans-Regular.ttf` | Latin (incl. Latin Extended-A), Greek, Cyrillic | `--sub-font` — glyph-checked |
| `NotoSansArabic-Regular.ttf` | Arabic | font DB, via CoreText fallback |
| `NotoSansHebrew-Regular.ttf` | Hebrew | font DB, via CoreText fallback |
| `NotoSansCJKsc-Regular.otf` | CJK, Kana, Hangul | linked as `subfont.ttf` — blind last resort |

## Provenance

- `NotoSans-Regular.ttf`, `NotoSansArabic-Regular.ttf`, `NotoSansHebrew-Regular.ttf`
  — https://github.com/notofonts/notofonts.github.io (`fonts/<family>/hinted/ttf/`)
- `NotoSansCJKsc-Regular.otf`
  — https://github.com/notofonts/noto-cjk (`Sans/OTF/SimplifiedChinese/`)
  sha256 `2c76254f6fc379fddfce0a7e84fb5385bb135d3e399294f6eeb6680d0365b74b`

At runtime, the renderer creates lightweight links from its cache directory to these
immutable bundle resources. This keeps the font cache out of backups and avoids
copying 17 MB during player startup.

All are licensed under the SIL Open Font License 1.1 — see `OFL.txt`.
