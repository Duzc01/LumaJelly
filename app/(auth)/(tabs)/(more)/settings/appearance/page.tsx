import { ScrollView, View } from "react-native";
import { AppearanceSettings } from "@/components/settings/AppearanceSettings";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/constants/BottomNav";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { useAndroidHeaderPadding } from "@/hooks/useTransparentHeaderPadding";

export default function AppearancePage() {
  const insets = useSafeAreaInsets();
  const androidHeaderPadding = useAndroidHeaderPadding(10);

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
        <AppearanceSettings />
        <View className='h-24' />
      </View>
    </ScrollView>
  );
}
