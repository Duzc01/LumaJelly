#if os(tvOS)
import SwiftUI

enum TVPlayerMenuPage: Hashable {
	case quality, audio, audioSync, volumeBoost, subtitles, subtitleSize, subtitleSync
	case speed, chapters, more, sleepTimer

	var parent: Self? {
		switch self {
		case .audioSync, .volumeBoost: return .audio
		case .subtitleSize, .subtitleSync: return .subtitles
		case .sleepTimer: return .more
		default: return nil
		}
	}
}

@available(tvOS 26.0, *)
struct TVPlayerMenuPanel: View {
	@ObservedObject var viewModel: PlayerViewModel
	let focusCoordinator: TVFocusCoordinator
	@FocusState private var focusedRow: Int?

	private struct Row {
		let label: String
		var selected = false
		var next: TVPlayerMenuPage? = nil
		var restoresControls = true
		var action: () -> Void = {}
	}

	var body: some View {
		if let page = viewModel.tvMenuPage {
			let options = rows(page)
			VStack(alignment: .leading, spacing: 14) {
				Text(title(page))
					.font(.title3.weight(.semibold))
				Divider().overlay(.white.opacity(0.12))
				ScrollView {
					VStack(spacing: 10) {
						ForEach(options.indices, id: \.self) { index in
							let row = options[index]
							Button {
								if let next = row.next {
									viewModel.tvMenuPage = next
								} else {
									viewModel.closeTVMenu(restoringControls: row.restoresControls)
									row.action()
								}
							} label: {
								HStack {
									Text(row.label).frame(maxWidth: .infinity, alignment: .leading)
									if row.selected { Image(systemName: "checkmark") }
									if row.next != nil { Image(systemName: "chevron.right") }
								}
								.font(.callout)
								.padding(.horizontal, 12)
								.padding(.vertical, 6)
							}
							.buttonStyle(.glass)
							.focused($focusedRow, equals: index)
						}
					}
					.padding(8)
				}
				.onChange(of: page, initial: true) {
					focusedRow = options.firstIndex(where: \.selected) ?? 0
				}
			}
			.padding(24)
			.frame(width: 540)
			.containerRelativeFrame(.vertical) { height, _ in height * 0.78 }
			.background(
				Color(red: 22 / 255, green: 27 / 255, blue: 35 / 255).opacity(0.95),
				in: RoundedRectangle(cornerRadius: 24))
			.overlay {
				RoundedRectangle(cornerRadius: 24).strokeBorder(.white.opacity(0.14))
			}
			.padding(.trailing, TVChromeMetrics.insetH)
			.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing)
			.focusSection()
			.tvFocusZone(.menu, coordinator: focusCoordinator, focus: $focusedRow) {
				options.firstIndex(where: \.selected) ?? 0
			}
		}
	}

	private func title(_ page: TVPlayerMenuPage) -> String {
		switch page {
		case .quality: return viewModel.str("quality", "Quality")
		case .audio: return viewModel.str("audio", "Audio")
		case .audioSync: return viewModel.str("audioSync", "Audio sync")
		case .volumeBoost: return viewModel.str("volumeBoost", "Volume boost")
		case .subtitles: return viewModel.str("subtitles", "Subtitles")
		case .subtitleSize: return viewModel.str("subtitleSize", "Subtitle size")
		case .subtitleSync: return viewModel.str("subtitleSync", "Subtitle sync")
		case .speed: return viewModel.str("speed", "Speed")
		case .chapters: return viewModel.str("chapters", "Chapters")
		case .more: return viewModel.str("playback_options", "More")
		case .sleepTimer: return viewModel.str("sleepTimer", "Sleep Timer")
		}
	}

	private func submenu(_ page: TVPlayerMenuPage) -> Row {
		Row(label: title(page), next: page)
	}

	private func tracks(
		_ entries: [TrackMenuItemRecord], select: @escaping (TrackMenuItemRecord) -> Void
	) -> [Row] {
		entries.map { entry in
			Row(label: TrackRowText.oneLine(entry.label, entry.detail), selected: entry.selected) {
				select(entry)
			}
		}
	}

	private func offsetRows(_ current: Double, select: @escaping (Double) -> Void) -> [Row] {
		PlayerViewModel.syncOffsetPresets.map { offset in
			Row(
				label: offset == 0 ? "0 s" : String(format: "%+g s", offset),
				selected: abs(current - offset) < 0.001
			) { select(offset) }
		}
	}

	private func rows(_ page: TVPlayerMenuPage) -> [Row] {
		switch page {
		case .quality:
			return viewModel.qualityMenu.map { entry in
				Row(label: entry.label, selected: entry.selected) { viewModel.selectQuality(entry) }
			}
		case .audio:
			return tracks(viewModel.audioMenu, select: viewModel.selectAudio) + [
				submenu(.audioSync), submenu(.volumeBoost),
				Row(label: viewModel.str("dialogueBoost", "Dialogue boost"), selected: viewModel.dialogueBoostEnabled) {
					viewModel.toggleDialogueBoost()
				},
				Row(label: viewModel.str("monoAudio", "Mono audio"), selected: viewModel.monoAudioEnabled) {
					viewModel.toggleMonoAudio()
				},
			]
		case .audioSync:
			return offsetRows(viewModel.audioDelay, select: viewModel.setAudioDelay)
		case .volumeBoost:
			return PlayerViewModel.volumeBoostPresets.map { percent in
				Row(label: "\(percent)%", selected: viewModel.volumeBoostPercent == percent) {
					viewModel.setVolumeBoost(percent)
				}
			}
		case .subtitles:
			var result = tracks(viewModel.subtitleMenu, select: viewModel.selectSubtitle)
			result += [submenu(.subtitleSize), submenu(.subtitleSync)]
			if viewModel.subtitleSearchEnabled {
				result.append(Row(label: viewModel.str("searchSubtitles", "Search subtitles"), restoresControls: false) {
					viewModel.openSubtitleSearch()
				})
			}
			return result
		case .subtitleSize:
			return PlayerViewModel.subtitleScalePresets.map { preset in
				Row(
					label: "\(Int((preset * 100).rounded()))%",
					selected: abs(viewModel.subtitleScale - preset) < 0.001
				) { viewModel.setSubtitleScale(preset) }
			}
		case .subtitleSync:
			return offsetRows(viewModel.subtitleDelay, select: viewModel.setSubtitleDelay)
		case .speed:
			return [0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0].map { speed in
				Row(label: String(format: "%g×", speed), selected: abs(viewModel.speed - speed) < 0.001) {
					viewModel.setSpeed(speed)
				}
			}
		case .chapters:
			return viewModel.chapters.enumerated().map { index, chapter in
				Row(
					label: "\(chapter.name ?? "\(index + 1)") — \(formatTime(chapter.startSec))",
					selected: index == viewModel.currentChapterIndex
				) { viewModel.seek(to: chapter.startSec) }
			}
		case .more:
			var result: [Row] = []
			if !viewModel.isLive {
				result.append(Row(
					label: viewModel.str("skipIntroOutro", "Skip Intro/Outro"),
					selected: viewModel.hasActiveManualSkip,
					restoresControls: false
				) {
					viewModel.showSkipIntroOutro = true
				})
			}
			if !viewModel.isSyncPlayActive && viewModel.capabilities.sleepTimer {
				result.append(submenu(.sleepTimer))
			}
			result.append(Row(
				label: viewModel.str("technicalInfo", "Technical info"), selected: viewModel.showTechnicalInfo
			) { viewModel.showTechnicalInfo.toggle() })
			return result
		case .sleepTimer:
			return [Row(
				label: viewModel.str("sleepTimerOff", "Turn Off"),
				selected: viewModel.sleepTimerMinutes == nil
			) { viewModel.cancelSleepTimer() }] + PlayerViewModel.sleepTimerPresetMinutes.map { minutes in
				Row(label: "\(minutes) min", selected: viewModel.sleepTimerMinutes == minutes) {
					viewModel.setSleepTimer(minutes: minutes)
				}
			}
		}
	}
}
#endif
