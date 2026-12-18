package expo.modules.dlnacast

import android.content.Context
import android.net.wifi.WifiManager
import android.util.Log
import java.net.DatagramPacket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.MulticastSocket
import java.net.NetworkInterface
import java.net.SocketTimeoutException
import java.nio.charset.StandardCharsets
import java.util.Collections
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicLong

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
    private const val MULTICAST_TTL = 4
  }

  private val devicesById = ConcurrentHashMap<String, DlnaDeviceRecord>()
  private val seenLocations = ConcurrentHashMap.newKeySet<String>()
  private val generation = AtomicLong(0L)
  private val fetchExecutor: ExecutorService = Executors.newFixedThreadPool(4)
  @Volatile private var discoveryThread: Thread? = null
  @Volatile private var activeSocket: MulticastSocket? = null

  fun getDevices(): List<DlnaDeviceRecord> =
    devicesById.values.sortedWith(
      compareBy<DlnaDeviceRecord, String>(String.CASE_INSENSITIVE_ORDER) { it.name }
        .thenBy { it.id },
    )

  fun findDevice(deviceId: String): DlnaDeviceRecord? = devicesById[deviceId]

  fun start() {
    val currentGeneration = synchronized(this) {
      val nextGeneration = generation.incrementAndGet()
      runCatching { activeSocket?.close() }
      activeSocket = null
      discoveryThread?.interrupt()
      discoveryThread = null
      seenLocations.clear()
      nextGeneration
    }
    val thread = Thread({ runDiscoveryLoop(currentGeneration) }, "dlna-ssdp-discovery").apply {
      isDaemon = true
    }
    discoveryThread = thread
    thread.start()
  }

  fun stop() = synchronized(this) {
    generation.incrementAndGet()
    runCatching { activeSocket?.close() }
    activeSocket = null
    discoveryThread?.interrupt()
    discoveryThread = null
  }

  fun destroy() {
    stop()
    fetchExecutor.shutdownNow()
  }

  private fun isActive(expectedGeneration: Long): Boolean = generation.get() == expectedGeneration

  private fun runDiscoveryLoop(expectedGeneration: Long) {
    val multicastLock = acquireMulticastLock()
    var socket: MulticastSocket? = null
    try {
      if (!isActive(expectedGeneration)) return
      socket = MulticastSocket().apply {
        reuseAddress = true
        soTimeout = SOCKET_TIMEOUT_MS
        runCatching { timeToLive = MULTICAST_TTL }
      }
      synchronized(this) {
        if (!isActive(expectedGeneration)) {
          runCatching { socket.close() }
          return
        }
        activeSocket = socket
      }
      val multicastAddress = InetAddress.getByName(DlnaProtocol.SSDP_ADDRESS)
      val searchTargets = listOf(
        DlnaProtocol.TARGET_MEDIA_RENDERER,
        DlnaProtocol.SERVICE_AV_TRANSPORT,
        DlnaProtocol.TARGET_ROOT_DEVICE,
        DlnaProtocol.TARGET_SSDP_ALL,
      )

      for (round in 0 until PROBE_ROUNDS) {
        if (!isActive(expectedGeneration)) break
        val lanInterfaces = findLanMulticastInterfaces()
        for (target in searchTargets) {
          val bytes = DlnaProtocol.buildMSearchRequest(target).toByteArray(StandardCharsets.UTF_8)
          sendSearchPacket(socket, bytes, multicastAddress, lanInterfaces, target)
        }

        val roundDeadline = System.currentTimeMillis() + PROBE_ROUND_DURATION_MS
        val buffer = ByteArray(RECEIVE_BUFFER_SIZE)
        while (isActive(expectedGeneration) && System.currentTimeMillis() < roundDeadline) {
          val response = DatagramPacket(buffer, buffer.size)
          try {
            socket.receive(response)
            val raw = String(response.data, 0, response.length, StandardCharsets.UTF_8)
            val location = DlnaProtocol.parseSsdpLocation(raw)
            if (location != null && seenLocations.add(location)) {
              fetchDeviceDescription(location, expectedGeneration)
            }
          } catch (_: SocketTimeoutException) {
          } catch (error: Exception) {
            if (isActive(expectedGeneration)) {
              Log.w(TAG, "SSDP receive error", error)
            }
            break
          }
        }
      }
    } catch (error: Exception) {
      if (isActive(expectedGeneration)) {
        Log.w(TAG, "SSDP discovery failed", error)
      }
    } finally {
      runCatching { socket?.close() }
      synchronized(this) {
        if (activeSocket === socket) activeSocket = null
      }
      runCatching {
        if (multicastLock?.isHeld == true) {
          multicastLock.release()
        }
      }
    }
  }

  private fun fetchDeviceDescription(location: String, expectedGeneration: Long) {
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
          if (isActive(expectedGeneration)) {
            seenLocations.remove(location)
          }
          Log.d(TAG, "Ignoring non-DLNA description at $location: ${error.message}")
        }
      }
    }
  }

  private fun sendSearchPacket(
    socket: MulticastSocket,
    bytes: ByteArray,
    multicastAddress: InetAddress,
    lanInterfaces: List<NetworkInterface>,
    target: String,
  ) {
    var sentOnLanInterface = false
    for (networkInterface in lanInterfaces) {
      val packet = DatagramPacket(bytes, bytes.size, multicastAddress, DlnaProtocol.SSDP_PORT)
      val result = runCatching {
        socket.networkInterface = networkInterface
        socket.send(packet)
      }
      if (result.isSuccess) {
        sentOnLanInterface = true
      }
    }
    if (!sentOnLanInterface) {
      val packet = DatagramPacket(bytes, bytes.size, multicastAddress, DlnaProtocol.SSDP_PORT)
      runCatching { socket.send(packet) }
        .onFailure { Log.w(TAG, "Failed to send SSDP probe for $target", it) }
    }
  }

  private fun findLanMulticastInterfaces(): List<NetworkInterface> =
    runCatching {
      val allInterfaces = NetworkInterface.getNetworkInterfaces() ?: return emptyList()
      Collections.list(allInterfaces)
        .filter { networkInterface ->
          val name = networkInterface.name.orEmpty().lowercase()
          val isTunnelOrCellular = name.startsWith("tun") ||
            name.startsWith("tap") ||
            name.startsWith("ppp") ||
            name.startsWith("wg") ||
            name.startsWith("rmnet") ||
            name.startsWith("ccmni") ||
            name.startsWith("v4-rmnet")
          !isTunnelOrCellular &&
            runCatching { networkInterface.isUp && !networkInterface.isLoopback && !networkInterface.isPointToPoint && networkInterface.supportsMulticast() }.getOrDefault(false) &&
            Collections.list(networkInterface.inetAddresses).any { address ->
              address is Inet4Address && !address.isLoopbackAddress && !address.isLinkLocalAddress
            }
        }
        .sortedBy { networkInterface ->
          val name = networkInterface.name.orEmpty().lowercase()
          when {
            name.startsWith("wlan") || name.startsWith("wifi") -> 0
            name.startsWith("eth") || name.startsWith("en") -> 1
            else -> 2
          }
        }
    }.getOrDefault(emptyList())

  private fun acquireMulticastLock(): WifiManager.MulticastLock? =
    runCatching {
      val wifiManager = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
      wifiManager?.createMulticastLock("LumaJellyDlnaLock")?.apply {
        setReferenceCounted(true)
        acquire()
      }
    }.getOrNull()
}
