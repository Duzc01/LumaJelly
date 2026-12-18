import { Ionicons } from "@expo/vector-icons";
import type React from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Text } from "@/components/common/Text";
import { HillsTheme } from "@/constants/Colors";
import type { DlnaCastController } from "@/hooks/useDlnaCast";
import type { DlnaDevice, DlnaTransportState } from "@/modules/dlna-cast";
import { formatDlnaTime } from "@/utils/dlna/dlnaMedia";

interface DlnaCastSheetProps {
  controller: DlnaCastController;
  title: string;
}

const statusLabelKey = (state: DlnaTransportState | undefined): string => {
  switch (state) {
    case "PLAYING":
      return "dlna.state_playing";
    case "PAUSED_PLAYBACK":
      return "dlna.state_paused";
    case "TRANSITIONING":
      return "dlna.state_buffering";
    case "STOPPED":
    case "NO_MEDIA_PRESENT":
      return "dlna.state_stopped";
    default:
      return "dlna.state_connected";
  }
};

const deviceSubtitle = (device: DlnaDevice): string | null => {
  const parts = [device.manufacturer, device.modelName].filter(
    (part): part is string => Boolean(part?.trim()),
  );
  if (parts.length > 0) return parts.join(" · ");
  return device.host ?? null;
};

export const DlnaCastSheet: React.FC<DlnaCastSheetProps> = ({
  controller,
  title,
}) => {
  const { t } = useTranslation();
  const {
    sheetOpen,
    closeSheet,
    devices,
    discovering,
    refreshDiscovery,
    activeDevice,
    castingDeviceId,
    status,
    error,
    castToDevice,
    togglePlayPause,
    seekBy,
    adjustVolume,
    toggleMute,
    stopAndDisconnect,
    showDeviceList,
    showingList,
  } = controller;

  if (Platform.isTV) return null;

  const showRemote = Boolean(activeDevice) && !showingList;
  const isPlaying = status?.transportState === "PLAYING";
  const positionSec = status?.positionSec ?? 0;
  const durationSec = status?.durationSec ?? 0;
  const progressRatio =
    durationSec > 0 ? Math.max(0, Math.min(1, positionSec / durationSec)) : 0;

  return (
    <Modal
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      visible={sheetOpen}
      animationType='fade'
      onRequestClose={closeSheet}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={closeSheet}
          accessibilityLabel={t("common.close")}
        />
        <View style={styles.card} testID='dlna-cast-sheet'>
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <Ionicons
                name='tv-outline'
                size={19}
                color={HillsTheme.textPrimary}
              />
              <Text style={styles.headerTitle} numberOfLines={1}>
                {showRemote && activeDevice
                  ? activeDevice.name
                  : t("dlna.title")}
              </Text>
            </View>
            <View style={styles.headerActions}>
              {showRemote ? (
                <Pressable
                  onPress={showDeviceList}
                  style={({ pressed }) => [
                    styles.headerChip,
                    pressed && styles.pressed,
                  ]}
                  testID='dlna-switch-device'
                >
                  <Text style={styles.headerChipText}>
                    {t("dlna.switch_device")}
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={refreshDiscovery}
                  style={({ pressed }) => [
                    styles.iconButton,
                    pressed && styles.pressed,
                  ]}
                  accessibilityLabel={t("dlna.refresh")}
                  testID='dlna-refresh-button'
                >
                  {discovering ? (
                    <ActivityIndicator size='small' color='#FFFFFF' />
                  ) : (
                    <Ionicons name='refresh' size={18} color='#FFFFFF' />
                  )}
                </Pressable>
              )}
              <Pressable
                onPress={closeSheet}
                style={({ pressed }) => [
                  styles.iconButton,
                  pressed && styles.pressed,
                ]}
                accessibilityLabel={t("common.close")}
                testID='dlna-close-button'
              >
                <Ionicons name='close' size={20} color='#FFFFFF' />
              </Pressable>
            </View>
          </View>

          {error && (
            <View style={styles.errorBanner} testID='dlna-error-banner'>
              <Ionicons name='alert-circle-outline' size={16} color='#FF8A80' />
              <Text style={styles.errorText} numberOfLines={2}>
                {error}
              </Text>
            </View>
          )}

          {showRemote && activeDevice ? (
            <View style={styles.remoteBody} testID='dlna-remote-panel'>
              <View style={styles.nowPlayingRow}>
                <Text style={styles.mediaTitle} numberOfLines={1}>
                  {title || activeDevice.name}
                </Text>
                <View style={styles.statePill}>
                  <Text style={styles.statePillText}>
                    {t(statusLabelKey(status?.transportState))}
                  </Text>
                </View>
              </View>

              <View style={styles.progressSection}>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${Math.round(progressRatio * 100)}%` },
                    ]}
                  />
                </View>
                <View style={styles.timeRow}>
                  <Text style={styles.timeText}>
                    {formatDlnaTime(positionSec)}
                  </Text>
                  <Text style={styles.timeText}>
                    {durationSec > 0 ? formatDlnaTime(durationSec) : "--:--"}
                  </Text>
                </View>
              </View>

              <View style={styles.transportRow}>
                <Pressable
                  onPress={() => void seekBy(-15)}
                  style={({ pressed }) => [
                    styles.secondaryTransportBtn,
                    pressed && styles.pressed,
                  ]}
                  accessibilityLabel='-15s'
                  testID='dlna-seek-back'
                >
                  <Ionicons name='play-back' size={18} color='#FFFFFF' />
                  <Text style={styles.seekBadge}>15</Text>
                </Pressable>
                <Pressable
                  onPress={() => void togglePlayPause()}
                  style={({ pressed }) => [
                    styles.primaryTransportBtn,
                    pressed && styles.pressed,
                  ]}
                  accessibilityLabel={
                    isPlaying ? t("syncplay.pause") : t("syncplay.play")
                  }
                  testID='dlna-play-pause'
                >
                  <Ionicons
                    name={isPlaying ? "pause" : "play"}
                    size={24}
                    color='#101114'
                  />
                </Pressable>
                <Pressable
                  onPress={() => void seekBy(15)}
                  style={({ pressed }) => [
                    styles.secondaryTransportBtn,
                    pressed && styles.pressed,
                  ]}
                  accessibilityLabel='+15s'
                  testID='dlna-seek-forward'
                >
                  <Ionicons name='play-forward' size={18} color='#FFFFFF' />
                  <Text style={styles.seekBadge}>15</Text>
                </Pressable>
              </View>

              {activeDevice.renderingControlUrl && (
                <View style={styles.volumeRow}>
                  <Pressable
                    onPress={() => void adjustVolume(-10)}
                    style={({ pressed }) => [
                      styles.volumeBtn,
                      pressed && styles.pressed,
                    ]}
                    testID='dlna-volume-down'
                  >
                    <Ionicons name='volume-low' size={18} color='#FFFFFF' />
                  </Pressable>
                  <Pressable
                    onPress={() => void toggleMute()}
                    style={({ pressed }) => [
                      styles.volumeStatus,
                      pressed && styles.pressed,
                    ]}
                    testID='dlna-mute-toggle'
                  >
                    <Ionicons
                      name={
                        status?.muted ? "volume-mute" : "volume-medium-outline"
                      }
                      size={16}
                      color={status?.muted ? "#FF8A80" : "#FFFFFF"}
                    />
                    <Text style={styles.volumeText}>
                      {status?.muted
                        ? t("cast.output.mute")
                        : status?.volume != null
                          ? `${status.volume}%`
                          : t("cast.output.volume")}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void adjustVolume(10)}
                    style={({ pressed }) => [
                      styles.volumeBtn,
                      pressed && styles.pressed,
                    ]}
                    testID='dlna-volume-up'
                  >
                    <Ionicons name='volume-high' size={18} color='#FFFFFF' />
                  </Pressable>
                </View>
              )}

              <Pressable
                onPress={() => void stopAndDisconnect()}
                style={({ pressed }) => [
                  styles.stopButton,
                  pressed && styles.pressed,
                ]}
                testID='dlna-stop-button'
              >
                <Ionicons
                  name='stop-circle-outline'
                  size={18}
                  color='#FF8A80'
                />
                <Text style={styles.stopButtonText}>
                  {t("dlna.stop_casting")}
                </Text>
              </Pressable>
            </View>
          ) : (
            <ScrollView
              style={styles.listScroll}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
            >
              {devices.length === 0 ? (
                <View style={styles.emptyState} testID='dlna-empty-state'>
                  {discovering ? (
                    <ActivityIndicator size='small' color='#FFFFFF' />
                  ) : (
                    <Ionicons
                      name='wifi-outline'
                      size={26}
                      color='rgba(255,255,255,0.45)'
                    />
                  )}
                  <Text style={styles.emptyTitle}>
                    {discovering ? t("dlna.searching") : t("dlna.no_devices")}
                  </Text>
                  <Text style={styles.emptyHint}>
                    {t("dlna.same_wifi_hint")}
                  </Text>
                </View>
              ) : (
                devices.map((device) => {
                  const isCastingThis = castingDeviceId === device.id;
                  const isActive = activeDevice?.id === device.id;
                  const subtitle = deviceSubtitle(device);
                  return (
                    <Pressable
                      key={device.id}
                      disabled={Boolean(castingDeviceId)}
                      onPress={() => void castToDevice(device).catch(() => {})}
                      style={({ pressed }) => [
                        styles.deviceRow,
                        isActive && styles.deviceRowActive,
                        pressed && styles.pressed,
                      ]}
                      testID={`dlna-device-${device.id}`}
                    >
                      <View style={styles.deviceIconBox}>
                        <Ionicons
                          name={isActive ? "tv" : "tv-outline"}
                          size={19}
                          color='#FFFFFF'
                        />
                      </View>
                      <View style={styles.deviceMeta}>
                        <Text style={styles.deviceName} numberOfLines={1}>
                          {device.name}
                        </Text>
                        {subtitle && (
                          <Text style={styles.deviceSubtitle} numberOfLines={1}>
                            {subtitle}
                          </Text>
                        )}
                      </View>
                      {isCastingThis ? (
                        <ActivityIndicator size='small' color='#FFFFFF' />
                      ) : isActive ? (
                        <Ionicons
                          name='checkmark-circle'
                          size={20}
                          color='#FFFFFF'
                        />
                      ) : (
                        <Ionicons
                          name='chevron-forward'
                          size={16}
                          color='rgba(255,255,255,0.4)'
                        />
                      )}
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(4, 6, 10, 0.62)",
    paddingHorizontal: 20,
    paddingVertical: 20,
  },
  card: {
    width: "100%",
    maxWidth: 420,
    maxHeight: "86%",
    borderRadius: 18,
    backgroundColor: "#141519",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.14)",
    overflow: "hidden",
    elevation: 18,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.1)",
  },
  headerTitleRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginRight: 10,
  },
  headerTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  headerChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.1)",
  },
  headerChipText: {
    fontSize: 12,
    fontWeight: "500",
    color: "#FFFFFF",
  },
  iconButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 14,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "rgba(255,105,97,0.14)",
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: "#FFB4AB",
  },
  listScroll: {
    maxHeight: 300,
  },
  listContent: {
    padding: 12,
    gap: 8,
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 28,
    paddingHorizontal: 16,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  emptyHint: {
    fontSize: 12,
    color: "rgba(255,255,255,0.58)",
    textAlign: "center",
  },
  deviceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  deviceRowActive: {
    backgroundColor: "rgba(255,255,255,0.13)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.28)",
  },
  deviceIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  deviceMeta: {
    flex: 1,
    gap: 2,
  },
  deviceName: {
    fontSize: 14,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  deviceSubtitle: {
    fontSize: 12,
    color: "rgba(255,255,255,0.58)",
  },
  remoteBody: {
    padding: 16,
    gap: 16,
  },
  nowPlayingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  mediaTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  statePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  statePillText: {
    fontSize: 11,
    fontWeight: "500",
    color: "#FFFFFF",
  },
  progressSection: {
    gap: 6,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.18)",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 2,
  },
  timeRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  timeText: {
    fontSize: 11,
    color: "rgba(255,255,255,0.62)",
    fontVariant: ["tabular-nums"],
  },
  transportRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 24,
  },
  primaryTransportBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryTransportBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  seekBadge: {
    fontSize: 9,
    fontWeight: "600",
    color: "rgba(255,255,255,0.8)",
    marginTop: -2,
  },
  volumeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  volumeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  volumeStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  volumeText: {
    fontSize: 13,
    color: "#FFFFFF",
    fontVariant: ["tabular-nums"],
  },
  stopButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: "rgba(255,105,97,0.14)",
  },
  stopButtonText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#FF8A80",
  },
  pressed: {
    opacity: 0.72,
  },
});
