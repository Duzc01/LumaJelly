import { useTranslation } from "react-i18next";
import { ScrollView, View } from "react-native";
import { ListGroup } from "@/components/list/ListGroup";
import { ListItem } from "@/components/list/ListItem";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/constants/BottomNav";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { useAndroidHeaderPadding } from "@/hooks/useTransparentHeaderPadding";
import { useIntroSheet } from "@/providers/IntroSheetProvider";
import { storage } from "@/utils/mmkv";

export default function IntroPage() {
  const { showIntro } = useIntroSheet();
  const insets = useSafeAreaInsets();
  const androidHeaderPadding = useAndroidHeaderPadding(10);
  const { t } = useTranslation();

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
        <ListGroup title={t("home.settings.intro.title")}>
          <ListItem
            onPress={() => {
              showIntro();
            }}
            title={t("home.settings.intro.show_intro")}
          />
          <ListItem
            textColor='red'
            onPress={() => {
              storage.set("hasShownIntro", false);
            }}
            title={t("home.settings.intro.reset_intro")}
          />
        </ListGroup>
        <View className='h-24' />
      </View>
    </ScrollView>
  );
}
