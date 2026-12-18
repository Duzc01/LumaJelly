#if os(iOS)
import SwiftUI

// The chrome's menus, apart from the bar that shows them: the local top bar and the remote screen's rows open
// the same ones. Each takes its button's label; the menu reads the capabilities as it did in the bar. Twin: PlayerMenus.kt.

/// Playback speed presets.
struct SpeedMenu<MenuLabel: View>: View {
	@ObservedObject var viewModel: PlayerViewModel
	var placement: PlayerPopoverPlacement = .bottomEnd
	@ViewBuilder let label: () -> MenuLabel

	var body: some View {
		HillsPopoverMenu(
			viewModel: viewModel,
			title: viewModel.str("speed", "Speed"),
			placement: placement,
			size: .standard,
			accessibilityLabel: viewModel.str("speed", "Speed"),
			items: {
				[3.0, 2.0, 1.5, 1.25, 1.0, 0.75, 0.5].map { option in
					PlayerPopoverItem.action(
						id: "speed-\(option)",
						label: speedLabel(option),
						selected: abs(viewModel.speed - option) < 0.001
					) {
						viewModel.setSpeed(option)
					}
				}
			},
			label: label
		)
	}
}

/// Audio track picker plus nested sync-offset (mpv audio-delay), volume
/// boost, and dialogue boost entries.
struct AudioMenu<MenuLabel: View>: View {
	@ObservedObject var viewModel: PlayerViewModel
	var placement: PlayerPopoverPlacement = .topEnd
	@ViewBuilder let label: () -> MenuLabel

	var body: some View {
		HillsPopoverMenu(
			viewModel: viewModel,
			title: viewModel.str("audio", "Audio"),
			placement: placement,
			size: .standard,
			accessibilityLabel: viewModel.str("audio", "Audio"),
			items: { audioItems },
			label: label
		)
	}

	private var audioItems: [PlayerPopoverItem] {
		var items: [PlayerPopoverItem] = viewModel.audioMenu.enumerated().map { index, item in
			PlayerPopoverItem.action(
				id: "audio-\(index)",
				label: item.label,
				subtitle: TrackRowText.detailLine(item.detail),
				selected: item.selected
			) {
				viewModel.selectAudio(item)
			}
		}
		guard viewModel.capabilities.decoderSettings else { return items }

		if !items.isEmpty {
			items.append(.divider(id: "audio-tools-divider"))
		}
		items.append(
			.submenu(
				id: "audio-sync",
				label: viewModel.str("audioSync", "Audio sync"),
				value: syncOffsetLabel(viewModel.audioDelay),
				icon: "clock.arrow.2.circlepath",
				items: syncOffsetItems(current: viewModel.audioDelay) { viewModel.setAudioDelay($0) }
			)
		)
		items.append(
			.submenu(
				id: "volume-boost",
				label: viewModel.str("volumeBoost", "Volume boost"),
				value: boostLabel(viewModel.volumeBoostPercent),
				icon: "speaker.wave.3",
				items: PlayerViewModel.volumeBoostPresets.map { percent in
					PlayerPopoverItem.action(
						id: "volume-boost-\(percent)",
						label: boostLabel(percent),
						selected: viewModel.volumeBoostPercent == percent
					) {
						viewModel.setVolumeBoost(percent)
					}
				}
			)
		)
		items.append(
			.action(
				id: "dialogue-boost",
				label: viewModel.str("dialogueBoost", "Dialogue boost"),
				icon: "bubble.left.and.bubble.right",
				selected: viewModel.dialogueBoostEnabled
			) {
				viewModel.toggleDialogueBoost()
			}
		)
		items.append(
			.action(
				id: "mono-audio",
				label: viewModel.str("monoAudio", "Mono audio"),
				icon: "ear",
				selected: viewModel.monoAudioEnabled
			) {
				viewModel.toggleMonoAudio()
			}
		)
		return items
	}

	private func boostLabel(_ percent: Int) -> String {
		percent == 100 ? viewModel.str("off", "Off") : "\(percent)%"
	}
}

/// Subtitle track picker plus the shared subtitle-size control.
struct SubtitleMenu<MenuLabel: View>: View {
	@ObservedObject var viewModel: PlayerViewModel
	var placement: PlayerPopoverPlacement = .topEnd
	@ViewBuilder let label: () -> MenuLabel

	var body: some View {
		HillsPopoverMenu(
			viewModel: viewModel,
			title: viewModel.str("subtitles", "Subtitles"),
			placement: placement,
			size: .standard,
			accessibilityLabel: viewModel.str("subtitles", "Subtitles"),
			items: { subtitleItems },
			label: label
		)
	}

	private var subtitleItems: [PlayerPopoverItem] {
		var items: [PlayerPopoverItem] = viewModel.subtitleMenu.enumerated().map { index, item in
			PlayerPopoverItem.action(
				id: "subtitle-\(index)",
				label: item.label,
				subtitle: TrackRowText.detailLine(item.detail),
				selected: item.selected
			) {
				viewModel.selectSubtitle(item)
			}
		}
		let hasTools = viewModel.capabilities.decoderSettings || viewModel.subtitleSearchEnabled
		if !items.isEmpty && hasTools {
			items.append(.divider(id: "subtitle-tools-divider"))
		}
		if viewModel.capabilities.decoderSettings {
			items.append(
				.action(
					id: "subtitle-size",
					label: viewModel.str("subtitleSize", "Subtitle size"),
					value: String(format: "%.1f×", viewModel.subtitleScale),
					icon: "textformat.size",
					disabled: viewModel.subtitleScaleLocked
				) {
					viewModel.showSubtitleScaleControl = true
					viewModel.scheduleAutoHide()
				}
			)
			items.append(
				.submenu(
					id: "subtitle-sync",
					label: viewModel.str("subtitleSync", "Subtitle sync"),
					value: syncOffsetLabel(viewModel.subtitleDelay),
					icon: "clock.arrow.2.circlepath",
					items: syncOffsetItems(current: viewModel.subtitleDelay) { viewModel.setSubtitleDelay($0) }
				)
			)
		}
		if viewModel.subtitleSearchEnabled {
			items.append(
				.action(
					id: "subtitle-search",
					label: viewModel.str("searchSubtitles", "Search subtitles"),
					icon: "magnifyingglass"
				) {
					viewModel.openSubtitleSearch()
				}
			)
		}
		return items
	}
}

/// Secondary player actions not exposed as standalone pills on the local chrome.
/// RemoteMoreButton sets `includeBarDuplicates = true` so Quality/Chapters stay accessible on the remote screen.
struct MoreMenu<MenuLabel: View>: View {
	@ObservedObject var viewModel: PlayerViewModel
	var compact = false
	var foldsPictureInPicture = false
	var includeBarDuplicates = false
	var castAnchor: CGRect? = nil
	@ViewBuilder let label: () -> MenuLabel

	var body: some View {
		HillsPopoverMenu(
			viewModel: viewModel,
			title: viewModel.str("playbackOptions", "Playback options"),
			placement: .bottomEnd,
			size: .standard,
			accessibilityLabel: viewModel.str("more", "More"),
			items: { self.items },
			label: label
		)
	}

	private var items: [PlayerPopoverItem] {
		var result: [PlayerPopoverItem] = []

		if includeBarDuplicates && !viewModel.qualityMenu.isEmpty {
			result.append(
				.submenu(
					id: "quality",
					label: viewModel.str("quality", "Quality"),
					value: viewModel.qualityMenu.first(where: { $0.selected })?.label,
					icon: "slider.horizontal.3",
					items: viewModel.qualityMenu.enumerated().map { index, item in
						PlayerPopoverItem.action(
							id: "quality-\(index)",
							label: item.label,
							selected: item.selected,
							disabled: item.selected
						) {
							viewModel.selectQuality(item)
						}
					}
				)
			)
		}

		if includeBarDuplicates && !viewModel.chapters.isEmpty {
			let activeIndex = viewModel.chapters.lastIndex { viewModel.displayPosition >= $0.startSec }
			result.append(
				.submenu(
					id: "chapters",
					label: viewModel.str("chapters", "Chapters"),
					value: "\(viewModel.chapters.count)",
					icon: "bookmark",
					items: viewModel.chapters.enumerated().map { index, chapter in
						PlayerPopoverItem.action(
							id: "chapter-\(index)",
							label: chapter.name ?? "\(index + 1)",
							value: formatTime(chapter.startSec),
							selected: index == activeIndex
						) {
							viewModel.seek(to: chapter.startSec)
						}
					}
				)
			)
		}

		if !viewModel.isSyncPlayActive && viewModel.capabilities.sleepTimer {
			result.append(
				.submenu(
					id: "sleep-timer",
					label: viewModel.str("sleepTimer", "Sleep timer"),
					value: viewModel.sleepTimerMinutes.map { "\($0) min" },
					icon: viewModel.sleepTimerMinutes == nil ? "moon.zzz" : "moon.zzz.fill",
					items: sleepTimerItems
				)
			)
		}

		if !includeBarDuplicates && !viewModel.isLive {
			if !result.isEmpty { result.append(.divider(id: "skip-intro-outro-divider")) }
			let badge: String? = viewModel.hasActiveManualSkip
				? (viewModel.skipIntroOutro.skipMode == "auto"
					? viewModel.str("skipStatusAuto", "Auto")
					: viewModel.str("skipStatusOn", "On"))
				: nil
			result.append(
				.action(
					id: "skip-intro-outro",
					label: viewModel.str("skipIntroOutro", "Skip Intro/Outro"),
					value: badge,
					icon: "forward.end.fill"
				) {
					viewModel.controlsVisible = false
					viewModel.showSkipIntroOutro = true
				}
			)
		}

		let hasCast = viewModel.capabilities.cast && !viewModel.isSyncPlayActive
			&& (castAnchor != nil || !includeBarDuplicates)
		let hasQueue = viewModel.isSyncPlayActive
		if (hasCast || hasQueue) && !result.isEmpty {
			result.append(.divider(id: "cast-queue-divider"))
		}

		if hasCast {
			let castLabel = viewModel.outputPickerStrings["title"].flatMap { $0.isEmpty ? nil : $0 }
				?? viewModel.castButtonLabel
			let castValue: String? = {
				switch viewModel.castPhase {
				case .connected: return viewModel.castDeviceName ?? viewModel.str("castConnected", "Connected")
				case .connecting: return viewModel.str("castConnecting", "Connecting")
				default: return nil
				}
			}()
			result.append(
				.action(
					id: "cast",
					label: castLabel,
					value: castValue,
					icon: viewModel.castPhase == .connected ? "tv.fill" : "tv",
					selected: viewModel.castPhase == .connected
				) {
					// Local player centers the output picker (matching JS useDirectPlayerCast);
					// remote screen keeps its anchored popover.
					viewModel.openOutputSheet(anchor: includeBarDuplicates ? castAnchor : nil)
				}
			)
		}

		if hasQueue {
			result.append(
				.action(
					id: "syncplay-queue",
					label: viewModel.syncStr("queue", "Queue"),
					icon: "person.2.fill"
				) {
					viewModel.openSyncPlayQueue()
				}
			)
		}

		if viewModel.capabilities.pictureInPicture {
			if !result.isEmpty { result.append(.divider(id: "display-divider")) }
			result.append(
				.action(
					id: "pip",
					label: viewModel.str("pictureInPicture", "Picture in picture"),
					icon: viewModel.isPipActive ? "pip.exit" : "pip.enter"
				) {
					viewModel.togglePictureInPicture()
				}
			)
		}

		if viewModel.capabilities.technicalInfo {
			if !result.isEmpty { result.append(.divider(id: "info-divider")) }
			let technicalLabel = viewModel.showTechnicalInfo
				? viewModel.str("hideTechnicalInfo", "Hide technical info")
				: viewModel.str("technicalInfo", "Technical info")
			result.append(
				.action(
					id: "technical-info",
					label: technicalLabel,
					icon: "info.circle",
					selected: viewModel.showTechnicalInfo
				) {
					viewModel.showTechnicalInfo.toggle()
					viewModel.scheduleAutoHide()
				}
			)
		}

		return result
	}

	private var sleepTimerItems: [PlayerPopoverItem] {
		var items: [PlayerPopoverItem] = []
		if viewModel.sleepTimerMinutes != nil {
			items.append(
				.action(
					id: "sleep-timer-off",
					label: viewModel.str("sleepTimerOff", "Turn off")
				) {
					viewModel.cancelSleepTimer()
				}
			)
			items.append(.divider(id: "sleep-timer-off-divider"))
		}
		for minutes in PlayerViewModel.sleepTimerPresetMinutes {
			items.append(
				.action(
					id: "sleep-timer-\(minutes)",
					label: sleepTimerLabel(minutes),
					selected: viewModel.sleepTimerMinutes == minutes
				) {
					viewModel.setSleepTimer(minutes: minutes)
				}
			)
		}
		return items
	}

	private func sleepTimerLabel(_ minutes: Int) -> String {
		"\(minutes) min"
	}
}

/// The quality choices.
struct QualityMenu<MenuLabel: View>: View {
	@ObservedObject var viewModel: PlayerViewModel
	@ViewBuilder let label: () -> MenuLabel

	var body: some View {
		HillsPopoverMenu(
			viewModel: viewModel,
			title: viewModel.str("quality", "Quality"),
			placement: .bottomEnd,
			size: .standard,
			accessibilityLabel: viewModel.str("quality", "Quality"),
			items: {
				viewModel.qualityMenu.enumerated().map { index, item in
					PlayerPopoverItem.action(
						id: "quality-\(index)",
						label: item.label,
						selected: item.selected,
						disabled: item.selected
					) {
						viewModel.selectQuality(item)
					}
				}
			},
			label: label
		)
	}
}

/// The chapters, each seeking to its start.
struct ChaptersMenu<MenuLabel: View>: View {
	@ObservedObject var viewModel: PlayerViewModel
	var placement: PlayerPopoverPlacement = .topEnd
	@ViewBuilder let label: () -> MenuLabel

	var body: some View {
		HillsPopoverMenu(
			viewModel: viewModel,
			title: viewModel.str("chapters", "Chapters"),
			placement: placement,
			size: .standard,
			accessibilityLabel: viewModel.str("chapters", "Chapters"),
			items: {
				let activeIndex = viewModel.chapters.lastIndex { viewModel.displayPosition >= $0.startSec }
				return viewModel.chapters.enumerated().map { index, chapter in
					PlayerPopoverItem.action(
						id: "chapter-\(index)",
						label: chapter.name ?? "\(index + 1)",
						value: formatTime(chapter.startSec),
						selected: index == activeIndex
					) {
						viewModel.seek(to: chapter.startSec)
					}
				}
			},
			label: label
		)
	}
}

// MARK: - Entries shared by several menus

private func speedLabel(_ speed: Double) -> String {
	speed == 1.0 ? "1×" : String(format: "%g×", speed)
}

private func syncOffsetLabel(_ offset: Double) -> String {
	offset == 0 ? "0 s" : String(format: "%+g s", offset)
}

private func syncOffsetItems(
	current: Double,
	onSelect: @escaping (Double) -> Void
) -> [PlayerPopoverItem] {
	PlayerViewModel.syncOffsetPresets.map { offset in
		PlayerPopoverItem.action(
			id: "sync-\(offset)",
			label: syncOffsetLabel(offset),
			selected: abs(current - offset) < 0.001
		) {
			onSelect(offset)
		}
	}
}
#endif
