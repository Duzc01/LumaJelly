import { ScrollView, View } from "react-native";
import { KefinTweaksSettings } from "@/components/settings/KefinTweaks";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { useAndroidHeaderPadding } from "@/hooks/useTransparentHeaderPadding";

export default function KefinTweaksPage() {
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
      <View className='px-4 pt-4'>
        <KefinTweaksSettings />
      </View>
    </ScrollView>
  );
}
