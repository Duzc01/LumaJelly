#if os(iOS) && !targetEnvironment(macCatalyst)
import AVKit
import SwiftUI

// The output sheet's drawing: it follows the controller's state and hands every tap back to it. The same
// sheet as OutputSheet.kt.

private let accent = castConnectedTint
private let sheetColor = Color(red: 20 / 255, green: 21 / 255, blue: 25 / 255)
private let rowColor = Color.white.opacity(0.05)
private let selectedRowColor = Color.white.opacity(0.13)
private let selectedRowBorder = Color.white.opacity(0.28)
private let dividerColor = Color.white.opacity(0.10)
private let captionColor = Color.white.opacity(0.58)
private let failureColor = Color(red: 1, green: 105 / 255, blue: 97 / 255)

/// Side by side at the usual text sizes; one above the other at the accessibility ones, where a row has no
/// width left for its texts.
private func rowLayout(_ size: DynamicTypeSize, spacing: CGFloat) -> AnyLayout {
  size.isAccessibilitySize
    ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(spacing: spacing))
}

private func nameLines(_ size: DynamicTypeSize) -> Int {
  size.isAccessibilitySize ? 4 : 2
}

/// The controller's state for SwiftUI.
final class OutputSheetStore: ObservableObject {
  @Published private(set) var state: OutputSheetState

  init(controller: OutputSheetController) {
    state = controller.state
    controller.onState = { [weak self] in self?.state = $0 }
  }
}

struct OutputSheetView: View {
  @ObservedObject var store: OutputSheetStore
  let strings: OutputPickerStrings
  let controller: OutputSheetController
  var onDismiss: (() -> Void)? = nil

  private var listRowCount: Int {
    if case let .list(rows) = store.state { return rows.count }
    return 0
  }

  private var isLongList: Bool {
    if case .list = store.state { return listRowCount > 5 }
    return false
  }

  var body: some View {
    ViewThatFits(in: .vertical) {
      if !isLongList {
        sheetBody(scrolls: false)
      }
      sheetBody(scrolls: true)
    }
    // A popover takes the ideal width; a sheet, the window's.
    .frame(idealWidth: RemoteTargetConstants.popoverWidth, maxWidth: .infinity)
    .background(sheetColor)
    .foregroundStyle(.white)
    .preferredColorScheme(.dark)
  }

  @ViewBuilder
  private func sheetBody(scrolls: Bool) -> some View {
    VStack(spacing: 0) {
      if case .list = store.state {
        HStack(spacing: 8) {
          Image(systemName: "tv")
            .outputGlyph(inkSize: 17.5, weight: .medium)
            .foregroundStyle(.white)
          Text(strings.get("title"))
            .font(.system(size: 15, weight: .semibold))
            .lineLimit(1)
            .foregroundStyle(.white)
            .accessibilityAddTraits(.isHeader)
          Spacer(minLength: 8)
          if let onDismiss {
            Button(action: onDismiss) {
              Image(systemName: "xmark")
                .outputGlyph(inkSize: 11.5, weight: .semibold)
                .foregroundStyle(.white)
                .frame(width: 32, height: 32)
                .background(Color.white.opacity(0.08), in: Circle())
            }
            .buttonStyle(OutputPressedButtonStyle())
            .accessibilityLabel(strings.get("close"))
          }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 13)

        Rectangle()
          .fill(dividerColor)
          .frame(height: 0.5)
      }

      if scrolls {
        ScrollView(showsIndicators: false) {
          sheetContent
            .padding(.horizontal, isConnected ? 16 : 12)
            .padding(.vertical, isConnected ? 16 : 8)
        }
        .frame(maxHeight: isConnected ? nil : 300)
      } else {
        sheetContent
          .padding(.horizontal, isConnected ? 16 : 12)
          .padding(.vertical, isConnected ? 16 : 8)
      }
    }
  }

  private var isConnected: Bool {
    if case .connected = store.state { return true }
    return false
  }

  @ViewBuilder
  private var sheetContent: some View {
    VStack(alignment: .leading, spacing: isConnected ? 16 : 8) {
      switch store.state {
      case let .list(rows):
        OutputListView(rows: rows, strings: strings, controller: controller)
      case let .connected(panel):
        ConnectedPanelView(panel: panel, strings: strings, controller: controller, onDismiss: onDismiss)
      }
    }
  }
}

/// Centered modal card when the sheet opens without a button anchor, matching JS `DlnaCastSheet`.
struct OutputSheetModalView: View {
  @ObservedObject var store: OutputSheetStore
  let strings: OutputPickerStrings
  let controller: OutputSheetController
  let onDismiss: () -> Void

  var body: some View {
    GeometryReader { geometry in
      let maxCardHeight = max(220, (geometry.size.height * 0.86).rounded())
      let cardShape = RoundedRectangle(cornerRadius: 18, style: .continuous)
      ZStack {
        Color(red: 4 / 255, green: 6 / 255, blue: 10 / 255, opacity: 0.62)
          .ignoresSafeArea()
          .onTapGesture(perform: onDismiss)

        OutputSheetView(
          store: store, strings: strings, controller: controller,
          onDismiss: onDismiss
        )
        .frame(maxWidth: 420)
        .frame(maxHeight: maxCardHeight)
        .clipShape(cardShape)
        .contentShape(cardShape)
        .onTapGesture {}
        .overlay(cardShape.stroke(Color.white.opacity(0.14), lineWidth: 0.5))
        .shadow(color: .black.opacity(0.5), radius: 24, y: 12)
        .padding(20)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
    .preferredColorScheme(.dark)
  }
}

private struct OutputListView: View {
  let rows: [OutputRow]
  let strings: OutputPickerStrings
  let controller: OutputSheetController

  var body: some View {
    // Keyed: a press stays with its receiver when discovery sorts another one before it, and AirPlay's button lives on.
    ForEach(rows, id: \.key) { row in
      switch row {
      case let .thisDevice(kind, playing, continueHere):
        SheetRow(
          icon: kind == .tablet ? "ipad" : "iphone",
          title: strings.get(kind == .tablet ? "thisTablet" : "thisPhone"),
          caption: continueHere ? strings.get("continueHere") : playing.map { _ in strings.get("playing") },
          action: { controller.tap(row) }
        )
      case let .device(_, name, videoOut, status):
        DeviceRowView(row: row, name: name, videoOut: videoOut, status: status, strings: strings, controller: controller)
      case let .airPlay(activeRoute):
        // The system picker's own button takes the tap: AirPlay routes are not listed by any API.
        SheetRow(icon: "airplayvideo", title: strings.get("airPlay"), caption: activeRoute ?? strings.get("airPlayCaption"))
          .overlay(AirPlayPickerButton())
      case .dlnaHeader:
        Text(strings.get("dlna"))
          .font(.footnote.weight(.semibold))
          .foregroundStyle(captionColor)
          .padding(.leading, 4)
          .padding(.top, 6)
          .accessibilityAddTraits(.isHeader)
      case let .dlna(_, name, connected):
        SheetRow(
          icon: "tv",
          title: name,
          caption: connected ? strings.get("dlnaConnected") : nil,
          selected: connected,
          action: { controller.tap(row) }
        ) {
          if connected {
            Image(systemName: "checkmark.circle.fill")
              .outputGlyph(inkSize: 16.5, weight: .regular)
              .foregroundStyle(accent)
          } else {
            Image(systemName: "chevron.right")
              .outputGlyph(inkSize: 10.5, weight: .semibold)
              .foregroundStyle(Color.white.opacity(0.4))
          }
        }
      case let .status(status):
        StatusRowView(row: row, status: status, strings: strings, controller: controller)
      }
    }
  }
}

private struct DeviceRowView: View {
  let row: OutputRow
  let name: String
  let videoOut: Bool
  let status: DeviceStatus
  let strings: OutputPickerStrings
  let controller: OutputSheetController

  var body: some View {
    SheetRow(
      icon: videoOut ? "tv" : "hifispeaker",
      title: name,
      caption: caption,
      captionStyle: isFailed ? failureColor : captionColor,
      selected: status == .connected,
      action: { controller.tap(row) }
    ) {
      switch status {
      case .connecting:
        ProgressView().tint(.white)
        Button(strings.get("cancel")) { controller.cancel() }
          .foregroundStyle(accent)
      case .connected:
        Image(systemName: "checkmark.circle.fill")
          .outputGlyph(inkSize: 16.5, weight: .regular)
          .foregroundStyle(accent)
      default:
        Image(systemName: "chevron.right")
          .outputGlyph(inkSize: 10.5, weight: .semibold)
          .foregroundStyle(Color.white.opacity(0.4))
      }
    }
    // Cancel is a button inside the row's own, which VoiceOver reads as one element: the row offers it as an action.
    .modifier(CancelAction(label: status == .connecting ? strings.get("cancel") : nil, cancel: controller.cancel))
  }

  private var isFailed: Bool {
    if case .failed = status { return true }
    return false
  }

  private var caption: String {
    switch status {
    case .idle: return strings.get("castCaption")
    case .connecting: return strings.get("connecting")
    case .connected: return strings.get("connected")
    case let .failed(cause): return strings.cause(cause)
    }
  }
}

private struct StatusRowView: View {
  let row: OutputRow
  let status: SheetStatus
  let strings: OutputPickerStrings
  let controller: OutputSheetController

  var body: some View {
    HStack(spacing: 12) {
      if status == .searching {
        ProgressView().tint(captionColor)
      }
      Text(strings.get(key))
        .font(.subheadline)
        .foregroundStyle(captionColor)
        .frame(maxWidth: .infinity, alignment: .leading)
      if status == .playServicesMissing || status == .playServicesUpdate {
        Button(strings.get("playServicesAction")) { controller.tap(row) }
          .foregroundStyle(accent)
      }
    }
    .padding(.horizontal, 4)
    .padding(.vertical, 10)
  }

  private var key: String {
    switch status {
    case .searching: return "searching"
    case .noDevices: return "noDevices"
    case .playServicesMissing: return "playServicesMissing"
    case .playServicesUpdate: return "playServicesUpdate"
    }
  }
}

private struct ConnectedPanelView: View {
  let panel: ConnectedPanel
  let strings: OutputPickerStrings
  let controller: OutputSheetController
  var onDismiss: (() -> Void)? = nil
  @Environment(\.dynamicTypeSize) private var typeSize

  var body: some View {
    let header = rowLayout(typeSize, spacing: 10)
    header {
      Image(systemName: panel.videoOut ? "tv" : "hifispeaker")
        .outputGlyph(inkSize: 17.5, weight: .medium)
        .foregroundStyle(accent)
        .frame(width: 36, height: 36)
        .background(Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
      VStack(alignment: .leading, spacing: 2) {
        Text(panel.target.name)
          .font(.system(size: 15, weight: .semibold))
          .lineLimit(nameLines(typeSize))
        Text(strings.get(panel.reconnecting ? "reconnecting" : "connected"))
          .font(.system(size: 12))
          .foregroundStyle(captionColor)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      Button {
        controller.change()
      } label: {
        Text(strings.get("change"))
          .font(.system(size: 12, weight: .medium))
          .foregroundStyle(panel.canChange ? Color.white : captionColor)
          .padding(.horizontal, 10)
          .padding(.vertical, 5)
          .background(Color.white.opacity(0.10), in: Capsule())
      }
      .buttonStyle(OutputPressedButtonStyle())
      .disabled(!panel.canChange)
      .fixedSize()
      if let onDismiss {
        Button(action: onDismiss) {
          Image(systemName: "xmark")
            .outputGlyph(inkSize: 11.5, weight: .semibold)
            .foregroundStyle(.white)
            .frame(width: 32, height: 32)
            .background(Color.white.opacity(0.08), in: Circle())
        }
        .buttonStyle(OutputPressedButtonStyle())
        .accessibilityLabel(strings.get("close"))
      }
    }
    Rectangle()
      .fill(dividerColor)
      .frame(height: 0.5)
    if panel.showsVolume {
      VolumeRowView(panel: panel, strings: strings, controller: controller)
    }
    if panel.canHandOff {
      SheetRow(
        icon: panel.videoOut ? "tv" : "hifispeaker", title: strings.playOn(panel.target.name), caption: nil,
        action: { controller.handOff() }
      )
    }
    if panel.canStop {
      SheetRow(
        icon: "appletvremote.gen4.fill", title: strings.get("remote"), caption: panel.receiverTitle,
        action: { controller.remote() }
      )
    }
    SheetRow(
      icon: panel.canStop ? "stop.circle" : "xmark",
      title: strings.get(panel.canStop ? "stopPlayback" : "disconnect"),
      caption: nil,
      action: { controller.stop() }
    )
  }
}

private struct VolumeRowView: View {
  let panel: ConnectedPanel
  let strings: OutputPickerStrings
  let controller: OutputSheetController
  @State private var dragged: Double?

  var body: some View {
    let level = panel.volume ?? 0
    HStack(spacing: 12) {
      Button {
        controller.toggleMute()
      } label: {
        Image(systemName: panel.muted ? "speaker.slash.fill" : "speaker.wave.2.fill")
          .outputGlyph(inkSize: 16, weight: .medium)
          .frame(width: 28, height: 28)
      }
      .disabled(!panel.canMute)
      .accessibilityLabel(strings.get(panel.muted ? "unmute" : "mute"))
      OutputVolumeSlider(
        value: level,
        enabled: panel.canSetVolume,
        accent: accent,
        label: strings.get("volume"),
        onDrag: { value in
          dragged = value
          controller.dragVolume(value)
        },
        onRelease: {
          if let value = dragged {
            controller.releaseVolume(value)
            dragged = nil
          }
        }
      )
      .frame(height: 24)
      // Wide enough for "100" at the default size, so the slider holds still while it moves.
      Text("\(Int((level * 100).rounded()))")
        .font(.subheadline.monospacedDigit())
        .frame(minWidth: 36, alignment: .trailing)
    }
    .padding(.horizontal, 12)
    .padding(.vertical, 6)
    .background(RoundedRectangle(cornerRadius: 12).fill(Color.white.opacity(0.06)))
  }
}

private struct SheetRow<Trailing: View>: View {
  let icon: String
  let title: String
  let caption: String?
  var captionStyle = captionColor
  var selected = false
  var action: (() -> Void)?
  @ViewBuilder var trailing: () -> Trailing
  @Environment(\.dynamicTypeSize) private var typeSize

  var body: some View {
    if let action {
      Button(action: action) { content }
        .buttonStyle(OutputPressedButtonStyle())
    } else {
      content
    }
  }

  private var content: some View {
    let layout = rowLayout(typeSize, spacing: 12)
    return layout {
      Image(systemName: icon)
        .outputGlyph(inkSize: 17.5, weight: .medium)
        .frame(width: 36, height: 36)
        .background(Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
      VStack(alignment: .leading, spacing: 2) {
        Text(title)
          .font(.system(size: 14, weight: .semibold))
          .lineLimit(nameLines(typeSize))
        if let caption {
          Text(caption)
            .font(.system(size: 12))
            .foregroundStyle(captionStyle)
            .lineLimit(nameLines(typeSize))
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      HStack(spacing: 8) { trailing() }
        .fixedSize()
    }
    .padding(.horizontal, 12)
    .padding(.vertical, 11)
    .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(selected ? selectedRowColor : rowColor))
    .overlay(
      RoundedRectangle(cornerRadius: 12, style: .continuous)
        .stroke(selected ? selectedRowBorder : Color.clear, lineWidth: 0.5)
    )
    .contentShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
  }
}

private struct OutputPressedButtonStyle: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label.opacity(configuration.isPressed ? 0.72 : 1)
  }
}

private struct CancelAction: ViewModifier {
  let label: String?
  let cancel: () -> Void

  @ViewBuilder
  func body(content: Content) -> some View {
    if let label {
      content.accessibilityAction(named: Text(label), cancel)
    } else {
      content
    }
  }
}

extension SheetRow where Trailing == EmptyView {
  init(
    icon: String, title: String, caption: String?, captionStyle: Color = captionColor, selected: Bool = false,
    action: (() -> Void)? = nil
  ) {
    self.init(
      icon: icon, title: title, caption: caption, captionStyle: captionStyle, selected: selected, action: action,
      trailing: { EmptyView() }
    )
  }
}

/// The system AirPlay picker, over the AirPlay row: its own button answers the tap and lists the routes.
private struct AirPlayPickerButton: UIViewRepresentable {
  func makeUIView(context: Context) -> AVRoutePickerView {
    let picker = AVRoutePickerView()
    // Invisible: the row draws the icon and the texts.
    picker.tintColor = .clear
    picker.activeTintColor = .clear
    picker.prioritizesVideoDevices = true
    return picker
  }

  func updateUIView(_ uiView: AVRoutePickerView, context: Context) {}
}

private extension Image {
  func outputGlyph(inkSize: CGFloat, weight: Font.Weight = .semibold) -> some View {
    resizable()
      .scaledToFit()
      .font(.body.weight(weight))
      .frame(width: inkSize, height: inkSize)
  }
}

private struct OutputVolumeSlider: View {
  let value: Double
  let enabled: Bool
  let accent: Color
  let label: String
  let onDrag: (Double) -> Void
  let onRelease: () -> Void

  private let trackHeight: CGFloat = 4
  private let thumbSize: CGFloat = 16

  var body: some View {
    GeometryReader { geometry in
      let width = geometry.size.width
      let radius = thumbSize / 2
      let usableWidth = max(1, width - thumbSize)
      let fraction = min(1, max(0, value))
      let thumbCenterX = radius + CGFloat(fraction) * usableWidth

      ZStack(alignment: .leading) {
        Capsule()
          .fill(Color.white.opacity(0.22))
          .frame(width: usableWidth, height: trackHeight)
          .offset(x: radius)

        Capsule()
          .fill(accent)
          .frame(width: max(0, thumbCenterX - radius), height: trackHeight)
          .offset(x: radius)

        Circle()
          .fill(Color.white)
          .frame(width: thumbSize, height: thumbSize)
          .offset(x: thumbCenterX - radius)
      }
      .frame(width: width, height: geometry.size.height, alignment: .leading)
      .opacity(enabled ? 1 : 0.45)
      .contentShape(Rectangle())
      .gesture(
        DragGesture(minimumDistance: 0)
          .onChanged { gesture in
            guard enabled else { return }
            let next = min(1, max(0, Double((gesture.location.x - radius) / usableWidth)))
            onDrag(next)
          }
          .onEnded { _ in
            guard enabled else { return }
            onRelease()
          }
      )
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(label)
    .accessibilityValue("\(Int((min(1, max(0, value)) * 100).rounded()))%")
    .accessibilityAdjustableAction { direction in
      guard enabled else { return }
      let delta = direction == .increment ? 0.1 : -0.1
      let next = min(1, max(0, value + delta))
      onDrag(next)
      onRelease()
    }
  }
}
#endif
