package expo.modules.backgrounddownloader

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import okhttp3.Call
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.ResponseBody
import java.io.File
import java.io.IOException
import java.net.InetSocketAddress
import java.net.Proxy
import java.util.concurrent.TimeUnit

internal class UpdateHttpProxyClient {
  private val client = OkHttpClient.Builder()
    .followSslRedirects(false)
    .build()

  suspend fun fetchRelease(
    url: String,
    proxyHost: String,
    proxyPort: Int,
    headers: Map<String, String>,
    timeoutMs: Int
  ): String = withContext(Dispatchers.IO) {
    val call = newCall(url, proxyHost, proxyPort, headers)
    call.timeout().timeout(timeoutMs.toLong(), TimeUnit.MILLISECONDS)
    call.execute().use { response -> requireBody(response).string() }
  }

  suspend fun download(
    url: String,
    proxyHost: String,
    proxyPort: Int,
    destination: File,
    headers: Map<String, String>?,
    onProgress: ((Long, Long) -> Unit)?
  ): Unit = withContext(Dispatchers.IO) {
    newCall(url, proxyHost, proxyPort, headers).execute().use { response ->
      val body = requireBody(response)
      val staging = File.createTempFile("lumafin-update-", ".part", destination.parentFile)
      try {
        val totalBytes = body.contentLength()
        var bytesWritten = 0L
        var lastProgress = 0L
        body.byteStream().use { input ->
          staging.outputStream().use { output ->
            val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
            while (true) {
              currentCoroutineContext().ensureActive()
              val bytesRead = input.read(buffer)
              if (bytesRead == -1) break
              output.write(buffer, 0, bytesRead)
              bytesWritten += bytesRead
              if (onProgress != null) {
                val now = System.nanoTime()
                if (bytesWritten == bytesRead.toLong() || now - lastProgress >= PROGRESS_INTERVAL_NANOS) {
                  onProgress(bytesWritten, totalBytes)
                  lastProgress = now
                }
              }
            }
          }
        }
        currentCoroutineContext().ensureActive()
        if (!staging.renameTo(destination)) throw IOException("Could not save the update APK")
        onProgress?.invoke(bytesWritten, if (totalBytes > 0) totalBytes else bytesWritten)
      } finally {
        staging.delete()
      }
    }
  }

  private fun newCall(
    url: String,
    proxyHost: String,
    proxyPort: Int,
    headers: Map<String, String>?
  ): Call {
    val builder = Request.Builder().url(url)
    headers?.forEach { (name, value) -> builder.header(name, value) }
    val request = builder.build()
    require(request.url.isHttps) { "Update requests require HTTPS" }
    val proxy = Proxy(Proxy.Type.HTTP, InetSocketAddress.createUnresolved(proxyHost, proxyPort))
    return client.newBuilder().proxy(proxy).build().newCall(request)
  }

  private fun requireBody(response: Response): ResponseBody {
    if (!response.isSuccessful) throw IOException("Update request failed with HTTP ${response.code}")
    return response.body ?: throw IOException("Update response was empty")
  }

  companion object {
    private const val PROGRESS_INTERVAL_NANOS = 250_000_000L
  }
}
