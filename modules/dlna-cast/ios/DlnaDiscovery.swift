import Darwin
import Foundation

final class DlnaDiscovery {
  private let queue = DispatchQueue(label: "com.lumajelly.dlna.discovery", qos: .userInitiated)
  private let stateLock = NSLock()
  private var devicesById: [String: DlnaDeviceRecord] = [:]
  private var seenLocations: Set<String> = []
  private var running = false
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
    stop()
    stateLock.lock()
    seenLocations.removeAll()
    running = true
    stateLock.unlock()

    queue.async { [weak self] in
      self?.runDiscoveryLoop()
    }
  }

  func stop() {
    stateLock.lock()
    running = false
    let fd = activeSocket
    activeSocket = -1
    stateLock.unlock()
    if fd >= 0 {
      close(fd)
    }
  }

  private func isRunning() -> Bool {
    stateLock.lock()
    let flag = running
    stateLock.unlock()
    return flag
  }

  private func runDiscoveryLoop() {
    let fd = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP)
    guard fd >= 0 else {
      stop()
      return
    }

    var reuse: Int32 = 1
    setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &reuse, socklen_t(MemoryLayout<Int32>.size))
    var timeout = timeval(tv_sec: 1, tv_usec: 0)
    setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &timeout, socklen_t(MemoryLayout<timeval>.size))

    stateLock.lock()
    if !running {
      stateLock.unlock()
      close(fd)
      return
    }
    activeSocket = fd
    stateLock.unlock()

    defer {
      stateLock.lock()
      running = false
      if activeSocket == fd {
        activeSocket = -1
      }
      stateLock.unlock()
      close(fd)
    }

    var destAddr = sockaddr_in()
    destAddr.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
    destAddr.sin_family = sa_family_t(AF_INET)
    destAddr.sin_port = DlnaProtocol.ssdpPort.bigEndian
    inet_pton(AF_INET, DlnaProtocol.ssdpAddress, &destAddr.sin_addr)

    let targets = [
      DlnaProtocol.targetMediaRenderer,
      DlnaProtocol.serviceAvTransport,
    ]
    var buffer = [UInt8](repeating: 0, count: 4096)

    for _ in 0..<3 {
      if !isRunning() { break }
      for target in targets {
        let request = DlnaProtocol.buildMSearchRequest(searchTarget: target)
        let bytes = Array(request.utf8)
        withUnsafePointer(to: &destAddr) { ptr in
          ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { sockPtr in
            _ = sendto(fd, bytes, bytes.count, 0, sockPtr, socklen_t(MemoryLayout<sockaddr_in>.size))
          }
        }
      }

      let deadline = Date().addingTimeInterval(3.5)
      while isRunning() && Date() < deadline {
        let received = recv(fd, &buffer, buffer.count, 0)
        if received > 0 {
          if let packet = String(bytes: buffer[0..<received], encoding: .utf8),
            let location = DlnaProtocol.parseSsdpLocation(packet: packet)
          {
            stateLock.lock()
            let inserted = seenLocations.insert(location).inserted
            stateLock.unlock()
            if inserted {
              fetchDeviceDescription(location: location)
            }
          }
        } else if received < 0 && errno != EAGAIN && errno != EWOULDBLOCK {
          break
        }
      }
    }
  }

  private func fetchDeviceDescription(location: String) {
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
