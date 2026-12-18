package expo.modules.dlnacast

import android.content.Context
import android.net.wifi.WifiManager
import android.util.Log
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.SocketTimeoutException
import java.nio.charset.StandardCharsets
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class DlnaDiscovery(
  private val context: Context,
  private val onDevicesChanged: (List<DlnaDeviceRecord>) -> Unit,
) {
  companion object {
    private const val TAG = "DlnaDiscovery"
    private const val RECEIVE_BUFFER_SIZE = 4096
    private const val SOCKET_TIMEOUT_MS = 1_000
    private const val PROBE_ROUNDS = 3
    private const val PROBE_ROUND_DURATION_MS = 3_500L
  }

  private val devicesById = ConcurrentHashMap<String, DlnaDeviceRecord>()
  private val seenLocations = ConcurrentHashMap.newKeySet<String>()
  private val running = AtomicBoolean(false)
  private val fetchExecutor: ExecutorService = Executors.newFixedThreadPool(4)
  @Volatile private var discoveryThread: Thread? = null
  @Volatile private var activeSocket: DatagramSocket? = null

  fun getDevices(): List<DlnaDeviceRecord> =
    devicesById.values.sortedWith(
      compareBy<DlnaDeviceRecord, String>(String.CASE_INSENSITIVE_ORDER) { it.name }
        .thenBy { it.id },
    )

  fun findDevice(deviceId: String): DlnaDeviceRecord? = devicesById[deviceId]

  fun start() {
    stop()
    seenLocations.clear()
    running.set(true)
    val thread = Thread({ runDiscoveryLoop() }, "dlna-ssdp-discovery").apply {
      isDaemon = true
    }
    discoveryThread = thread
    thread.start()
  }

  fun stop() {
    running.set(false)
    runCatching { activeSocket?.close() }
    activeSocket = null
    discoveryThread?.interrupt()
    discoveryThread = null
  }

  fun destroy() {
    stop()
    fetchExecutor.shutdownNow()
  }

  private fun runDiscoveryLoop() {
    val multicastLock = acquireMulticastLock()
    var socket: DatagramSocket? = null
    try {
      socket = DatagramSocket().apply {
        reuseAddress = true
        soTimeout = SOCKET_TIMEOUT_MS
      }
      activeSocket = socket
      val multicastAddress = InetAddress.getByName(DlnaProtocol.SSDP_ADDRESS)
      val searchTargets = listOf(
        DlnaProtocol.TARGET_MEDIA_RENDERER,
        DlnaProtocol.SERVICE_AV_TRANSPORT,
      )

      for (round in 0 until PROBE_ROUNDS) {
        if (!running.get()) break
        for (target in searchTargets) {
          val bytes = DlnaProtocol.buildMSearchRequest(target).toByteArray(StandardCharsets.UTF_8)
          val packet = DatagramPacket(bytes, bytes.size, multicastAddress, DlnaProtocol.SSDP_PORT)
          runCatching { socket.send(packet) }
            .onFailure { Log.w(TAG, "Failed to send SSDP probe for $target", it) }
        }

        val roundDeadline = System.currentTimeMillis() + PROBE_ROUND_DURATION_MS
        val buffer = ByteArray(RECEIVE_BUFFER_SIZE)
        while (running.get() && System.currentTimeMillis() < roundDeadline) {
          val response = DatagramPacket(buffer, buffer.size)
          try {
            socket.receive(response)
            val raw = String(response.data, 0, response.length, StandardCharsets.UTF_8)
            val location = DlnaProtocol.parseSsdpLocation(raw)
            if (location != null && seenLocations.add(location)) {
              fetchDeviceDescription(location)
            }
          } catch (_: SocketTimeoutException) {
            // Expected while polling for SSDP responses.
          } catch (error: Exception) {
            if (running.get()) {
              Log.w(TAG, "SSDP receive error", error)
            }
            break
          }
        }
      }
    } catch (error: Exception) {
      if (running.get()) {
        Log.w(TAG, "SSDP discovery failed", error)
      }
    } finally {
      running.set(false)
      runCatching { socket?.close() }
      if (activeSocket === socket) activeSocket = null
      runCatching {
        if (multicastLock?.isHeld == true) {
          multicastLock.release()
        }
      }
    }
  }

  private fun fetchDeviceDescription(location: String) {
    runCatching {
      fetchExecutor.execute {
        runCatching {
          val xml = DlnaSoapClient.fetchText(location)
          val device = DlnaProtocol.parseDeviceDescription(location, xml) ?: return@runCatching
          val previous = devicesById.put(device.id, device)
          if (previous != device) {
            onDevicesChanged(getDevices())
          }
        }.onFailure { error ->
          Log.d(TAG, "Ignoring non-DLNA description at $location: ${error.message}")
        }
      }
    }
  }

  private fun acquireMulticastLock(): WifiManager.MulticastLock? =
    runCatching {
      val wifiManager = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
      wifiManager?.createMulticastLock("LumaJellyDlnaLock")?.apply {
        setReferenceCounted(false)
        acquire()
      }
    }.getOrNull()
}
