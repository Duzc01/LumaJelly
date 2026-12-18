import { ScrollView, View } from "react-native";
import { SeerrSettings } from "@/components/settings/Seerr";
import { useDismissKeyboardOnLeave } from "@/hooks/useDismissKeyboardOnLeave";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { useAndroidHeaderPadding } from "@/hooks/useTransparentHeaderPadding";

export default function SeerrPluginPage() {
  useDismissKeyboardOnLeave();
  const insets = useSafeAreaInsets();
  const androidHeaderPadding = useAndroidHeaderPadding(10);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior='automatic'
      contentContainerStyle={{
        paddingLeft: insets.left,
        paddingRight: insets.right,
        paddingTop: androidHeaderPadding,
        paddingBottom: insets.bottom + 24,
      }}
    >
      <View className='p-4'>
        <SeerrSettings />
      </View>
    </ScrollView>
  );
}
