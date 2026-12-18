package expo.modules.dlnacast

import java.io.StringReader
import java.net.URI
import org.xmlpull.v1.XmlPullParser
import org.xmlpull.v1.XmlPullParserFactory

data class DlnaDeviceRecord(
  val id: String,
  val name: String,
  val manufacturer: String?,
  val modelName: String?,
  val location: String,
  val avTransportUrl: String,
  val avTransportServiceType: String,
  val renderingControlUrl: String?,
  val renderingControlServiceType: String,
  val host: String?,
) {
  fun toMap(): Map<String, Any?> = mapOf(
    "id" to id,
    "name" to name,
    "manufacturer" to manufacturer,
    "modelName" to modelName,
    "location" to location,
    "avTransportUrl" to avTransportUrl,
    "renderingControlUrl" to renderingControlUrl,
    "host" to host,
  )
}

object DlnaProtocol {
  const val SSDP_ADDRESS = "239.255.255.250"
  const val SSDP_PORT = 1900
  const val SERVICE_AV_TRANSPORT = "urn:schemas-upnp-org:service:AVTransport:1"
  const val SERVICE_RENDERING_CONTROL = "urn:schemas-upnp-org:service:RenderingControl:1"
  const val TARGET_MEDIA_RENDERER = "urn:schemas-upnp-org:device:MediaRenderer:1"
  const val TARGET_ROOT_DEVICE = "upnp:rootdevice"
  const val TARGET_SSDP_ALL = "ssdp:all"

  fun buildMSearchRequest(searchTarget: String, mxSeconds: Int = 3): String =
    buildString {
      append("M-SEARCH * HTTP/1.1\r\n")
      append("HOST: $SSDP_ADDRESS:$SSDP_PORT\r\n")
      append("MAN: \"ssdp:discover\"\r\n")
      append("MX: $mxSeconds\r\n")
      append("ST: $searchTarget\r\n")
      append("USER-AGENT: LumaJelly/1.0 UPnP/1.1\r\n")
      append("\r\n")
    }

  fun parseSsdpLocation(packet: String): String? {
    var location: String? = null
    for (line in packet.split("\r\n", "\n")) {
      val colonIndex = line.indexOf(':')
      if (colonIndex <= 0) continue
      val key = line.substring(0, colonIndex).trim().lowercase()
      if (key == "location") {
        location = line.substring(colonIndex + 1).trim()
        break
      }
    }
    return location?.takeIf { it.startsWith("http://", ignoreCase = true) || it.startsWith("https://", ignoreCase = true) }
  }

  fun parseDeviceDescription(location: String, xml: String): DlnaDeviceRecord? {
    val sanitizedXml = xml.removePrefix("\uFEFF").trimStart()
    val factory = XmlPullParserFactory.newInstance().apply { isNamespaceAware = false }
    val parser = factory.newPullParser()
    parser.setInput(StringReader(sanitizedXml))

    var urlBase: String? = null
    var udn: String? = null
    var friendlyName: String? = null
    var manufacturer: String? = null
    var modelName: String? = null
    var fallbackUdn: String? = null
    var fallbackFriendlyName: String? = null
    var fallbackManufacturer: String? = null
    var fallbackModelName: String? = null

    var inService = false
    var currentServiceType: String? = null
    var currentControlUrl: String? = null

    var avTransportUrl: String? = null
    var avTransportServiceType = SERVICE_AV_TRANSPORT
    var renderingControlUrl: String? = null
    var renderingControlServiceType = SERVICE_RENDERING_CONTROL

    var deviceDepth = 0
    var eventType = parser.eventType
    while (eventType != XmlPullParser.END_DOCUMENT) {
      when (eventType) {
        XmlPullParser.START_TAG -> {
          val tag = localTagName(parser.name)
          when (tag) {
            "device" -> deviceDepth++
            "service" -> {
              inService = true
              currentServiceType = null
              currentControlUrl = null
            }
            "URLBase" -> urlBase = safeNextText(parser)?.takeIf { it.isNotBlank() }
            "UDN" -> {
              val text = safeNextText(parser)
              if (deviceDepth == 1 && udn.isNullOrBlank()) udn = text
              else if (deviceDepth > 1 && fallbackUdn.isNullOrBlank()) fallbackUdn = text
            }
            "friendlyName" -> {
              val text = safeNextText(parser)
              if (deviceDepth == 1 && friendlyName.isNullOrBlank()) friendlyName = text
              else if (deviceDepth > 1 && fallbackFriendlyName.isNullOrBlank()) fallbackFriendlyName = text
            }
            "manufacturer" -> {
              val text = safeNextText(parser)
              if (deviceDepth == 1 && manufacturer.isNullOrBlank()) manufacturer = text
              else if (deviceDepth > 1 && fallbackManufacturer.isNullOrBlank()) fallbackManufacturer = text
            }
            "modelName" -> {
              val text = safeNextText(parser)
              if (deviceDepth == 1 && modelName.isNullOrBlank()) modelName = text
              else if (deviceDepth > 1 && fallbackModelName.isNullOrBlank()) fallbackModelName = text
            }
            "serviceType" -> if (inService) currentServiceType = safeNextText(parser)
            "controlURL" -> if (inService) currentControlUrl = safeNextText(parser)
          }
        }
        XmlPullParser.END_TAG -> {
          val tag = localTagName(parser.name)
          when (tag) {
            "device" -> if (deviceDepth > 0) deviceDepth--
            "service" -> {
              val serviceType = currentServiceType.orEmpty().trim()
              val controlUrl = currentControlUrl.orEmpty().trim()
              if (controlUrl.isNotBlank()) {
                val resolved = resolveUrl(urlBase ?: location, controlUrl)
                if (serviceType.contains("AVTransport", ignoreCase = true) && avTransportUrl == null) {
                  avTransportUrl = resolved
                  avTransportServiceType = serviceType
                } else if (serviceType.contains("RenderingControl", ignoreCase = true) && renderingControlUrl == null) {
                  renderingControlUrl = resolved
                  renderingControlServiceType = serviceType
                }
              }
              inService = false
              currentServiceType = null
              currentControlUrl = null
            }
          }
        }
      }
      eventType = parser.next()
    }

    val resolvedAvTransport = avTransportUrl ?: return null
    val host = runCatching { URI(location).host }.getOrNull()
    val resolvedUdn = udn?.takeIf { it.isNotBlank() } ?: fallbackUdn?.takeIf { it.isNotBlank() }
    val resolvedFriendlyName = friendlyName?.takeIf { it.isNotBlank() } ?: fallbackFriendlyName?.takeIf { it.isNotBlank() }
    val resolvedManufacturer = manufacturer?.takeIf { it.isNotBlank() } ?: fallbackManufacturer?.takeIf { it.isNotBlank() }
    val resolvedModelName = modelName?.takeIf { it.isNotBlank() } ?: fallbackModelName?.takeIf { it.isNotBlank() }
    val deviceId = resolvedUdn ?: location
    val displayName = resolvedFriendlyName ?: resolvedModelName ?: host ?: "DLNA Device"

    return DlnaDeviceRecord(
      id = deviceId,
      name = displayName,
      manufacturer = resolvedManufacturer,
      modelName = resolvedModelName,
      location = location,
      avTransportUrl = resolvedAvTransport,
      avTransportServiceType = avTransportServiceType,
      renderingControlUrl = renderingControlUrl,
      renderingControlServiceType = renderingControlServiceType,
      host = host,
    )
  }

  fun resolveUrl(baseUrl: String, relativeOrAbsolute: String): String {
    if (relativeOrAbsolute.startsWith("http://", ignoreCase = true) ||
      relativeOrAbsolute.startsWith("https://", ignoreCase = true)
    ) {
      return relativeOrAbsolute
    }
    return runCatching { URI(baseUrl).resolve(relativeOrAbsolute).toString() }
      .getOrElse {
        val normalizedBase = baseUrl.trimEnd('/')
        val normalizedRel = relativeOrAbsolute.trimStart('/')
        "$normalizedBase/$normalizedRel"
      }
  }

  fun escapeXml(value: String): String =
    buildString(value.length + 16) {
      for (character in value) {
        when (character) {
          '&' -> append("&amp;")
          '<' -> append("&lt;")
          '>' -> append("&gt;")
          '"' -> append("&quot;")
          '\'' -> append("&apos;")
          else -> append(character)
        }
      }
    }

  fun formatDlnaDuration(seconds: Double): String {
    val totalSeconds = seconds.toLong().coerceAtLeast(0L)
    val hours = totalSeconds / 3600
    val minutes = (totalSeconds % 3600) / 60
    val secs = totalSeconds % 60
    return String.format(java.util.Locale.US, "%02d:%02d:%02d", hours, minutes, secs)
  }

  fun parseDlnaTimeToSeconds(raw: String?): Double {
    val trimmed = raw?.trim() ?: return 0.0
    if (trimmed.isEmpty() || trimmed.equals("NOT_IMPLEMENTED", ignoreCase = true)) return 0.0
    val parts = trimmed.split(":")
    if (parts.size != 3) return 0.0
    val hours = parts[0].toDoubleOrNull() ?: return 0.0
    val minutes = parts[1].toDoubleOrNull() ?: return 0.0
    val seconds = parts[2].toDoubleOrNull() ?: return 0.0
    return (hours * 3600.0 + minutes * 60.0 + seconds).coerceAtLeast(0.0)
  }

  fun buildDidlLite(
    mediaUrl: String,
    title: String,
    mimeType: String,
    durationSec: Double?,
  ): String {
    val safeTitle = escapeXml(title.ifBlank { "Video" })
    val safeUrl = escapeXml(mediaUrl)
    val safeMime = escapeXml(mimeType.ifBlank { "video/mp4" })
    val durationAttr = durationSec
      ?.takeIf { it > 0 }
      ?.let { " duration=\"${formatDlnaDuration(it)}\"" }
      .orEmpty()
    return buildString {
      append("<DIDL-Lite xmlns=\"urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/\" ")
      append("xmlns:dc=\"http://purl.org/dc/elements/1.1/\" ")
      append("xmlns:upnp=\"urn:schemas-upnp-org:metadata-1-0/upnp/\">")
      append("<item id=\"0\" parentID=\"-1\" restricted=\"1\">")
      append("<dc:title>$safeTitle</dc:title>")
      append("<upnp:class>object.item.videoItem.movie</upnp:class>")
      append("<res protocolInfo=\"http-get:*:$safeMime:*\"$durationAttr>")
      append(safeUrl)
      append("</res>")
      append("</item>")
      append("</DIDL-Lite>")
    }
  }

  fun buildSoapEnvelope(serviceType: String, action: String, bodyXml: String): String =
    buildString {
      append("<?xml version=\"1.0\" encoding=\"utf-8\"?>")
      append("<s:Envelope xmlns:s=\"http://schemas.xmlsoap.org/soap/envelope/\" ")
      append("s:encodingStyle=\"http://schemas.xmlsoap.org/soap/encoding/\">")
      append("<s:Body>")
      append("<u:$action xmlns:u=\"$serviceType\">")
      append(bodyXml)
      append("</u:$action>")
      append("</s:Body>")
      append("</s:Envelope>")
    }

  fun extractXmlTagValue(xml: String, tagName: String): String? {
    val regex = Regex("<(?:[a-zA-Z0-9_-]+:)?$tagName\\b[^>]*>(.*?)</(?:[a-zA-Z0-9_-]+:)?$tagName>", setOf(RegexOption.DOT_MATCHES_ALL, RegexOption.IGNORE_CASE))
    return regex.find(xml)?.groupValues?.getOrNull(1)?.trim()
  }

  private fun localTagName(raw: String?): String {
    if (raw == null) return ""
    val colon = raw.indexOf(':')
    return if (colon >= 0) raw.substring(colon + 1) else raw
  }

  private fun safeNextText(parser: XmlPullParser): String? =
    runCatching { parser.nextText()?.trim() }.getOrNull()
}
