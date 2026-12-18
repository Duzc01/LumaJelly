import { ScrollView, View } from "react-native";
import { MediaProvider } from "@/components/settings/MediaContext";
import { SubtitleToggles } from "@/components/settings/SubtitleToggles";
import { useDismissKeyboardOnLeave } from "@/hooks/useDismissKeyboardOnLeave";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { useAndroidHeaderPadding } from "@/hooks/useTransparentHeaderPadding";

export default function AudioSubtitlesPage() {
  useDismissKeyboardOnLeave();
  const insets = useSafeAreaInsets();
  const androidHeaderPadding = useAndroidHeaderPadding(10);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior='automatic'
      contentContainerStyle={{
        paddingLeft: insets.left,
        paddingRight: insets.right,
        paddingBottom: insets.bottom + 24,
      }}
    >
      <View
        className='p-4 flex flex-col'
        style={{ paddingTop: androidHeaderPadding }}
      >
        <MediaProvider>
          <SubtitleToggles className='mb-4' />
        </MediaProvider>
      </View>
    </ScrollView>
  );
}
