package expo.modules.mpvplayer

import java.io.File

/**
 * Generates and atomically writes `<mpvDir>/fonts.conf` for Android libmpv/libass.
 *
 * Android ships no `/etc/fonts/fonts.conf`. Without an explicit configuration,
 * fontconfig inside libmpv falls back to an un-aliased scan of `/system/fonts/`,
 * where OEM/lockscreen fonts (e.g. `AndroidClock.ttf`, `MiClock*`, or custom
 * variable fonts on HyperOS/MIUI) can sort ahead of `Roboto`/`Noto Sans` and
 * claim `U+0020` (ASCII space) with zero advance width — collapsing all spaces
 * in bilingual ASS subtitles.
 *
 * Putting our bundled static `Noto Sans` (`NotoSans-Regular.ttf`) first in the
 * `sans-serif` fallback chain — followed by `Roboto` and system CJK families —
 * guarantees deterministic space/Latin metrics while keeping full CJK/RTL
 * coverage and preserving embedded MKV font attachments.
 */
internal object MpvFontConfig {
    const val CONFIG_FILE_NAME = "fonts.conf"

    private val SANS_PREFER_FAMILIES = listOf(
        "Noto Sans",
        "Roboto",
        "Noto Sans CJK SC",
        "Noto Sans CJK TC",
        "Noto Sans CJK JP",
        "Noto Sans CJK KR",
        "Droid Sans Fallback",
    )

    private val SERIF_PREFER_FAMILIES = listOf(
        "Noto Serif",
        "Noto Serif CJK SC",
        "Noto Sans",
        "Roboto",
        "Noto Sans CJK SC",
    )

    private val MONOSPACE_PREFER_FAMILIES = listOf(
        "Droid Sans Mono",
        "Roboto Mono",
        "Noto Sans Mono",
        "Noto Sans",
    )

    private val SANS_ALIASES = listOf(
        "sans-serif",
        "Arial",
        "Helvetica",
        "Verdana",
        "Tahoma",
        "Trebuchet MS",
        "Segoe UI",
        "Calibri",
        "Microsoft YaHei",
        "微软雅黑",
        "SimHei",
        "黑体",
        "PingFang SC",
        "Source Han Sans",
        "Source Han Sans SC",
        "思源黑体",
        "WenQuanYi Micro Hei",
        "文泉驿微米黑",
        "STHeiti",
        "Hiragino Sans GB",
        "方正准圆_GBK",
        "方正黑体_GBK",
    )

    private val SERIF_ALIASES = listOf(
        "serif",
        "SimSun",
        "宋体",
        "NSimSun",
        "新宋体",
        "FangSong",
        "仿宋",
        "KaiTi",
        "楷体",
    )

    private val REJECTED_FONT_GLOBS = listOf(
        "/system/fonts/*Clock*",
        "/product/fonts/*Clock*",
        "/system_ext/fonts/*Clock*",
        "/system/fonts/AndroidClock*",
    )

    internal fun buildXml(fontsDirPath: String, cacheDirPath: String): String = buildString {
        appendLine("<fontconfig>")
        appendLine("    <dir>${escapeXml(fontsDirPath)}</dir>")
        appendLine("    <dir>/system/fonts/</dir>")
        appendLine("    <dir>/product/fonts/</dir>")
        appendLine("    <dir>/system_ext/fonts/</dir>")
        appendLine()
        appendLine("    <cachedir>${escapeXml(cacheDirPath)}</cachedir>")
        appendLine()
        appendLine("    <selectfont>")
        appendLine("        <rejectfont>")
        REJECTED_FONT_GLOBS.forEach { glob ->
            appendLine("            <glob>${escapeXml(glob)}</glob>")
        }
        appendLine("        </rejectfont>")
        appendLine("    </selectfont>")
        appendLine()
        SANS_ALIASES.forEach { family ->
            appendAlias(family, SANS_PREFER_FAMILIES)
        }
        SERIF_ALIASES.forEach { family ->
            appendAlias(family, SERIF_PREFER_FAMILIES)
        }
        appendAlias("monospace", MONOSPACE_PREFER_FAMILIES)
        appendLine("</fontconfig>")
    }

    internal fun writeTo(
        mpvDir: File,
        fontsDir: File,
        fontconfigCacheDir: File,
        warn: (String) -> Unit = {},
    ): File? {
        return try {
            if (!mpvDir.exists()) mpvDir.mkdirs()
            if (!fontconfigCacheDir.exists()) fontconfigCacheDir.mkdirs()

            val configFile = File(mpvDir, CONFIG_FILE_NAME)
            val xml = buildXml(fontsDir.absolutePath, fontconfigCacheDir.absolutePath)

            if (configFile.exists() && configFile.readText(Charsets.UTF_8) == xml) {
                return configFile
            }

            val tempFile = File(mpvDir, "$CONFIG_FILE_NAME.tmp")
            tempFile.writeText(xml, Charsets.UTF_8)
            if (!tempFile.renameTo(configFile)) {
                // Fallback if renameTo cannot overwrite on some filesystems.
                configFile.writeText(xml, Charsets.UTF_8)
                tempFile.delete()
            }
            configFile
        } catch (e: Exception) {
            warn("Failed to write $CONFIG_FILE_NAME: ${e.message}")
            null
        }
    }

    private fun StringBuilder.appendAlias(family: String, preferred: List<String>) {
        appendLine("    <alias>")
        appendLine("        <family>${escapeXml(family)}</family>")
        appendLine("        <prefer>")
        preferred.forEach { target ->
            appendLine("            <family>${escapeXml(target)}</family>")
        }
        appendLine("        </prefer>")
        appendLine("    </alias>")
    }

    internal fun escapeXml(value: String): String = buildString(value.length) {
        value.forEach { ch ->
            when (ch) {
                '&' -> append("&amp;")
                '<' -> append("&lt;")
                '>' -> append("&gt;")
                '"' -> append("&quot;")
                '\'' -> append("&apos;")
                else -> append(ch)
            }
        }
    }
}
