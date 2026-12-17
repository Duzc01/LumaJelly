package expo.modules.herocarousel

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.io.File
import java.nio.file.Files

class HeroImageDiskCacheTest {
  @Test
  fun canonicalKeyNormalizesParamOrderAndStripsAuthParams() {
    val first = canonicalHeroImageCacheKey(
      "https://MEDIA.EXAMPLE.COM:443/Items/42/Images/Backdrop?tag=abc&width=1280&api_key=secret1#frag"
    )
    val second = canonicalHeroImageCacheKey(
      "https://media.example.com/Items/42/Images/Backdrop?width=1280&tag=abc&Token=rotated"
    )
    assertEquals(first, second)
    assertEquals(
      "https://media.example.com/Items/42/Images/Backdrop?width=1280&tag=abc",
      first
    )
  }

  @Test
  fun canonicalKeyPreservesDistinctTags() {
    val tagA = canonicalHeroImageCacheKey("https://media.example.com/Items/1/Images/Primary?tag=a")
    val tagB = canonicalHeroImageCacheKey("https://media.example.com/Items/1/Images/Primary?tag=b")
    assertNotEquals(tagA, tagB)
  }

  @Test
  fun putAndGetRoundTripAndEvictOldestEntryByLru() {
    val tempDir: File = Files.createTempDirectory("hero_disk_cache_test").toFile()
    try {
      var clock = 1_000L
      val cache = HeroImageDiskCache(
        cacheDir = tempDir,
        maxBytes = 10L,
        maxAgeMs = 60_000L,
        nowMs = { clock }
      )

      val urlA = "https://example.com/a.jpg"
      val urlB = "https://example.com/b.jpg"
      val urlC = "https://example.com/c.jpg"

      cache.put(urlA, ByteArray(5) { 1 })
      clock += 1_000L
      cache.put(urlB, ByteArray(5) { 2 })

      // Touch urlA so urlB becomes the least recently used entry.
      clock += 1_000L
      assertArrayEquals(ByteArray(5) { 1 }, cache.get(urlA))

      // Adding urlC (5 bytes) exceeds maxBytes=10, evicting urlB while keeping urlA.
      clock += 1_000L
      cache.put(urlC, ByteArray(5) { 3 })

      assertArrayEquals(ByteArray(5) { 1 }, cache.get(urlA))
      assertNull(cache.get(urlB))
      assertArrayEquals(ByteArray(5) { 3 }, cache.get(urlC))

      cache.clear()
      assertNull(cache.get(urlA))
      assertNull(cache.get(urlC))
    } finally {
      tempDir.deleteRecursively()
    }
  }

  @Test
  fun expiredEntriesReturnNullAndAreRemoved() {
    val tempDir: File = Files.createTempDirectory("hero_disk_cache_ttl").toFile()
    try {
      var clock = 10_000L
      val cache = HeroImageDiskCache(
        cacheDir = tempDir,
        maxBytes = 1024L,
        maxAgeMs = 5_000L,
        nowMs = { clock }
      )

      val url = "https://example.com/expired.jpg"
      cache.put(url, ByteArray(4) { 7 })
      clock += 6_000L
      assertNull(cache.get(url))
    } finally {
      tempDir.deleteRecursively()
    }
  }
}
