package expo.modules.dlnacast

import expo.modules.kotlin.exception.CodedException
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets

object DlnaSoapClient {
  private const val CONNECT_TIMEOUT_MS = 5_000
  private const val READ_TIMEOUT_MS = 10_000

  @Throws(IOException::class)
  fun invoke(
    controlUrl: String,
    serviceType: String,
    action: String,
    bodyXml: String,
  ): String {
    val envelope = DlnaProtocol.buildSoapEnvelope(serviceType, action, bodyXml)
    val payload = envelope.toByteArray(StandardCharsets.UTF_8)
    val connection = (URL(controlUrl).openConnection() as HttpURLConnection).apply {
      requestMethod = "POST"
      connectTimeout = CONNECT_TIMEOUT_MS
      readTimeout = READ_TIMEOUT_MS
      doOutput = true
      useCaches = false
      setRequestProperty("Content-Type", "text/xml; charset=\"utf-8\"")
      setRequestProperty("SOAPAction", "\"$serviceType#$action\"")
      setRequestProperty("Connection", "close")
      setFixedLengthStreamingMode(payload.size)
    }

    return try {
      connection.outputStream.use { output ->
        output.write(payload)
        output.flush()
      }
      val statusCode = connection.responseCode
      val stream = if (statusCode in 200..299) connection.inputStream else connection.errorStream
      val responseBody = stream?.bufferedReader(StandardCharsets.UTF_8)?.use { it.readText() }.orEmpty()
      if (statusCode !in 200..299 || DlnaProtocol.extractXmlTagValue(responseBody, "Fault") != null) {
        val errorDesc = DlnaProtocol.extractXmlTagValue(responseBody, "errorDescription")
          ?: DlnaProtocol.extractXmlTagValue(responseBody, "faultstring")
          ?: "HTTP $statusCode"
        val code = when (action) {
          "SetAVTransportURI" -> "ERR_DLNA_SET_URI"
          "Play" -> "ERR_DLNA_PLAY"
          else -> "ERR_DLNA_SOAP"
        }
        throw CodedException(code, "DLNA $action failed: $errorDesc", null)
      }
      responseBody
    } finally {
      connection.disconnect()
    }
  }

  @Throws(IOException::class)
  fun fetchText(urlString: String): String {
    val connection = (URL(urlString).openConnection() as HttpURLConnection).apply {
      requestMethod = "GET"
      connectTimeout = CONNECT_TIMEOUT_MS
      readTimeout = READ_TIMEOUT_MS
      useCaches = false
      setRequestProperty("Connection", "close")
    }
    return try {
      val statusCode = connection.responseCode
      if (statusCode !in 200..299) {
        throw IOException("HTTP $statusCode fetching $urlString")
      }
      connection.inputStream.bufferedReader(StandardCharsets.UTF_8).use { it.readText() }
    } finally {
      connection.disconnect()
    }
  }
}
