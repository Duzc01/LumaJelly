package expo.modules.mpvplayer

import java.io.File
import java.nio.file.Files
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MpvFontConfigTest {
    @Test
    fun putsBundledFontsDirBeforeSystemFontsAndRejectsClockFonts() {
        val xml = MpvFontConfig.buildXml("/app/mpv/fonts", "/app/cache/fontconfig")

        val bundledIndex = xml.indexOf("<dir>/app/mpv/fonts</dir>")
        val systemIndex = xml.indexOf("<dir>/system/fonts/</dir>")
        val productIndex = xml.indexOf("<dir>/product/fonts/</dir>")
        assertTrue(bundledIndex >= 0)
        assertTrue(systemIndex > bundledIndex)
        assertTrue(productIndex > systemIndex)
        assertTrue(xml.contains("<cachedir>/app/cache/fontconfig</cachedir>"))
        assertTrue(xml.contains("<glob>/system/fonts/*Clock*</glob>"))
        assertTrue(xml.contains("<glob>/product/fonts/*Clock*</glob>"))
    }

    @Test
    fun prioritizesNotoSansThenRobotoThenCjkForSansSerifAndCommonAssFonts() {
        val xml = MpvFontConfig.buildXml("/app/mpv/fonts", "/app/cache/fontconfig")

        val sansBlockStart = xml.indexOf("<family>sans-serif</family>")
        assertTrue(sansBlockStart >= 0)
        val notoIndex = xml.indexOf("<family>Noto Sans</family>", sansBlockStart)
        val robotoIndex = xml.indexOf("<family>Roboto</family>", sansBlockStart)
        val cjkIndex = xml.indexOf("<family>Noto Sans CJK SC</family>", sansBlockStart)
        assertTrue(notoIndex > sansBlockStart)
        assertTrue(robotoIndex > notoIndex)
        assertTrue(cjkIndex > robotoIndex)

        assertTrue(xml.contains("<family>微软雅黑</family>"))
        assertTrue(xml.contains("<family>思源黑体</family>"))
        assertTrue(xml.contains("<family>Arial</family>"))
        assertTrue(xml.contains("<family>monospace</family>"))
    }

    @Test
    fun escapesXmlCharactersInPaths() {
        val xml = MpvFontConfig.buildXml("/data/a&b<c>", "/cache/x\"y'z")

        assertTrue(xml.contains("<dir>/data/a&amp;b&lt;c&gt;</dir>"))
        assertTrue(xml.contains("<cachedir>/cache/x&quot;y&apos;z</cachedir>"))
    }

    @Test
    fun writesAtomicallyAndIsIdempotent() {
        val root = Files.createTempDirectory("mpv-font-config-test").toFile()
        try {
            val mpvDir = File(root, "mpv")
            val fontsDir = File(mpvDir, "fonts")
            val cacheDir = File(root, "cache/fontconfig")
            val warnings = mutableListOf<String>()

            val first = MpvFontConfig.writeTo(mpvDir, fontsDir, cacheDir, warnings::add)
            assertNotNull(first)
            assertTrue(first!!.exists())
            assertEquals(emptyList<String>(), warnings)
            val originalContent = first.readText(Charsets.UTF_8)

            val second = MpvFontConfig.writeTo(mpvDir, fontsDir, cacheDir, warnings::add)
            assertEquals(first.absolutePath, second?.absolutePath)
            assertEquals(originalContent, second?.readText(Charsets.UTF_8))
            assertEquals(emptyList<String>(), warnings)
        } finally {
            root.deleteRecursively()
        }
    }
}
