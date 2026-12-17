package expo.modules.herocarousel

import java.io.File
import java.net.URI
import java.net.URLDecoder
import java.net.URLEncoder
import java.security.MessageDigest
import java.util.Locale

internal const val HERO_DISK_CACHE_DIR_NAME = "hero_image_disk_cache"
internal const val HERO_DISK_CACHE_MAX_BYTES_STANDARD = 100L * 1024L * 1024L // 100 MiB
internal const val HERO_DISK_CACHE_MAX_BYTES_LOW_RAM = 40L * 1024L * 1024L // 40 MiB
internal const val HERO_DISK_CACHE_MAX_AGE_MS = 14L * 24L * 60L * 60L * 1000L // 14 days

private val VOLATILE_AUTH_PARAMS = setOf(
  "api_key",
  "apikey",
  "token",
  "x-emby-token",
  "x-mediabrowser-token"
)

private val CANONICAL_PARAM_PRIORITY = mapOf(
  "fillWidth" to 0,
  "fillHeight" to 1,
  "maxWidth" to 2,
  "maxHeight" to 3,
  "width" to 4,
  "height" to 5,
  "quality" to 6,
  "tag" to 7,
  "imageIndex" to 8
)

/**
 * Canonicalizes a remote HTTP(S) image URL into a deterministic cache key:
 * - Lowercases scheme and host, removes default ports (:80 / :443), drops fragments
 * - Strips volatile auth query params (`api_key`, `token`, ...)
 * - Sorts remaining params using the same canonical order as `itemImageUrl.ts`
 */
internal fun canonicalHeroImageCacheKey(url: String): String {
  val trimmed = url.trim()
  if (trimmed.isEmpty()) return trimmed
  val parsed = try {
    URI(trimmed)
  } catch (_: Exception) {
    return trimmed
  }
  val scheme = parsed.scheme?.lowercase(Locale.ROOT) ?: return trimmed
  if (scheme != "http" && scheme != "https") return trimmed
  val host = parsed.host?.lowercase(Locale.ROOT) ?: return trimmed
  val port = parsed.port
  val isDefaultPort = (scheme == "http" && port == 80) || (scheme == "https" && port == 443)
  val portSegment = if (port > 0 && !isDefaultPort) ":$port" else ""
  val path = parsed.rawPath?.takeIf { it.isNotEmpty() } ?: "/"

  val rawQuery = parsed.rawQuery
  val query = if (rawQuery.isNullOrEmpty()) {
    ""
  } else {
    val pairs = rawQuery.split("&")
      .asSequence()
      .filter { it.isNotEmpty() }
      .map { pair ->
        val idx = pair.indexOf('=')
        if (idx >= 0) {
          decodeUrlComponent(pair.substring(0, idx)) to decodeUrlComponent(pair.substring(idx + 1))
        } else {
          decodeUrlComponent(pair) to ""
        }
      }
      .filter { (key, _) -> !VOLATILE_AUTH_PARAMS.contains(key.lowercase(Locale.ROOT)) }
      .sortedWith(
        compareBy<Pair<String, String>>(
          { CANONICAL_PARAM_PRIORITY[it.first] ?: Int.MAX_VALUE },
          { it.first },
          { it.second }
        )
      )
      .map { (key, value) -> "${encodeUrlComponent(key)}=${encodeUrlComponent(value)}" }
      .toList()
    if (pairs.isEmpty()) "" else "?${pairs.joinToString("&")}"
  }

  return "$scheme://$host$portSegment$path$query"
}

private fun decodeUrlComponent(value: String): String = try {
  URLDecoder.decode(value, "UTF-8")
} catch (_: Exception) {
  value
}

private fun encodeUrlComponent(value: String): String = try {
  URLEncoder.encode(value, "UTF-8")
    .replace("+", "%20")
    .replace("%7E", "~")
} catch (_: Exception) {
  value
}

internal fun sha256Hex(input: String): String {
  val digest = MessageDigest.getInstance("SHA-256").digest(input.toByteArray(Charsets.UTF_8))
  val chars = CharArray(digest.size * 2)
  val hex = "0123456789abcdef"
  for (index in digest.indices) {
    val byteValue = digest[index].toInt() and 0xFF
    chars[index * 2] = hex[byteValue ushr 4]
    chars[index * 2 + 1] = hex[byteValue and 0x0F]
  }
  return String(chars)
}

/**
 * Lightweight, atomic, URL-keyed L2 disk LRU cache for Hero Carousel images.
 * Stores raw encoded image bytes so different viewport crops/blur variants
 * share a single network download across cold app launches.
 */
internal class HeroImageDiskCache(
  private val cacheDir: File,
  private val maxBytes: Long = HERO_DISK_CACHE_MAX_BYTES_STANDARD,
  private val maxAgeMs: Long = HERO_DISK_CACHE_MAX_AGE_MS,
  private val nowMs: () -> Long = { System.currentTimeMillis() }
) {
  private val lock = Any()

  fun get(url: String): ByteArray? {
    val file = fileForUrl(url)
    if (!file.isFile) return null
    val now = nowMs()
    val age = now - file.lastModified()
    if (maxAgeMs > 0 && age > maxAgeMs) {
      synchronized(lock) {
        file.delete()
      }
      return null
    }
    return try {
      val bytes = file.readBytes()
      if (bytes.isEmpty()) {
        synchronized(lock) { file.delete() }
        null
      } else {
        file.setLastModified(now)
        bytes
      }
    } catch (_: Exception) {
      null
    }
  }

  fun put(url: String, bytes: ByteArray) {
    if (bytes.isEmpty() || bytes.size.toLong() > maxBytes) return
    val target = fileForUrl(url)
    synchronized(lock) {
      try {
        if (!cacheDir.exists()) {
          cacheDir.mkdirs()
        }
        val temp = File(cacheDir, "${target.name}.${Thread.currentThread().id}.${nowMs()}.tmp")
        try {
          temp.writeBytes(bytes)
          if (target.exists()) {
            target.delete()
          }
          if (!temp.renameTo(target)) {
            target.writeBytes(bytes)
            temp.delete()
          } else {
            target.setLastModified(nowMs())
          }
        } finally {
          if (temp.exists()) {
            temp.delete()
          }
        }
        trimLocked()
      } catch (_: Exception) {
        // Disk cache is best-effort; never fail an image load on I/O errors.
      }
    }
  }

  fun clear() {
    synchronized(lock) {
      try {
        cacheDir.listFiles()?.forEach { file ->
          file.delete()
        }
      } catch (_: Exception) {
        // Ignore cleanup errors.
      }
    }
  }

  private fun fileForUrl(url: String): File {
    val key = canonicalHeroImageCacheKey(url)
    return File(cacheDir, "${sha256Hex(key)}.img")
  }

  private fun trimLocked() {
    val files = cacheDir.listFiles()?.filter { it.isFile } ?: return
    val now = nowMs()
    val liveFiles = mutableListOf<File>()
    var totalBytes = 0L

    for (file in files) {
      val isTemp = file.name.endsWith(".tmp")
      val isExpired = maxAgeMs > 0 && (now - file.lastModified()) > maxAgeMs
      if (isTemp || isExpired) {
        file.delete()
      } else {
        liveFiles.add(file)
        totalBytes += file.length()
      }
    }

    if (totalBytes <= maxBytes) return
    liveFiles.sortBy { it.lastModified() }
    for (file in liveFiles) {
      if (totalBytes <= maxBytes) break
      val size = file.length()
      if (file.delete()) {
        totalBytes -= size
      }
    }
  }
}
