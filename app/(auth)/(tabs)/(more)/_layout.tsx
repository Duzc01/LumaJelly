import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";
import { Platform } from "react-native";
import {
  stackScreenOptions,
  transparentHeaderOptions,
} from "@/components/stacks/NestedTabPageStack";

export const unstable_settings = { anchor: "index" };

export default function MoreLayout() {
  const { t } = useTranslation();

  return (
    <Stack screenOptions={stackScreenOptions}>
      <Stack.Screen
        name='index'
        options={{
          headerShown: !Platform.isTV,
          headerTitle: t("tabs.more"),
          ...transparentHeaderOptions,
        }}
      />
    </Stack>
  );
}
