import Darwin
import Foundation

final class DlnaDiscovery {
  private let queue = DispatchQueue(label: "com.lumajelly.dlna.discovery", qos: .userInitiated)
  private let stateLock = NSLock()
  private var devicesById: [String: DlnaDeviceRecord] = [:]
  private var seenLocations: Set<String> = []
  private var generation: UInt64 = 0
  private var activeSocket: Int32 = -1
  private let onDevicesChanged: ([DlnaDeviceRecord]) -> Void

  init(onDevicesChanged: @escaping ([DlnaDeviceRecord]) -> Void) {
    self.onDevicesChanged = onDevicesChanged
  }

  func getDevices() -> [DlnaDeviceRecord] {
    stateLock.lock()
    let values = Array(devicesById.values)
    stateLock.unlock()
    return values.sorted { lhs, rhs in
      let order = lhs.name.localizedCaseInsensitiveCompare(rhs.name)
      if order != .orderedSame {
        return order == .orderedAscending
      }
      return lhs.id < rhs.id
    }
  }

  func findDevice(id: String) -> DlnaDeviceRecord? {
    stateLock.lock()
    let device = devicesById[id]
    stateLock.unlock()
    return device
  }

  func start() {
    stateLock.lock()
    generation &+= 1
    let currentGeneration = generation
    let previousFd = activeSocket
    activeSocket = -1
    seenLocations.removeAll()
    stateLock.unlock()

    if previousFd >= 0 {
      close(previousFd)
    }

    queue.async { [weak self] in
      self?.runDiscoveryLoop(expectedGeneration: currentGeneration)
    }
  }

  func stop() {
    stateLock.lock()
    generation &+= 1
    let fd = activeSocket
    activeSocket = -1
    stateLock.unlock()
    if fd >= 0 {
      close(fd)
    }
  }

  private func isActive(_ expectedGeneration: UInt64) -> Bool {
    stateLock.lock()
    let active = generation == expectedGeneration
    stateLock.unlock()
    return active
  }

  private func runDiscoveryLoop(expectedGeneration: UInt64) {
    guard isActive(expectedGeneration) else { return }
    let fd = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP)
    guard fd >= 0 else {
      return
    }

    var reuse: Int32 = 1
    setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &reuse, socklen_t(MemoryLayout<Int32>.size))
    var timeout = timeval(tv_sec: 1, tv_usec: 0)
    setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &timeout, socklen_t(MemoryLayout<timeval>.size))
    var multicastTtl: UInt8 = 4
    setsockopt(fd, IPPROTO_IP, IP_MULTICAST_TTL, &multicastTtl, socklen_t(MemoryLayout<UInt8>.size))

    stateLock.lock()
    if generation != expectedGeneration {
      stateLock.unlock()
      close(fd)
      return
    }
    activeSocket = fd
    stateLock.unlock()

    defer {
      stateLock.lock()
      let shouldClose = activeSocket == fd
      if shouldClose {
        activeSocket = -1
      }
      stateLock.unlock()
      if shouldClose {
        close(fd)
      }
    }

    var destAddr = sockaddr_in()
    destAddr.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
    destAddr.sin_family = sa_family_t(AF_INET)
    destAddr.sin_port = DlnaProtocol.ssdpPort.bigEndian
    inet_pton(AF_INET, DlnaProtocol.ssdpAddress, &destAddr.sin_addr)

    let targets = [
      DlnaProtocol.targetMediaRenderer,
      DlnaProtocol.serviceAvTransport,
      DlnaProtocol.targetRootDevice,
      DlnaProtocol.targetSsdpAll,
    ]
    var buffer = [UInt8](repeating: 0, count: 4096)

    for _ in 0..<3 {
      if !isActive(expectedGeneration) { break }
      let lanAddresses = Self.findLanIpv4Addresses()
      for target in targets {
        let request = DlnaProtocol.buildMSearchRequest(searchTarget: target)
        let bytes = Array(request.utf8)
        sendSearchPacket(fd: fd, bytes: bytes, destAddr: &destAddr, lanAddresses: lanAddresses)
      }

      let deadline = Date().addingTimeInterval(3.5)
      while isActive(expectedGeneration) && Date() < deadline {
        let received = recv(fd, &buffer, buffer.count, 0)
        if received > 0 {
          if let packet = String(bytes: buffer[0..<received], encoding: .utf8),
            let location = DlnaProtocol.parseSsdpLocation(packet: packet)
          {
            stateLock.lock()
            let inserted = seenLocations.insert(location).inserted
            stateLock.unlock()
            if inserted {
              fetchDeviceDescription(location: location, expectedGeneration: expectedGeneration)
            }
          }
        } else if received < 0 && errno != EAGAIN && errno != EWOULDBLOCK {
          break
        }
      }
    }
  }

  private func sendSearchPacket(
    fd: Int32,
    bytes: [UInt8],
    destAddr: inout sockaddr_in,
    lanAddresses: [in_addr]
  ) {
    var sentOnLan = false
    for var interfaceAddress in lanAddresses {
      let optionResult = setsockopt(
        fd,
        IPPROTO_IP,
        IP_MULTICAST_IF,
        &interfaceAddress,
        socklen_t(MemoryLayout<in_addr>.size)
      )
      if optionResult == 0 {
        let sent = withUnsafePointer(to: &destAddr) { ptr in
          ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { sockPtr in
            sendto(fd, bytes, bytes.count, 0, sockPtr, socklen_t(MemoryLayout<sockaddr_in>.size))
          }
        }
        if sent >= 0 {
          sentOnLan = true
        }
      }
    }
    if !sentOnLan {
      withUnsafePointer(to: &destAddr) { ptr in
        ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { sockPtr in
          _ = sendto(fd, bytes, bytes.count, 0, sockPtr, socklen_t(MemoryLayout<sockaddr_in>.size))
        }
      }
    }
  }

  private static func findLanIpv4Addresses() -> [in_addr] {
    var ifaddrPointer: UnsafeMutablePointer<ifaddrs>?
    guard getifaddrs(&ifaddrPointer) == 0, let firstAddr = ifaddrPointer else {
      return []
    }
    defer { freeifaddrs(ifaddrPointer) }

    var prioritized: [(priority: Int, address: in_addr)] = []
    var cursor: UnsafeMutablePointer<ifaddrs>? = firstAddr
    while let current = cursor {
      let flags = Int32(current.pointee.ifa_flags)
      let isUp = (flags & IFF_UP) != 0
      let isRunning = (flags & IFF_RUNNING) != 0
      let isLoopback = (flags & IFF_LOOPBACK) != 0
      let isPointToPoint = (flags & IFF_POINTOPOINT) != 0
      let supportsMulticast = (flags & IFF_MULTICAST) != 0
      if isUp && isRunning && !isLoopback && !isPointToPoint && supportsMulticast,
         let addr = current.pointee.ifa_addr,
         addr.pointee.sa_family == UInt8(AF_INET),
         let namePtr = current.pointee.ifa_name
      {
        let name = String(cString: namePtr).lowercased()
        let isTunnelOrCellular = name.hasPrefix("utun")
          || name.hasPrefix("tun")
          || name.hasPrefix("ipsec")
          || name.hasPrefix("ppp")
          || name.hasPrefix("pdp_ip")
          || name.hasPrefix("awdl")
          || name.hasPrefix("llw")
        if !isTunnelOrCellular {
          let sin = addr.withMemoryRebound(to: sockaddr_in.self, capacity: 1) { $0.pointee }
          let hostOrder = UInt32(bigEndian: sin.sin_addr.s_addr)
          let isLinkLocal = (hostOrder & 0xFFFF0000) == 0xA9FE0000
          if !isLinkLocal {
            let priority = name.hasPrefix("en") ? 0 : 1
            prioritized.append((priority: priority, address: sin.sin_addr))
          }
        }
      }
      cursor = current.pointee.ifa_next
    }
    return prioritized.sorted { $0.priority < $1.priority }.map { $0.address }
  }

  private func fetchDeviceDescription(location: String, expectedGeneration: UInt64) {
    guard let url = URL(string: location) else { return }
    var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 4.5)
    request.httpMethod = "GET"
    URLSession.shared.dataTask(with: request) { [weak self] data, response, _ in
      guard let self,
        let data,
        let http = response as? HTTPURLResponse,
        (200..<300).contains(http.statusCode),
        let device = DlnaProtocol.parseDeviceDescription(location: location, data: data)
      else {
        if let self {
          self.stateLock.lock()
          if self.generation == expectedGeneration {
            self.seenLocations.remove(location)
          }
          self.stateLock.unlock()
        }
        return
      }
      self.stateLock.lock()
      let changed = self.devicesById[device.id] != device
      self.devicesById[device.id] = device
      self.stateLock.unlock()
      if changed {
        self.onDevicesChanged(self.getDevices())
      }
    }.resume()
  }
}
