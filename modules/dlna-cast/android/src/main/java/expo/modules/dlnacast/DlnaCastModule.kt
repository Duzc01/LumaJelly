package expo.modules.dlnacast

import android.app.UiModeManager
import android.content.Context
import android.content.res.Configuration
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.IOException

class DlnaCastModule : Module() {
  @Volatile private var discovery: DlnaDiscovery? = null
  @Volatile private var destroyed = false

  private val context: Context
    get() = requireNotNull(appContext.reactContext)

  private fun isTelevision(): Boolean {
    val uiModeManager = context.getSystemService(Context.UI_MODE_SERVICE) as? UiModeManager
    return uiModeManager?.currentModeType == Configuration.UI_MODE_TYPE_TELEVISION
  }

  private fun ensureDiscovery(): DlnaDiscovery {
    val existing = discovery
    if (existing != null) return existing
    synchronized(this) {
      val again = discovery
      if (again != null) return again
      return DlnaDiscovery(context) { devices ->
        if (!destroyed) {
          sendEvent("onDevicesChanged", mapOf("devices" to devices.map { it.toMap() }))
        }
      }.also { discovery = it }
    }
  }

  private fun requireDevice(deviceId: String): DlnaDeviceRecord =
    ensureDiscovery().findDevice(deviceId)
      ?: throw IOException("DLNA device not found: $deviceId")

  private fun queryTransportState(device: DlnaDeviceRecord): String {
    val transportXml = runCatching {
      DlnaSoapClient.invoke(
        device.avTransportUrl,
        device.avTransportServiceType,
        "GetTransportInfo",
        "<InstanceID>0</InstanceID>",
      )
    }.getOrNull()
    return transportXml
      ?.let { DlnaProtocol.extractXmlTagValue(it, "CurrentTransportState") }
      ?.uppercase() ?: "UNKNOWN"
  }

  override fun definition() = ModuleDefinition {
    Name("LumaDlnaCast")

    Events("onDevicesChanged")

    OnDestroy {
      destroyed = true
      discovery?.destroy()
      discovery = null
    }

    Function("isAvailable") {
      !isTelevision()
    }

    Function("getDevices") {
      if (isTelevision()) emptyList<Map<String, Any?>>()
      else ensureDiscovery().getDevices().map { it.toMap() }
    }

    AsyncFunction("startDiscovery") {
      if (!isTelevision()) {
        ensureDiscovery().start()
      }
    }

    AsyncFunction("stopDiscovery") {
      discovery?.stop()
    }

    AsyncFunction("loadMedia") { options: Map<String, Any?> ->
      val deviceId = (options["deviceId"] as? String).orEmpty()
      val url = (options["url"] as? String).orEmpty()
      val title = (options["title"] as? String).orEmpty()
      val mimeType = (options["mimeType"] as? String)?.ifBlank { "video/mp4" } ?: "video/mp4"
      val durationSec = (options["durationSec"] as? Number)?.toDouble()
      val startPositionSec = (options["startPositionSec"] as? Number)?.toDouble() ?: 0.0

      if (deviceId.isBlank() || url.isBlank()) {
        throw IOException("Missing DLNA deviceId or media url")
      }

      val device = requireDevice(deviceId)
      val stopped = runCatching {
        DlnaSoapClient.invoke(
          device.avTransportUrl,
          device.avTransportServiceType,
          "Stop",
          "<InstanceID>0</InstanceID>",
        )
      }
      if (stopped.isSuccess) {
        runCatching { Thread.sleep(200) }
      }

      val didl = if (options["omitMetadata"] == true) {
        ""
      } else {
        DlnaProtocol.buildDidlLite(url, title, mimeType, durationSec)
      }
      val setUriBody = buildString {
        append("<InstanceID>0</InstanceID>")
        append("<CurrentURI>${DlnaProtocol.escapeXml(url)}</CurrentURI>")
        append("<CurrentURIMetaData>${DlnaProtocol.escapeXml(didl)}</CurrentURIMetaData>")
      }
      DlnaSoapClient.invoke(
        device.avTransportUrl,
        device.avTransportServiceType,
        "SetAVTransportURI",
        setUriBody,
      )
      runCatching { Thread.sleep(150) }

      try {
        DlnaSoapClient.invoke(
          device.avTransportUrl,
          device.avTransportServiceType,
          "Play",
          "<InstanceID>0</InstanceID><Speed>1</Speed>",
        )
      } catch (playError: CodedException) {
        if (playError.code != "ERR_DLNA_PLAY") throw playError
        if (queryTransportState(device) != "PLAYING") {
          runCatching { Thread.sleep(400) }
          try {
            DlnaSoapClient.invoke(
              device.avTransportUrl,
              device.avTransportServiceType,
              "Play",
              "<InstanceID>0</InstanceID><Speed>1</Speed>",
            )
          } catch (retryError: Exception) {
            if (queryTransportState(device) != "PLAYING") throw retryError
          }
        }
      }

      if (startPositionSec > 2.0) {
        val target = DlnaProtocol.formatDlnaDuration(startPositionSec)
        val seekBody = "<InstanceID>0</InstanceID><Unit>REL_TIME</Unit><Target>$target</Target>"
        runCatching {
          Thread.sleep(500)
          DlnaSoapClient.invoke(device.avTransportUrl, device.avTransportServiceType, "Seek", seekBody)
        }.onFailure {
          runCatching {
            Thread.sleep(800)
            DlnaSoapClient.invoke(device.avTransportUrl, device.avTransportServiceType, "Seek", seekBody)
          }
        }
      }
    }

    AsyncFunction("play") { deviceId: String ->
      val device = requireDevice(deviceId)
      DlnaSoapClient.invoke(
        device.avTransportUrl,
        device.avTransportServiceType,
        "Play",
        "<InstanceID>0</InstanceID><Speed>1</Speed>",
      )
    }

    AsyncFunction("pause") { deviceId: String ->
      val device = requireDevice(deviceId)
      DlnaSoapClient.invoke(
        device.avTransportUrl,
        device.avTransportServiceType,
        "Pause",
        "<InstanceID>0</InstanceID>",
      )
    }

    AsyncFunction("stop") { deviceId: String ->
      val device = requireDevice(deviceId)
      DlnaSoapClient.invoke(
        device.avTransportUrl,
        device.avTransportServiceType,
        "Stop",
        "<InstanceID>0</InstanceID>",
      )
    }

    AsyncFunction("seek") { deviceId: String, positionSec: Double ->
      val device = requireDevice(deviceId)
      val target = DlnaProtocol.formatDlnaDuration(positionSec)
      DlnaSoapClient.invoke(
        device.avTransportUrl,
        device.avTransportServiceType,
        "Seek",
        "<InstanceID>0</InstanceID><Unit>REL_TIME</Unit><Target>$target</Target>",
      )
    }

    AsyncFunction("getPlaybackStatus") { deviceId: String ->
      val device = requireDevice(deviceId)
      val transportXml = runCatching {
        DlnaSoapClient.invoke(
          device.avTransportUrl,
          device.avTransportServiceType,
          "GetTransportInfo",
          "<InstanceID>0</InstanceID>",
        )
      }.getOrNull()
      val positionXml = runCatching {
        DlnaSoapClient.invoke(
          device.avTransportUrl,
          device.avTransportServiceType,
          "GetPositionInfo",
          "<InstanceID>0</InstanceID>",
        )
      }.getOrNull()

      val rawState = transportXml?.let { DlnaProtocol.extractXmlTagValue(it, "CurrentTransportState") }
      val transportState = when (rawState?.uppercase()) {
        "PLAYING", "PAUSED_PLAYBACK", "STOPPED", "TRANSITIONING", "NO_MEDIA_PRESENT" -> rawState.uppercase()
        else -> "UNKNOWN"
      }
      val positionSec = positionXml
        ?.let { DlnaProtocol.extractXmlTagValue(it, "RelTime") }
        ?.let { DlnaProtocol.parseDlnaTimeToSeconds(it) }
        ?: 0.0
      val durationSec = positionXml
        ?.let { DlnaProtocol.extractXmlTagValue(it, "TrackDuration") }
        ?.let { DlnaProtocol.parseDlnaTimeToSeconds(it) }
        ?: 0.0

      var volume: Int? = null
      var muted: Boolean? = null
      val rcUrl = device.renderingControlUrl
      if (rcUrl != null) {
        volume = runCatching {
          val xml = DlnaSoapClient.invoke(
            rcUrl,
            device.renderingControlServiceType,
            "GetVolume",
            "<InstanceID>0</InstanceID><Channel>Master</Channel>",
          )
          DlnaProtocol.extractXmlTagValue(xml, "CurrentVolume")?.toIntOrNull()
        }.getOrNull()
        muted = runCatching {
          val xml = DlnaSoapClient.invoke(
            rcUrl,
            device.renderingControlServiceType,
            "GetMute",
            "<InstanceID>0</InstanceID><Channel>Master</Channel>",
          )
          val rawMute = DlnaProtocol.extractXmlTagValue(xml, "CurrentMute")
          rawMute == "1" || rawMute.equals("true", ignoreCase = true)
        }.getOrNull()
      }

      mapOf(
        "transportState" to transportState,
        "positionSec" to positionSec,
        "durationSec" to durationSec,
        "volume" to volume,
        "muted" to muted,
      )
    }

    AsyncFunction("setVolume") { deviceId: String, volume: Int ->
      val device = requireDevice(deviceId)
      val rcUrl = device.renderingControlUrl ?: throw IOException("Device does not support RenderingControl")
      val clamped = volume.coerceIn(0, 100)
      DlnaSoapClient.invoke(
        rcUrl,
        device.renderingControlServiceType,
        "SetVolume",
        "<InstanceID>0</InstanceID><Channel>Master</Channel><DesiredVolume>$clamped</DesiredVolume>",
      )
    }

    AsyncFunction("setMute") { deviceId: String, muted: Boolean ->
      val device = requireDevice(deviceId)
      val rcUrl = device.renderingControlUrl ?: throw IOException("Device does not support RenderingControl")
      val muteVal = if (muted) "1" else "0"
      DlnaSoapClient.invoke(
        rcUrl,
        device.renderingControlServiceType,
        "SetMute",
        "<InstanceID>0</InstanceID><Channel>Master</Channel><DesiredMute>$muteVal</DesiredMute>",
      )
    }
  }
}
