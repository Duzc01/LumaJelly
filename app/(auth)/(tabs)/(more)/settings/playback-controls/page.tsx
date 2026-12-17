import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, View } from "react-native";
import { ListGroup } from "@/components/list/ListGroup";
import { ListItem } from "@/components/list/ListItem";
import { GestureControls } from "@/components/settings/GestureControls";
import { MediaProvider } from "@/components/settings/MediaContext";
import { MediaToggles } from "@/components/settings/MediaToggles";
import { MpvBufferSettings } from "@/components/settings/MpvBufferSettings";
import { MpvVoSettings } from "@/components/settings/MpvVoSettings";
import { PlaybackControlsSettings } from "@/components/settings/PlaybackControlsSettings";
import { QualitySettings } from "@/components/settings/QualitySettings";
import { RemotePlaybackQualitySettings } from "@/components/settings/RemotePlaybackQualitySettings";
import { VideoPlayerSelector } from "@/components/settings/VideoPlayerSelector";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/constants/BottomNav";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { useAndroidHeaderPadding } from "@/hooks/useTransparentHeaderPadding";

export default function PlaybackControlsPage() {
  const insets = useSafeAreaInsets();
  const androidHeaderPadding = useAndroidHeaderPadding(10);
  const { t } = useTranslation();
  const [showAdvanced, setShowAdvanced] = useState(false);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior='automatic'
      contentContainerStyle={{
        paddingLeft: insets.left,
        paddingRight: insets.right,
        paddingBottom: insets.bottom + FLOATING_TAB_BAR_CLEARANCE,
      }}
    >
      <View
        className='p-4 flex flex-col'
        style={{ paddingTop: androidHeaderPadding }}
      >
        <View>
          <QualitySettings />
          <VideoPlayerSelector className='mb-4' />
          <MediaProvider>
            <MediaToggles className='mb-4' />
            <GestureControls className='mb-4' />
            <PlaybackControlsSettings />
            <ListGroup className='mb-4'>
              <ListItem
                title={t("seerr.advanced", { defaultValue: "Advanced" })}
                onPress={() => setShowAdvanced((prev) => !prev)}
              >
                <Ionicons
                  name={showAdvanced ? "chevron-up" : "chevron-down"}
                  size={18}
                  color='#8E8D91'
                />
              </ListItem>
            </ListGroup>
            {showAdvanced && (
              <>
                <RemotePlaybackQualitySettings />
                <MpvBufferSettings />
                <MpvVoSettings />
              </>
            )}
          </MediaProvider>
        </View>
      </View>
    </ScrollView>
  );
}
