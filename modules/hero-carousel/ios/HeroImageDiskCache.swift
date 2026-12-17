import CryptoKit
import Foundation

private let heroDiskCacheDirName = "hero_image_disk_cache"
private let heroDiskCacheMaxBytes: UInt64 = 100 * 1024 * 1024 // 100 MiB
private let heroDiskCacheMaxAge: TimeInterval = 14 * 24 * 60 * 60 // 14 days

private let heroVolatileAuthParams: Set<String> = [
  "api_key",
  "apikey",
  "token",
  "x-emby-token",
  "x-mediabrowser-token",
]

private let heroCanonicalParamPriority: [String: Int] = [
  "fillWidth": 0,
  "fillHeight": 1,
  "maxWidth": 2,
  "maxHeight": 3,
  "width": 4,
  "height": 5,
  "quality": 6,
  "tag": 7,
  "imageIndex": 8,
]

/// Canonicalizes a remote HTTP(S) image URL into a deterministic cache key
/// matching JS `getImageCacheKey` and Android `canonicalHeroImageCacheKey`.
func canonicalHeroImageCacheKey(_ urlString: String) -> String {
  let trimmed = urlString.trimmingCharacters(in: .whitespacesAndNewlines)
  guard
    !trimmed.isEmpty,
    var components = URLComponents(string: trimmed),
    let scheme = components.scheme?.lowercased(),
    scheme == "http" || scheme == "https",
    let host = components.host?.lowercased()
  else {
    return trimmed
  }

  components.scheme = scheme
  components.host = host
  components.fragment = nil
  if (scheme == "http" && components.port == 80)
    || (scheme == "https" && components.port == 443)
  {
    components.port = nil
  }
  if components.path.isEmpty {
    components.path = "/"
  }

  if let items = components.queryItems {
    let filtered = items
      .filter { !heroVolatileAuthParams.contains($0.name.lowercased()) }
      .sorted { lhs, rhs in
        if lhs.name != rhs.name {
          let leftPriority = heroCanonicalParamPriority[lhs.name] ?? Int.max
          let rightPriority = heroCanonicalParamPriority[rhs.name] ?? Int.max
          if leftPriority != rightPriority {
            return leftPriority < rightPriority
          }
          return lhs.name < rhs.name
        }
        return (lhs.value ?? "") < (rhs.value ?? "")
      }
    components.queryItems = filtered.isEmpty ? nil : filtered
  }

  return components.url?.absoluteString ?? trimmed
}

/// Persistent, URL-keyed L2 disk LRU cache for Hero Carousel images.
/// Raw encoded bytes are stored atomically in `Caches/hero_image_disk_cache`
/// so cold launches decode locally without re-downloading from Jellyfin.
final class HeroImageDiskCache: @unchecked Sendable {
  static let shared = HeroImageDiskCache()

  private let queue = DispatchQueue(label: "com.lumajelly.herocarousel.diskcache", qos: .utility)
  private let fileManager = FileManager.default
  private let directoryURL: URL
  private let maxBytes: UInt64
  private let maxAge: TimeInterval

  init(
    directoryURL: URL? = nil,
    maxBytes: UInt64 = heroDiskCacheMaxBytes,
    maxAge: TimeInterval = heroDiskCacheMaxAge
  ) {
    if let directoryURL {
      self.directoryURL = directoryURL
    } else {
      let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first
        ?? URL(fileURLWithPath: NSTemporaryDirectory(), isDirectory: true)
      self.directoryURL = caches.appendingPathComponent(heroDiskCacheDirName, isDirectory: true)
    }
    self.maxBytes = maxBytes
    self.maxAge = maxAge
  }

  func get(urlString: String) -> Data? {
    let targetURL = fileURL(for: urlString)
    return queue.sync {
      guard fileManager.fileExists(atPath: targetURL.path) else { return nil }
      let now = Date()
      if let attrs = try? fileManager.attributesOfItem(atPath: targetURL.path),
        let modified = attrs[.modificationDate] as? Date,
        maxAge > 0,
        now.timeIntervalSince(modified) > maxAge
      {
        try? fileManager.removeItem(at: targetURL)
        return nil
      }
      guard let data = try? Data(contentsOf: targetURL), !data.isEmpty else {
        try? fileManager.removeItem(at: targetURL)
        return nil
      }
      try? fileManager.setAttributes([.modificationDate: now], ofItemAtPath: targetURL.path)
      return data
    }
  }

  func put(urlString: String, data: Data) {
    guard !data.isEmpty, UInt64(data.count) <= maxBytes else { return }
    let targetURL = fileURL(for: urlString)
    queue.async {
      do {
        if !self.fileManager.fileExists(atPath: self.directoryURL.path) {
          try self.fileManager.createDirectory(
            at: self.directoryURL,
            withIntermediateDirectories: true
          )
        }
        try data.write(to: targetURL, options: [.atomic])
        try? self.fileManager.setAttributes(
          [.modificationDate: Date()],
          ofItemAtPath: targetURL.path
        )
        self.trimLocked()
      } catch {
        // Disk cache is best-effort; never fail an image load on I/O errors.
      }
    }
  }

  func clear() {
    queue.sync {
      guard let items = try? fileManager.contentsOfDirectory(
        at: directoryURL,
        includingPropertiesForKeys: nil
      ) else {
        return
      }
      for item in items {
        try? fileManager.removeItem(at: item)
      }
    }
  }

  private func fileURL(for urlString: String) -> URL {
    let canonical = canonicalHeroImageCacheKey(urlString)
    let digest = SHA256.hash(data: Data(canonical.utf8))
    let hex = digest.map { String(format: "%02x", $0) }.joined()
    return directoryURL.appendingPathComponent("\(hex).img")
  }

  private func trimLocked() {
    let keys: [URLResourceKey] = [.fileSizeKey, .contentModificationDateKey, .isRegularFileKey]
    guard let urls = try? fileManager.contentsOfDirectory(
      at: directoryURL,
      includingPropertiesForKeys: keys,
      options: [.skipsHiddenFiles]
    ) else {
      return
    }

    let now = Date()
    var entries: [(url: URL, size: UInt64, modified: Date)] = []
    var totalBytes: UInt64 = 0

    for url in urls {
      guard let values = try? url.resourceValues(forKeys: Set(keys)),
        values.isRegularFile == true
      else {
        continue
      }
      let modified = values.contentModificationDate ?? Date.distantPast
      let size = UInt64(max(0, values.fileSize ?? 0))
      if maxAge > 0 && now.timeIntervalSince(modified) > maxAge {
        try? fileManager.removeItem(at: url)
      } else {
        entries.append((url: url, size: size, modified: modified))
        totalBytes += size
      }
    }

    guard totalBytes > maxBytes else { return }
    entries.sort { $0.modified < $1.modified }
    for entry in entries {
      if totalBytes <= maxBytes { break }
      if (try? fileManager.removeItem(at: entry.url)) != nil {
        totalBytes = totalBytes >= entry.size ? totalBytes - entry.size : 0
      }
    }
  }
}
