import Foundation

struct DlnaDeviceRecord: Equatable {
  let id: String
  let name: String
  let manufacturer: String?
  let modelName: String?
  let location: String
  let avTransportUrl: String
  let avTransportServiceType: String
  let renderingControlUrl: String?
  let renderingControlServiceType: String
  let host: String?

  func toDictionary() -> [String: Any] {
    var dict: [String: Any] = [
      "id": id,
      "name": name,
      "location": location,
      "avTransportUrl": avTransportUrl,
    ]
    if let manufacturer { dict["manufacturer"] = manufacturer }
    if let modelName { dict["modelName"] = modelName }
    if let renderingControlUrl { dict["renderingControlUrl"] = renderingControlUrl }
    if let host { dict["host"] = host }
    return dict
  }
}

enum DlnaProtocol {
  static let ssdpAddress = "239.255.255.250"
  static let ssdpPort: UInt16 = 1900
  static let serviceAvTransport = "urn:schemas-upnp-org:service:AVTransport:1"
  static let serviceRenderingControl = "urn:schemas-upnp-org:service:RenderingControl:1"
  static let targetMediaRenderer = "urn:schemas-upnp-org:device:MediaRenderer:1"
  static let targetRootDevice = "upnp:rootdevice"
  static let targetSsdpAll = "ssdp:all"

  static func buildMSearchRequest(searchTarget: String, mxSeconds: Int = 3) -> String {
    return [
      "M-SEARCH * HTTP/1.1",
      "HOST: \(ssdpAddress):\(ssdpPort)",
      "MAN: \"ssdp:discover\"",
      "MX: \(mxSeconds)",
      "ST: \(searchTarget)",
      "USER-AGENT: LumaJelly/1.0 UPnP/1.1",
      "",
      "",
    ].joined(separator: "\r\n")
  }

  static func parseSsdpLocation(packet: String) -> String? {
    for rawLine in packet.components(separatedBy: .newlines) {
      guard let colonIdx = rawLine.firstIndex(of: ":") else { continue }
      let key = rawLine[..<colonIdx].trimmingCharacters(in: .whitespaces).lowercased()
      if key == "location" {
        let value = rawLine[rawLine.index(after: colonIdx)...].trimmingCharacters(in: .whitespaces)
        let lower = value.lowercased()
        if lower.hasPrefix("http://") || lower.hasPrefix("https://") {
          return value
        }
      }
    }
    return nil
  }

  static func parseDeviceDescription(location: String, data: Data) -> DlnaDeviceRecord? {
    let sanitizedData: Data
    if data.count >= 3, data[0] == 0xEF, data[1] == 0xBB, data[2] == 0xBF {
      sanitizedData = data.dropFirst(3)
    } else {
      sanitizedData = data
    }
    let delegate = DeviceDescriptionParser(location: location)
    let parser = XMLParser(data: sanitizedData)
    parser.delegate = delegate
    parser.shouldProcessNamespaces = false
    guard parser.parse() else { return nil }
    return delegate.buildRecord()
  }

  static func resolveUrl(baseUrl: String, relativeOrAbsolute: String) -> String {
    let lower = relativeOrAbsolute.lowercased()
    if lower.hasPrefix("http://") || lower.hasPrefix("https://") {
      return relativeOrAbsolute
    }
    if let base = URL(string: baseUrl), let resolved = URL(string: relativeOrAbsolute, relativeTo: base)?.absoluteURL {
      return resolved.absoluteString
    }
    let trimmedBase = baseUrl.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
    let trimmedRel = relativeOrAbsolute.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
    return "\(trimmedBase)/\(trimmedRel)"
  }

  static func escapeXml(_ value: String) -> String {
    var escaped = value.replacingOccurrences(of: "&", with: "&amp;")
    escaped = escaped.replacingOccurrences(of: "<", with: "&lt;")
    escaped = escaped.replacingOccurrences(of: ">", with: "&gt;")
    escaped = escaped.replacingOccurrences(of: "\"", with: "&quot;")
    escaped = escaped.replacingOccurrences(of: "'", with: "&apos;")
    return escaped
  }

  static func formatDuration(_ seconds: Double) -> String {
    let total = max(0, Int(seconds))
    let hours = total / 3600
    let minutes = (total % 3600) / 60
    let secs = total % 60
    return String(format: "%02d:%02d:%02d", hours, minutes, secs)
  }

  static func parseTimeToSeconds(_ raw: String?) -> Double {
    guard let raw else { return 0 }
    let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    if trimmed.isEmpty || trimmed.caseInsensitiveCompare("NOT_IMPLEMENTED") == .orderedSame {
      return 0
    }
    let parts = trimmed.split(separator: ":")
    guard parts.count == 3,
      let hours = Double(parts[0]),
      let minutes = Double(parts[1]),
      let secs = Double(parts[2])
    else {
      return 0
    }
    return max(0, hours * 3600 + minutes * 60 + secs)
  }

  static func buildDidlLite(
    mediaUrl: String,
    title: String,
    mimeType: String,
    durationSec: Double?
  ) -> String {
    let safeTitle = escapeXml(title.isEmpty ? "Video" : title)
    let safeUrl = escapeXml(mediaUrl)
    let safeMime = escapeXml(mimeType.isEmpty ? "video/mp4" : mimeType)
    let durationAttr: String
    if let durationSec, durationSec > 0 {
      durationAttr = " duration=\"\(formatDuration(durationSec))\""
    } else {
      durationAttr = ""
    }
    return "<DIDL-Lite xmlns=\"urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/\" "
      + "xmlns:dc=\"http://purl.org/dc/elements/1.1/\" "
      + "xmlns:upnp=\"urn:schemas-upnp-org:metadata-1-0/upnp/\">"
      + "<item id=\"0\" parentID=\"-1\" restricted=\"1\">"
      + "<dc:title>\(safeTitle)</dc:title>"
      + "<upnp:class>object.item.videoItem.movie</upnp:class>"
      + "<res protocolInfo=\"http-get:*:\(safeMime):*\"\(durationAttr)>"
      + "\(safeUrl)</res>"
      + "</item></DIDL-Lite>"
  }

  static func buildSoapEnvelope(serviceType: String, action: String, bodyXml: String) -> String {
    return "<?xml version=\"1.0\" encoding=\"utf-8\"?>"
      + "<s:Envelope xmlns:s=\"http://schemas.xmlsoap.org/soap/envelope/\" "
      + "s:encodingStyle=\"http://schemas.xmlsoap.org/soap/encoding/\">"
      + "<s:Body><u:\(action) xmlns:u=\"\(serviceType)\">\(bodyXml)</u:\(action)></s:Body>"
      + "</s:Envelope>"
  }

  static func extractXmlTagValue(xml: String, tagName: String) -> String? {
    let pattern = "<(?:[a-zA-Z0-9_-]+:)?\(tagName)\\b[^>]*>(.*?)</(?:[a-zA-Z0-9_-]+:)?\(tagName)>"
    guard let regex = try? NSRegularExpression(pattern: pattern, options: [.dotMatchesLineSeparators, .caseInsensitive]) else {
      return nil
    }
    let range = NSRange(xml.startIndex..<xml.endIndex, in: xml)
    guard let match = regex.firstMatch(in: xml, options: [], range: range),
      match.numberOfRanges > 1,
      let valueRange = Range(match.range(at: 1), in: xml)
    else {
      return nil
    }
    return String(xml[valueRange]).trimmingCharacters(in: .whitespacesAndNewlines)
  }
}

private final class DeviceDescriptionParser: NSObject, XMLParserDelegate {
  private let location: String
  private var urlBase: String?
  private var udn: String?
  private var friendlyName: String?
  private var manufacturer: String?
  private var modelName: String?
  private var fallbackUdn: String?
  private var fallbackFriendlyName: String?
  private var fallbackManufacturer: String?
  private var fallbackModelName: String?

  private var deviceDepth = 0
  private var inService = false
  private var currentServiceType: String?
  private var currentControlUrl: String?

  private var avTransportUrl: String?
  private var avTransportServiceType = DlnaProtocol.serviceAvTransport
  private var renderingControlUrl: String?
  private var renderingControlServiceType = DlnaProtocol.serviceRenderingControl

  private var currentElement = ""
  private var currentText = ""

  init(location: String) {
    self.location = location
  }

  func parser(
    _ parser: XMLParser,
    didStartElement elementName: String,
    namespaceURI: String?,
    qualifiedName qName: String?,
    attributes attributeDict: [String: String] = [:]
  ) {
    let tag = Self.localName(elementName)
    currentElement = tag
    currentText = ""
    if tag == "device" {
      deviceDepth += 1
    } else if tag == "service" {
      inService = true
      currentServiceType = nil
      currentControlUrl = nil
    }
  }

  func parser(_ parser: XMLParser, foundCharacters string: String) {
    currentText += string
  }

  func parser(
    _ parser: XMLParser,
    didEndElement elementName: String,
    namespaceURI: String?,
    qualifiedName qName: String?
  ) {
    let tag = Self.localName(elementName)
    let trimmed = currentText.trimmingCharacters(in: .whitespacesAndNewlines)
    switch tag {
    case "URLBase":
      if !trimmed.isEmpty { urlBase = trimmed }
    case "UDN":
      if !trimmed.isEmpty {
        if deviceDepth == 1 && (udn == nil || udn?.isEmpty == true) {
          udn = trimmed
        } else if deviceDepth > 1 && (fallbackUdn == nil || fallbackUdn?.isEmpty == true) {
          fallbackUdn = trimmed
        }
      }
    case "friendlyName":
      if !trimmed.isEmpty {
        if deviceDepth == 1 && (friendlyName == nil || friendlyName?.isEmpty == true) {
          friendlyName = trimmed
        } else if deviceDepth > 1 && (fallbackFriendlyName == nil || fallbackFriendlyName?.isEmpty == true) {
          fallbackFriendlyName = trimmed
        }
      }
    case "manufacturer":
      if !trimmed.isEmpty {
        if deviceDepth == 1 && (manufacturer == nil || manufacturer?.isEmpty == true) {
          manufacturer = trimmed
        } else if deviceDepth > 1 && (fallbackManufacturer == nil || fallbackManufacturer?.isEmpty == true) {
          fallbackManufacturer = trimmed
        }
      }
    case "modelName":
      if !trimmed.isEmpty {
        if deviceDepth == 1 && (modelName == nil || modelName?.isEmpty == true) {
          modelName = trimmed
        } else if deviceDepth > 1 && (fallbackModelName == nil || fallbackModelName?.isEmpty == true) {
          fallbackModelName = trimmed
        }
      }
    case "serviceType":
      if inService && !trimmed.isEmpty { currentServiceType = trimmed }
    case "controlURL":
      if inService && !trimmed.isEmpty { currentControlUrl = trimmed }
    case "service":
      if let serviceType = currentServiceType, let controlUrl = currentControlUrl, !controlUrl.isEmpty {
        let resolved = DlnaProtocol.resolveUrl(baseUrl: urlBase ?? location, relativeOrAbsolute: controlUrl)
        if serviceType.range(of: "AVTransport", options: .caseInsensitive) != nil && avTransportUrl == nil {
          avTransportUrl = resolved
          avTransportServiceType = serviceType
        } else if serviceType.range(of: "RenderingControl", options: .caseInsensitive) != nil && renderingControlUrl == nil {
          renderingControlUrl = resolved
          renderingControlServiceType = serviceType
        }
      }
      inService = false
      currentServiceType = nil
      currentControlUrl = nil
    case "device":
      if deviceDepth > 0 { deviceDepth -= 1 }
    default:
      break
    }
    currentElement = ""
    currentText = ""
  }

  func buildRecord() -> DlnaDeviceRecord? {
    guard let avTransportUrl else { return nil }
    let host = URL(string: location)?.host
    let resolvedUdn = (udn?.isEmpty == false ? udn : nil) ?? (fallbackUdn?.isEmpty == false ? fallbackUdn : nil)
    let resolvedFriendlyName = (friendlyName?.isEmpty == false ? friendlyName : nil) ?? (fallbackFriendlyName?.isEmpty == false ? fallbackFriendlyName : nil)
    let resolvedManufacturer = (manufacturer?.isEmpty == false ? manufacturer : nil) ?? (fallbackManufacturer?.isEmpty == false ? fallbackManufacturer : nil)
    let resolvedModelName = (modelName?.isEmpty == false ? modelName : nil) ?? (fallbackModelName?.isEmpty == false ? fallbackModelName : nil)
    let deviceId = resolvedUdn ?? location
    let displayName = resolvedFriendlyName ?? resolvedModelName ?? host ?? "DLNA Device"
    return DlnaDeviceRecord(
      id: deviceId,
      name: displayName,
      manufacturer: resolvedManufacturer,
      modelName: resolvedModelName,
      location: location,
      avTransportUrl: avTransportUrl,
      avTransportServiceType: avTransportServiceType,
      renderingControlUrl: renderingControlUrl,
      renderingControlServiceType: renderingControlServiceType,
      host: host
    )
  }

  private static func localName(_ raw: String) -> String {
    if let colon = raw.firstIndex(of: ":") {
      return String(raw[raw.index(after: colon)...])
    }
    return raw
  }
}
